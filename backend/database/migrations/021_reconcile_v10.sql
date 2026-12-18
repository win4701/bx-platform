BEGIN;

/* =========================================================
   01. RECONCILE WITHDRAW_REQUESTS & PAYMENTS COLUMNS
   ========================================================= */

ALTER TABLE withdraw_requests
    ADD COLUMN IF NOT EXISTS asset VARCHAR(20),
    ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS risk_score NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS processed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rejected_reason TEXT;

UPDATE withdraw_requests
SET asset = COALESCE(NULLIF(UPPER(TRIM(asset)), ''), 'BX')
WHERE asset IS NULL OR TRIM(asset) = '';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_withdraw_risk_score_non_negative'
          AND conrelid = 'withdraw_requests'::regclass
    ) THEN
        ALTER TABLE withdraw_requests
            ADD CONSTRAINT chk_withdraw_risk_score_non_negative
            CHECK (risk_score >= 0);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_withdraw_asset_reconciled
    ON withdraw_requests (asset)
    WHERE asset IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_external_reconciled
    ON payments (external_id)
    WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mining_created_reconciled
    ON mining_sessions (created_at DESC);

/* =========================================================
   02. HARDENED WALLET CREDIT / DEBIT FUNCTIONS
   ========================================================= */

CREATE OR REPLACE FUNCTION fn_wallet_credit(
    p_user_id BIGINT,
    p_asset VARCHAR,
    p_amount NUMERIC,
    p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_asset VARCHAR(20);
    v_reason TEXT;
BEGIN
    IF p_user_id IS NULL OR p_user_id <= 0 THEN
        RAISE EXCEPTION 'invalid_user_id';
    END IF;

    v_asset := UPPER(TRIM(COALESCE(p_asset, '')));
    IF v_asset = '' THEN
        RAISE EXCEPTION 'invalid_asset';
    END IF;

    IF p_amount IS NULL OR NOT (p_amount > 0) THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    v_reason := COALESCE(NULLIF(TRIM(p_reason), ''), 'system');

    INSERT INTO wallet_balances (user_id, asset, balance, locked)
    VALUES (p_user_id, v_asset, p_amount, 0)
    ON CONFLICT (user_id, asset)
    DO UPDATE SET
        balance = wallet_balances.balance + EXCLUDED.balance,
        updated_at = NOW();

    INSERT INTO wallet_transactions (user_id, asset, amount, type, reason, created_at)
    VALUES (
        p_user_id,
        v_asset,
        p_amount,
        'credit',
        v_reason,
        NOW()
    );
END;
$$;

CREATE OR REPLACE FUNCTION fn_wallet_debit(
    p_user_id BIGINT,
    p_asset VARCHAR,
    p_amount NUMERIC,
    p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_asset VARCHAR(20);
    v_reason TEXT;
    v_balance NUMERIC;
    v_locked NUMERIC;
BEGIN
    IF p_user_id IS NULL OR p_user_id <= 0 THEN
        RAISE EXCEPTION 'invalid_user_id';
    END IF;

    v_asset := UPPER(TRIM(COALESCE(p_asset, '')));
    IF v_asset = '' THEN
        RAISE EXCEPTION 'invalid_asset';
    END IF;

    IF p_amount IS NULL OR NOT (p_amount > 0) THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    v_reason := COALESCE(NULLIF(TRIM(p_reason), ''), 'system');

    SELECT balance, locked
    INTO v_balance, v_locked
    FROM wallet_balances
    WHERE user_id = p_user_id
      AND asset = v_asset
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'wallet_not_found';
    END IF;

    IF (v_balance - v_locked) < p_amount THEN
        RAISE EXCEPTION 'insufficient_balance';
    END IF;

    UPDATE wallet_balances
    SET balance = balance - p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id
      AND asset = v_asset;

    INSERT INTO wallet_transactions (user_id, asset, amount, type, reason, created_at)
    VALUES (
        p_user_id,
        v_asset,
        p_amount,
        'debit',
        v_reason,
        NOW()
    );
END;
$$;

/* =========================================================
   03. PREVENT SELF / CIRCULAR REFERRAL IN REFERRALS
   ========================================================= */

CREATE OR REPLACE FUNCTION process_referral_reward()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_referrer BIGINT;
BEGIN
    IF NEW.user_id IS NULL OR NEW.amount IS NULL OR NOT (NEW.amount > 0) THEN
        RETURN NEW;
    END IF;

    SELECT referred_by
    INTO v_referrer
    FROM users
    WHERE id = NEW.user_id;

    IF v_referrer IS NOT NULL AND v_referrer <> NEW.user_id THEN
        INSERT INTO referrals (referrer_id, referred_id, reward, status, created_at)
        VALUES (v_referrer, NEW.user_id, NEW.amount * 0.01, 'pending', NOW())
        ON CONFLICT (referred_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

INSERT INTO migrations (name)
VALUES ('reconcile_v10_schema_functions')
ON CONFLICT (name) DO NOTHING;

COMMIT;
