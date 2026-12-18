/* =========================================================
   BXS ENTERPRISE TRIGGERS (HARDENED)
========================================================= */

/* updated_at triggers for core tables are defined in schema.sql.
   This file contains additional audit, validation and event triggers only. */

/* =========================================================
   AUDIT FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION create_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id BIGINT;
    v_old JSONB;
    v_new JSONB;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_old := to_jsonb(OLD);
        v_new := NULL;
    ELSE
        v_old := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END;
        v_new := to_jsonb(NEW);
    END IF;

    IF TG_TABLE_NAME = 'trades' THEN
        IF TG_OP = 'DELETE' THEN
            v_user_id := COALESCE(OLD.maker_id, OLD.taker_id);
        ELSE
            v_user_id := COALESCE(NEW.maker_id, NEW.taker_id);
        END IF;
    ELSE
        IF TG_OP = 'DELETE' THEN
            v_user_id := OLD.user_id;
        ELSE
            v_user_id := NEW.user_id;
        END IF;
    END IF;

    INSERT INTO audit_logs (user_id, action, severity, service, meta, created_at)
    VALUES (
        v_user_id,
        TG_TABLE_NAME || '_' || TG_OP,
        'info',
        'db-trigger',
        jsonb_build_object('old', v_old, 'new', v_new),
        NOW()
    );

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

/* =========================================================
   WALLET TX AUDIT
========================================================= */

DROP TRIGGER IF EXISTS trg_wallet_tx_audit
ON wallet_transactions;

CREATE TRIGGER trg_wallet_tx_audit
AFTER INSERT
ON wallet_transactions
FOR EACH ROW
EXECUTE FUNCTION create_audit_log();

/* =========================================================
   PAYMENTS AUDIT
========================================================= */

DROP TRIGGER IF EXISTS trg_payments_audit
ON payments;

CREATE TRIGGER trg_payments_audit
AFTER INSERT OR UPDATE
ON payments
FOR EACH ROW
EXECUTE FUNCTION create_audit_log();

/* =========================================================
   WITHDRAW AUDIT
========================================================= */

DROP TRIGGER IF EXISTS trg_withdraw_audit
ON withdraw_requests;

CREATE TRIGGER trg_withdraw_audit
AFTER INSERT OR UPDATE
ON withdraw_requests
FOR EACH ROW
EXECUTE FUNCTION create_audit_log();

/* =========================================================
   TRADES AUDIT
========================================================= */

DROP TRIGGER IF EXISTS trg_trades_audit
ON trades;

CREATE TRIGGER trg_trades_audit
AFTER INSERT
ON trades
FOR EACH ROW
EXECUTE FUNCTION create_audit_log();

/* =========================================================
   CASINO AUDIT
========================================================= */

DROP TRIGGER IF EXISTS trg_casino_audit
ON casino_sessions;

CREATE TRIGGER trg_casino_audit
AFTER INSERT
ON casino_sessions
FOR EACH ROW
EXECUTE FUNCTION create_audit_log();

/* =========================================================
   NEGATIVE BALANCE PROTECTION
========================================================= */

CREATE OR REPLACE FUNCTION prevent_negative_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.balance < 0 THEN
        RAISE EXCEPTION 'negative_balance_not_allowed';
    END IF;

    IF NEW.locked < 0 THEN
        RAISE EXCEPTION 'negative_locked_balance';
    END IF;

    IF NEW.locked > NEW.balance THEN
        RAISE EXCEPTION 'locked_exceeds_balance';
    END IF;

    RETURN NEW;
END;
$$;

/* =========================================================
   BALANCE PROTECTION TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_prevent_negative_balance
ON wallet_balances;

CREATE TRIGGER trg_prevent_negative_balance
BEFORE UPDATE
ON wallet_balances
FOR EACH ROW
EXECUTE FUNCTION prevent_negative_balance();

/* =========================================================
   ORDER REMAINING VALIDATION
========================================================= */

CREATE OR REPLACE FUNCTION validate_order_remaining()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.remaining < 0 OR NEW.remaining > NEW.amount THEN
        RAISE EXCEPTION 'invalid_remaining';
    END IF;

    RETURN NEW;
END;
$$;

/* =========================================================
   ORDER VALIDATION TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_validate_order_remaining
ON orders;

CREATE TRIGGER trg_validate_order_remaining
BEFORE UPDATE
ON orders
FOR EACH ROW
EXECUTE FUNCTION validate_order_remaining();

/* =========================================================
   AUTO NOTIFICATION FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION create_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.user_id IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, body, created_at)
        VALUES (
            NEW.user_id,
            TG_TABLE_NAME,
            TG_TABLE_NAME || '_event',
            TG_OP || ' on ' || TG_TABLE_NAME,
            NOW()
        );
    END IF;
    RETURN NEW;
END;
$$;

/* =========================================================
   PAYMENT NOTIFICATIONS
========================================================= */

DROP TRIGGER IF EXISTS trg_payment_notify
ON payments;

CREATE TRIGGER trg_payment_notify
AFTER INSERT
ON payments
FOR EACH ROW
EXECUTE FUNCTION create_notification();

/* =========================================================
   WITHDRAW NOTIFICATIONS
========================================================= */

DROP TRIGGER IF EXISTS trg_withdraw_notify
ON withdraw_requests;

CREATE TRIGGER trg_withdraw_notify
AFTER INSERT
ON withdraw_requests
FOR EACH ROW
EXECUTE FUNCTION create_notification();

/* =========================================================
   CASINO NOTIFICATIONS
========================================================= */

DROP TRIGGER IF EXISTS trg_casino_notify
ON casino_sessions;

CREATE TRIGGER trg_casino_notify
AFTER INSERT
ON casino_sessions
FOR EACH ROW
EXECUTE FUNCTION create_notification();

/* =========================================================
   FRAUD DETECTION FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION detect_large_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.amount > 100000 THEN
        INSERT INTO fraud_events (
            user_id,
            risk_score,
            event_type,
            details,
            created_at
        )
        VALUES (
            NEW.user_id,
            90,
            'large_transaction',
            jsonb_build_object(
                'amount', NEW.amount,
                'asset', NEW.asset
            ),
            NOW()
        );
    END IF;

    RETURN NEW;
END;
$$;

/* =========================================================
   FRAUD TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_detect_large_tx
ON wallet_transactions;

CREATE TRIGGER trg_detect_large_tx
AFTER INSERT
ON wallet_transactions
FOR EACH ROW
EXECUTE FUNCTION detect_large_transaction();

/* =========================================================
   REFERRAL REWARD FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION process_referral_reward()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    referrer BIGINT;
BEGIN
    IF NEW.user_id IS NULL OR NEW.amount IS NULL OR NEW.amount <= 0 THEN
        RETURN NEW;
    END IF;

    SELECT referred_by
    INTO referrer
    FROM users
    WHERE id = NEW.user_id;

    IF referrer IS NOT NULL AND referrer <> NEW.user_id THEN
        INSERT INTO referrals (referrer_id, referred_id, reward, status, created_at)
        VALUES (referrer, NEW.user_id, NEW.amount * 0.01, 'pending', NOW())
        ON CONFLICT (referred_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

/* =========================================================
   REFERRAL TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_referral_rewards
ON wallet_transactions;

CREATE TRIGGER trg_referral_rewards
AFTER INSERT
ON wallet_transactions
FOR EACH ROW
WHEN (NEW.type = 'credit' AND NEW.reason = 'deposit')
EXECUTE FUNCTION process_referral_reward();

/* =========================================================
   SYSTEM METRICS FUNCTION
========================================================= */

CREATE OR REPLACE FUNCTION update_metrics()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO system_metrics (
        metric,
        value,
        created_at
    )
    VALUES (
        TG_TABLE_NAME || '_count',
        1,
        NOW()
    );

    RETURN NEW;
END;
$$;

/* =========================================================
   METRICS TRIGGERS
========================================================= */

DROP TRIGGER IF EXISTS trg_metrics_trades
ON trades;

CREATE TRIGGER trg_metrics_trades
AFTER INSERT
ON trades
FOR EACH ROW
EXECUTE FUNCTION update_metrics();

DROP TRIGGER IF EXISTS trg_metrics_wallet
ON wallet_transactions;

CREATE TRIGGER trg_metrics_wallet
AFTER INSERT
ON wallet_transactions
FOR EACH ROW
EXECUTE FUNCTION update_metrics();

/* =========================================================
   IMMUTABLE LEDGER PROTECTION
========================================================= */

CREATE OR REPLACE FUNCTION prevent_wallet_tx_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'wallet_transactions_are_immutable';
END;
$$;

/* =========================================================
   IMMUTABLE TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_wallet_tx_delete
ON wallet_transactions;

CREATE TRIGGER trg_wallet_tx_delete
BEFORE UPDATE OR DELETE
ON wallet_transactions
FOR EACH ROW
EXECUTE FUNCTION prevent_wallet_tx_delete();

/* =========================================================
   LOGIN TRACKING
========================================================= */

CREATE OR REPLACE FUNCTION track_login()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE users
    SET last_login_at = NOW()
    WHERE id = NEW.user_id;

    RETURN NEW;
END;
$$;

/* =========================================================
   LOGIN TRIGGER
========================================================= */

DROP TRIGGER IF EXISTS trg_track_login
ON user_sessions;

CREATE TRIGGER trg_track_login
AFTER INSERT
ON user_sessions
FOR EACH ROW
EXECUTE FUNCTION track_login();
