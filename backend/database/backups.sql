BEGIN;

/* =========================================================
   BXS ENTERPRISE BACKUP INFRASTRUCTURE (HARDENED)
========================================================= */

CREATE EXTENSION IF NOT EXISTS pgcrypto;

/* =========================================================
   BACKUP LOGS
========================================================= */

CREATE TABLE IF NOT EXISTS backup_logs (
    id BIGSERIAL PRIMARY KEY,
    backup_type VARCHAR(50),
    backup_name TEXT,
    backup_size BIGINT,
    status VARCHAR(20),
    checksum TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* =========================================================
   RESTORE LOGS
========================================================= */

CREATE TABLE IF NOT EXISTS restore_logs (
    id BIGSERIAL PRIMARY KEY,
    restore_name TEXT,
    source_backup TEXT,
    status VARCHAR(20),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* =========================================================
   WAL ARCHIVE CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'wal_backup_config',
    '{
        "enabled": true,
        "archive_mode": "on",
        "compression": true,
        "retention_days": 30
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   FULL BACKUP CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'full_backup_config',
    '{
        "enabled": true,
        "schedule": "daily",
        "compression": "gzip",
        "retention_days": 14
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   INCREMENTAL BACKUP CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'incremental_backup_config',
    '{
        "enabled": true,
        "interval_hours": 1,
        "retention_days": 7
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   SNAPSHOT CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'snapshot_config',
    '{
        "enabled": true,
        "tables": [
            "wallet_balances",
            "orders",
            "trades",
            "audit_logs"
        ]
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   BACKUP METRICS
========================================================= */

INSERT INTO system_metrics (metric, value, created_at)
SELECT v.metric, 0::numeric, NOW()
FROM (VALUES
    ('backup_success_total'),
    ('backup_failed_total'),
    ('restore_success_total'),
    ('restore_failed_total')
) AS v(metric)
WHERE NOT EXISTS (
    SELECT 1 FROM system_metrics m WHERE m.metric = v.metric
);

/* =========================================================
   FULL BACKUP FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_log_backup(
    p_type VARCHAR,
    p_name TEXT,
    p_size BIGINT,
    p_status VARCHAR,
    p_checksum TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO backup_logs (
        backup_type,
        backup_name,
        backup_size,
        status,
        checksum,
        started_at,
        completed_at,
        created_at
    )
    VALUES (
        p_type,
        p_name,
        p_size,
        p_status,
        p_checksum,
        NOW(),
        NOW(),
        NOW()
    );
END;
$$;

/* =========================================================
   RESTORE FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_log_restore(
    p_restore TEXT,
    p_source TEXT,
    p_status VARCHAR
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO restore_logs (
        restore_name,
        source_backup,
        status,
        started_at,
        completed_at,
        created_at
    )
    VALUES (
        p_restore,
        p_source,
        p_status,
        NOW(),
        NOW(),
        NOW()
    );
END;
$$;

/* =========================================================
   BACKUP CHECKSUM FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_backup_checksum(
    p_backup TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_backup IS NULL THEN
        RAISE EXCEPTION 'backup_payload_required';
    END IF;

    RETURN encode(digest(convert_to(p_backup, 'UTF8'), 'sha256'), 'hex');
END;
$$;

/* =========================================================
   BACKUP RETENTION FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_cleanup_old_backups(
    p_days INT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_days IS NULL OR p_days < 1 THEN
        RAISE EXCEPTION 'invalid_backup_retention_days';
    END IF;

    DELETE FROM backup_logs
    WHERE created_at < NOW() - make_interval(days => p_days);
END;
$$;

/* =========================================================
   SNAPSHOT FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_snapshot_wallets()
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    CREATE TABLE IF NOT EXISTS wallet_balances_snapshot
    (LIKE wallet_balances INCLUDING ALL);

    TRUNCATE TABLE wallet_balances_snapshot;
    INSERT INTO wallet_balances_snapshot
    SELECT * FROM wallet_balances;
END;
$$;

/* =========================================================
   AUDIT SNAPSHOT FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_snapshot_audit()
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    CREATE TABLE IF NOT EXISTS audit_logs_snapshot
    (LIKE audit_logs INCLUDING ALL);

    TRUNCATE TABLE audit_logs_snapshot;
    INSERT INTO audit_logs_snapshot
    SELECT * FROM audit_logs;
END;
$$;

/* =========================================================
   VERIFY BACKUP FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_verify_backup(
    p_checksum TEXT,
    p_expected TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    RETURN p_checksum IS NOT NULL
       AND p_expected IS NOT NULL
       AND p_checksum = p_expected;
END;
$$;

/* =========================================================
   RECOVERY POINT FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_create_recovery_point(
    p_name TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO audit_logs (action, severity, service, meta, created_at)
    VALUES (
        'recovery_point',
        'info',
        'db-backup',
        jsonb_build_object(
            'name', p_name,
            'timestamp', NOW()
        ),
        NOW()
    );
END;
$$;

/* =========================================================
   BACKUP ALERT FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_backup_alert(p_message TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE NOTICE 'BXS backup alert: %', LEFT(COALESCE(p_message, ''), 1000);
END;
$$;

/* =========================================================
   DISASTER RECOVERY CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'disaster_recovery',
    '{
        "enabled": true,
        "multi_region": false,
        "replica_required": true,
        "pitr_enabled": true,
        "recovery_target_minutes": 15
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   ARCHIVE CONFIG
========================================================= */

INSERT INTO system_settings (key, value, updated_at)
VALUES (
    'archive_config',
    '{
        "compress": true,
        "algorithm": "gzip",
        "encrypt": true,
        "retention_months": 12
    }'::jsonb,
    NOW()
)
ON CONFLICT (key) DO NOTHING;

/* =========================================================
   BACKUP QUEUES
========================================================= */

INSERT INTO system_jobs (queue, payload, status, retries, created_at)
SELECT v.queue, '{}'::jsonb, 'pending', 0, NOW()
FROM (VALUES
    ('backup_full'),
    ('backup_incremental'),
    ('backup_cleanup'),
    ('backup_verify')
) AS v(queue)
WHERE NOT EXISTS (
    SELECT 1 FROM system_jobs j
    WHERE j.queue = v.queue AND j.status IN ('pending', 'processing')
);

/* =========================================================
   BACKUP INDEXES
========================================================= */

CREATE INDEX IF NOT EXISTS idx_backup_logs_created
ON backup_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_backup_logs_status
ON backup_logs(status);

CREATE INDEX IF NOT EXISTS idx_restore_logs_created
ON restore_logs(created_at DESC);

/* =========================================================
   BACKUP AUDIT
========================================================= */

INSERT INTO audit_logs (action, severity, service, meta, created_at)
SELECT
    'backup_system_initialized',
    'info',
    'db-backup',
    jsonb_build_object('system', 'BXS', 'mode', 'enterprise'),
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM audit_logs WHERE action = 'backup_system_initialized'
);

COMMIT;
