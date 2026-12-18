/* =========================================================
   BXS ENTERPRISE FUNCTIONS (HARDENED)
========================================================= */

/* =========================================================
   UPDATE UPDATED_AT
========================================================= */

CREATE OR REPLACE FUNCTION fn_update_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

/* =========================================================
   WALLET CREDIT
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
BEGIN
    IF p_user_id IS NULL OR p_asset IS NULL OR LENGTH(TRIM(p_asset)) = 0 THEN
        RAISE EXCEPTION 'invalid_wallet_parameters';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    INSERT INTO wallet_balances (
        user_id,
        asset,
        balance,
        last_tx_at
    )
    VALUES (
        p_user_id,
        p_asset,
        p_amount,
        NOW()
    )
    ON CONFLICT (user_id, asset)
    DO UPDATE SET
        balance = wallet_balances.balance + p_amount,
        last_tx_at = NOW(),
        updated_at = NOW();

    INSERT INTO wallet_transactions (
        user_id,
        asset,
        amount,
        type,
        reason,
        created_at
    )
    VALUES (
        p_user_id,
        p_asset,
        p_amount,
        'credit',
        p_reason,
        NOW()
    );
END;
$$;

/* =========================================================
   WALLET DEBIT
========================================================= */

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
    v_balance NUMERIC;
    v_locked  NUMERIC;
BEGIN
    IF p_user_id IS NULL OR p_asset IS NULL OR LENGTH(TRIM(p_asset)) = 0 THEN
        RAISE EXCEPTION 'invalid_wallet_parameters';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    SELECT balance, locked
    INTO v_balance, v_locked
    FROM wallet_balances
    WHERE user_id = p_user_id
      AND asset = p_asset
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'wallet_not_found';
    END IF;

    IF (v_balance - v_locked) < p_amount THEN
        RAISE EXCEPTION 'insufficient_available_balance';
    END IF;

    UPDATE wallet_balances
    SET balance = balance - p_amount,
        last_tx_at = NOW(),
        updated_at = NOW()
    WHERE user_id = p_user_id
      AND asset = p_asset;

    INSERT INTO wallet_transactions (
        user_id,
        asset,
        amount,
        type,
        reason,
        created_at
    )
    VALUES (
        p_user_id,
        p_asset,
        p_amount,
        'debit',
        p_reason,
        NOW()
    );
END;
$$;

/* =========================================================
   WALLET LOCK
========================================================= */

CREATE OR REPLACE FUNCTION fn_wallet_lock(
    p_user_id BIGINT,
    p_asset VARCHAR,
    p_amount NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_user_id IS NULL OR p_asset IS NULL OR LENGTH(TRIM(p_asset)) = 0 THEN
        RAISE EXCEPTION 'invalid_wallet_parameters';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    UPDATE wallet_balances
    SET locked = locked + p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id
      AND asset = p_asset
      AND (balance - locked) >= p_amount;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'lock_failed';
    END IF;
END;
$$;

/* =========================================================
   WALLET UNLOCK
========================================================= */

CREATE OR REPLACE FUNCTION fn_wallet_unlock(
    p_user_id BIGINT,
    p_asset VARCHAR,
    p_amount NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_user_id IS NULL OR p_asset IS NULL OR LENGTH(TRIM(p_asset)) = 0 THEN
        RAISE EXCEPTION 'invalid_wallet_parameters';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'invalid_amount';
    END IF;

    UPDATE wallet_balances
    SET locked = locked - p_amount,
        updated_at = NOW()
    WHERE user_id = p_user_id
      AND asset = p_asset
      AND locked >= p_amount;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'unlock_failed';
    END IF;
END;
$$;

/* =========================================================
   PNL CALCULATION
========================================================= */

CREATE OR REPLACE FUNCTION fn_calculate_pnl(
    p_entry NUMERIC,
    p_mark NUMERIC,
    p_size NUMERIC,
    p_side VARCHAR
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    pnl NUMERIC;
BEGIN
    IF p_entry IS NULL OR p_entry <= 0
       OR p_mark IS NULL OR p_mark < 0
       OR p_size IS NULL OR p_size < 0
       OR p_side IS NULL OR p_side NOT IN ('long', 'short') THEN
        RAISE EXCEPTION 'invalid_pnl_parameters';
    END IF;

    IF p_side = 'long' THEN
        pnl := (p_mark - p_entry) * p_size;
    ELSE
        pnl := (p_entry - p_mark) * p_size;
    END IF;

    RETURN pnl;
END;
$$;

/* =========================================================
   LIQUIDATION PRICE
========================================================= */

CREATE OR REPLACE FUNCTION fn_liquidation_price(
    p_entry NUMERIC,
    p_leverage NUMERIC,
    p_side VARCHAR
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    liq NUMERIC;
BEGIN
    IF p_entry IS NULL OR p_entry <= 0
       OR p_leverage IS NULL OR p_leverage <= 0
       OR p_side IS NULL OR p_side NOT IN ('long', 'short') THEN
        RAISE EXCEPTION 'invalid_liquidation_parameters';
    END IF;

    IF p_side = 'long' THEN
        liq := p_entry - (p_entry / p_leverage);
    ELSE
        liq := p_entry + (p_entry / p_leverage);
    END IF;

    RETURN liq;
END;
$$;

/* =========================================================
   REFERRAL REWARD
========================================================= */

CREATE OR REPLACE FUNCTION fn_referral_reward(
    p_user_id BIGINT,
    p_amount NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_referrer BIGINT;
    v_reward   NUMERIC;
    v_inserted INT;
BEGIN
    IF p_user_id IS NULL OR p_amount IS NULL OR p_amount <= 0 THEN
        RETURN;
    END IF;

    SELECT referred_by
    INTO v_referrer
    FROM users
    WHERE id = p_user_id;

    IF v_referrer IS NULL THEN
        RETURN;
    END IF;

    v_reward := p_amount * 0.01;

    INSERT INTO referrals (
        referrer_id,
        referred_id,
        reward,
        status,
        created_at
    )
    VALUES (
        v_referrer,
        p_user_id,
        v_reward,
        'rewarded',
        NOW()
    )
    ON CONFLICT (referred_id) DO NOTHING;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    IF v_inserted > 0 THEN
        PERFORM fn_wallet_credit(
            v_referrer,
            'BX',
            v_reward,
            'referral_reward'
        );
    END IF;
END;
$$;

/* =========================================================
   ORDER EXECUTION
========================================================= */

CREATE OR REPLACE FUNCTION fn_execute_trade(
    p_maker BIGINT,
    p_taker BIGINT,
    p_pair VARCHAR,
    p_price NUMERIC,
    p_amount NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'use_market_matching_engine_for_trade_execution';
END;
$$;

/* =========================================================
   CREATE NOTIFICATION
========================================================= */

CREATE OR REPLACE FUNCTION fn_notify(
    p_user_id BIGINT,
    p_type VARCHAR,
    p_title TEXT,
    p_body TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'invalid_user_id';
    END IF;

    INSERT INTO notifications (
        user_id,
        type,
        title,
        body,
        created_at
    )
    VALUES (
        p_user_id,
        p_type,
        p_title,
        p_body,
        NOW()
    );
END;
$$;

/* =========================================================
   FRAUD SCORE
========================================================= */

CREATE OR REPLACE FUNCTION fn_fraud_score(
    p_amount NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    score NUMERIC := 0;
    v_amt NUMERIC := COALESCE(p_amount, 0);
BEGIN
    IF v_amt > 1000 THEN
        score := score + 20;
    END IF;

    IF v_amt > 10000 THEN
        score := score + 30;
    END IF;

    IF v_amt > 100000 THEN
        score := score + 50;
    END IF;

    RETURN score;
END;
$$;

/* =========================================================
   CREATE AUDIT LOG
========================================================= */

CREATE OR REPLACE FUNCTION fn_audit(
    p_user_id BIGINT,
    p_action VARCHAR,
    p_meta JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO audit_logs (
        user_id,
        action,
        meta,
        created_at
    )
    VALUES (
        p_user_id,
        p_action,
        COALESCE(p_meta, '{}'::jsonb),
        NOW()
    );
END;
$$;

/* =========================================================
   SYSTEM METRICS
========================================================= */

CREATE OR REPLACE FUNCTION fn_metric(
    p_metric VARCHAR,
    p_value NUMERIC
)
RETURNS VOID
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
        p_metric,
        COALESCE(p_value, 0),
        NOW()
    );
END;
$$;

/* =========================================================
   TREASURY BALANCE
========================================================= */

CREATE OR REPLACE FUNCTION fn_treasury_balance(
    p_asset VARCHAR
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    total NUMERIC;
BEGIN
    SELECT COALESCE(SUM(balance), 0)
    INTO total
    FROM treasury_wallets
    WHERE asset = p_asset;

    RETURN total;
END;
$$;

/* =========================================================
   USER TOTAL BALANCE
========================================================= */

CREATE OR REPLACE FUNCTION fn_total_balance(
    p_user_id BIGINT
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    total NUMERIC;
BEGIN
    SELECT COALESCE(SUM(balance), 0)
    INTO total
    FROM wallet_balances
    WHERE user_id = p_user_id;

    RETURN total;
END;
$$;

/* =========================================================
   MARKET VOLUME
========================================================= */

CREATE OR REPLACE FUNCTION fn_market_volume(
    p_pair VARCHAR
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    volume NUMERIC;
BEGIN
    SELECT COALESCE(SUM(amount), 0)
    INTO volume
    FROM trades
    WHERE pair = p_pair
      AND created_at > NOW() - INTERVAL '24 HOURS';

    RETURN volume;
END;
$$;

/* =========================================================
   OPEN INTEREST
========================================================= */

CREATE OR REPLACE FUNCTION fn_open_interest(
    p_pair VARCHAR
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    oi NUMERIC;
BEGIN
    SELECT COALESCE(SUM(margin), 0)
    INTO oi
    FROM positions
    WHERE pair = p_pair
      AND status = 'open';

    RETURN oi;
END;
$$;

/* =========================================================
   CLEAN OLD SESSIONS
========================================================= */

CREATE OR REPLACE FUNCTION fn_cleanup_sessions()
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    DELETE FROM user_sessions
    WHERE expires_at < NOW();
END;
$$;

/* =========================================================
   CLEAN WS SESSIONS
========================================================= */

CREATE OR REPLACE FUNCTION fn_cleanup_ws()
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    DELETE FROM websocket_sessions
    WHERE disconnected_at IS NOT NULL
      AND disconnected_at < NOW() - INTERVAL '1 day';
END;
$$;

/* =========================================================
   HEARTBEAT
========================================================= */

CREATE OR REPLACE FUNCTION fn_cluster_heartbeat(
    p_node VARCHAR
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE cluster_nodes
    SET heartbeat_at = NOW()
    WHERE node_name = p_node;
END;
$$;
