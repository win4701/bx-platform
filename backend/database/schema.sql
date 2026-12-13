/* =========================================================
   BLOXIO / BXS NETWORK
   ENTERPRISE DATABASE SCHEMA
   PostgreSQL
   Version: 10.0
   ========================================================= */

BEGIN;

/* =========================================================
   01. EXTENSIONS
   ========================================================= */

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";


/* =========================================================
   02. COMMON FUNCTIONS
   ========================================================= */

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


/* =========================================================
   03. USERS
   ========================================================= */

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,

    uuid UUID NOT NULL DEFAULT uuid_generate_v4(),

    username VARCHAR(50) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,

    role VARCHAR(30) NOT NULL DEFAULT 'user',

    level INTEGER NOT NULL DEFAULT 1,
    xp BIGINT NOT NULL DEFAULT 0,

    referral_code VARCHAR(50),
    referred_by BIGINT REFERENCES users(id) ON DELETE SET NULL,

    twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    twofa_secret_encrypted TEXT,

    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    email_verification_token_hash TEXT,
    email_verification_expires_at TIMESTAMPTZ,

    password_reset_token_hash TEXT,
    password_reset_expires_at TIMESTAMPTZ,

    banned BOOLEAN NOT NULL DEFAULT FALSE,
    frozen BOOLEAN NOT NULL DEFAULT FALSE,

    kyc_status VARCHAR(30) NOT NULL DEFAULT 'none',

    last_login_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_uuid_unique UNIQUE (uuid),

    CONSTRAINT users_username_not_empty
        CHECK (LENGTH(TRIM(username)) > 0),

    CONSTRAINT users_email_not_empty
        CHECK (LENGTH(TRIM(email)) > 0),

    CONSTRAINT users_password_hash_not_empty
        CHECK (LENGTH(password_hash) > 0),

    CONSTRAINT users_level_positive
        CHECK (level >= 1),

    CONSTRAINT users_xp_non_negative
        CHECK (xp >= 0),

    CONSTRAINT users_kyc_status_valid
        CHECK (
            kyc_status IN (
                'none',
                'pending',
                'under_review',
                'approved',
                'rejected'
            )
        )
);

/* Case-insensitive uniqueness */
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
    ON users (LOWER(username));

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
    ON users (LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_unique
    ON users (referral_code)
    WHERE referral_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_referred_by_idx
    ON users (referred_by);

CREATE INDEX IF NOT EXISTS users_role_idx
    ON users (role);

CREATE INDEX IF NOT EXISTS users_kyc_status_idx
    ON users (kyc_status);

CREATE INDEX IF NOT EXISTS users_created_at_idx
    ON users (created_at DESC);


/* =========================================================
   04. USER SESSIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS user_sessions (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    token_hash TEXT NOT NULL,

    ip_address INET,
    user_agent TEXT,
    device_id TEXT,

    expires_at TIMESTAMPTZ NOT NULL,

    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT user_sessions_token_hash_unique
        UNIQUE (token_hash),

    CONSTRAINT user_sessions_expiry_valid
        CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS user_sessions_user_id_idx
    ON user_sessions (user_id);

CREATE INDEX IF NOT EXISTS user_sessions_active_idx
    ON user_sessions (user_id, expires_at)
    WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS user_sessions_expires_at_idx
    ON user_sessions (expires_at);


/* =========================================================
   05. WALLETS
   ========================================================= */

CREATE TABLE IF NOT EXISTS wallets (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    asset VARCHAR(20) NOT NULL,

    deposit_address TEXT,
    memo TEXT,

    network VARCHAR(50),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT wallets_asset_not_empty
        CHECK (LENGTH(TRIM(asset)) > 0),

    CONSTRAINT wallets_user_asset_unique
        UNIQUE (user_id, asset)
);

CREATE INDEX IF NOT EXISTS wallets_user_id_idx
    ON wallets (user_id);

CREATE INDEX IF NOT EXISTS wallets_asset_idx
    ON wallets (asset);

CREATE INDEX IF NOT EXISTS wallets_deposit_address_idx
    ON wallets (deposit_address)
    WHERE deposit_address IS NOT NULL;


/* =========================================================
   06. WALLET BALANCES
   ========================================================= */

CREATE TABLE IF NOT EXISTS wallet_balances (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    asset VARCHAR(20) NOT NULL,

    balance NUMERIC(36,18) NOT NULL DEFAULT 0,
    locked NUMERIC(36,18) NOT NULL DEFAULT 0,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT wallet_balances_user_asset_unique
        UNIQUE (user_id, asset),

    CONSTRAINT wallet_balances_asset_not_empty
        CHECK (LENGTH(TRIM(asset)) > 0),

    CONSTRAINT wallet_balances_balance_non_negative
        CHECK (balance >= 0),

    CONSTRAINT wallet_balances_locked_non_negative
        CHECK (locked >= 0),

    CONSTRAINT wallet_balances_locked_within_balance
        CHECK (locked <= balance)
);

CREATE INDEX IF NOT EXISTS wallet_balances_user_id_idx
    ON wallet_balances (user_id);

CREATE INDEX IF NOT EXISTS wallet_balances_asset_idx
    ON wallet_balances (asset);


/* =========================================================
   07. WALLET TRANSACTIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS wallet_transactions (
    id BIGSERIAL PRIMARY KEY,

    tx_id UUID NOT NULL DEFAULT uuid_generate_v4(),

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    asset VARCHAR(20) NOT NULL,

    amount NUMERIC(36,18) NOT NULL,

    type VARCHAR(30) NOT NULL,
    reason TEXT,

    reference_type VARCHAR(50),
    reference_id TEXT,

    meta JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT wallet_transactions_tx_id_unique
        UNIQUE (tx_id),

    CONSTRAINT wallet_transactions_amount_positive
        CHECK (amount > 0),

    CONSTRAINT wallet_transactions_type_not_empty
        CHECK (LENGTH(TRIM(type)) > 0),

    CONSTRAINT wallet_transactions_asset_not_empty
        CHECK (LENGTH(TRIM(asset)) > 0),

    CONSTRAINT wallet_transactions_meta_object
        CHECK (jsonb_typeof(meta) = 'object')
);

CREATE INDEX IF NOT EXISTS wallet_transactions_user_created_idx
    ON wallet_transactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS wallet_transactions_asset_idx
    ON wallet_transactions (asset);

CREATE INDEX IF NOT EXISTS wallet_transactions_reference_idx
    ON wallet_transactions (reference_type, reference_id);


/* =========================================================
   08. PAYMENTS
   ========================================================= */

CREATE TABLE IF NOT EXISTS payments (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    provider VARCHAR(50),
    external_id TEXT,

    type VARCHAR(30) NOT NULL,

    asset VARCHAR(20) NOT NULL,
    amount NUMERIC(36,18) NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'pending',

    idempotency_key VARCHAR(150),

    meta JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payments_amount_positive
        CHECK (amount > 0),

    CONSTRAINT payments_type_not_empty
        CHECK (LENGTH(TRIM(type)) > 0),

    CONSTRAINT payments_status_valid
        CHECK (
            status IN (
                'pending',
                'processing',
                'completed',
                'failed',
                'cancelled',
                'refunded'
            )
        ),

    CONSTRAINT payments_meta_object
        CHECK (jsonb_typeof(meta) = 'object')
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_external_unique
    ON payments (provider, external_id)
    WHERE provider IS NOT NULL AND external_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS payments_idempotency_unique
    ON payments (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_user_created_idx
    ON payments (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payments_status_idx
    ON payments (status);


/* =========================================================
   09. WITHDRAW REQUESTS
   ========================================================= */

CREATE TABLE IF NOT EXISTS withdraw_requests (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    asset VARCHAR(20) NOT NULL,

    amount NUMERIC(36,18) NOT NULL,

    fee NUMERIC(36,18) NOT NULL DEFAULT 0,

    address TEXT NOT NULL,
    memo TEXT,
    network VARCHAR(50),

    status VARCHAR(30) NOT NULL DEFAULT 'pending',

    approved_by BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    transaction_hash TEXT,

    rejection_reason TEXT,

    idempotency_key VARCHAR(150),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,

    CONSTRAINT withdraw_amount_positive
        CHECK (amount > 0),

    CONSTRAINT withdraw_fee_non_negative
        CHECK (fee >= 0),

    CONSTRAINT withdraw_address_not_empty
        CHECK (LENGTH(TRIM(address)) > 0),

    CONSTRAINT withdraw_status_valid
        CHECK (
            status IN (
                'pending',
                'approved',
                'processing',
                'completed',
                'rejected',
                'cancelled',
                'failed'
            )
        ),

    CONSTRAINT withdraw_processed_time_valid
        CHECK (
            processed_at IS NULL
            OR processed_at >= created_at
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS withdraw_idempotency_unique
    ON withdraw_requests (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS withdraw_user_created_idx
    ON withdraw_requests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS withdraw_status_created_idx
    ON withdraw_requests (status, created_at DESC);


/* =========================================================
   10. MARKET ORDERS
   ========================================================= */

CREATE TABLE IF NOT EXISTS orders (
    id BIGSERIAL PRIMARY KEY,

    order_uuid UUID NOT NULL DEFAULT uuid_generate_v4(),

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    pair VARCHAR(50) NOT NULL,

    side VARCHAR(10) NOT NULL,
    type VARCHAR(20) NOT NULL DEFAULT 'limit',

    price NUMERIC(36,18),
    amount NUMERIC(36,18) NOT NULL,
    remaining NUMERIC(36,18) NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'open',

    is_bot BOOLEAN NOT NULL DEFAULT FALSE,

    client_order_id VARCHAR(100),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT orders_uuid_unique
        UNIQUE (order_uuid),

    CONSTRAINT orders_side_valid
        CHECK (side IN ('buy', 'sell')),

    CONSTRAINT orders_type_valid
        CHECK (
            type IN (
                'market',
                'limit',
                'stop_market',
                'stop_limit'
            )
        ),

    CONSTRAINT orders_status_valid
        CHECK (
            status IN (
                'open',
                'partially_filled',
                'filled',
                'cancelled',
                'rejected',
                'expired'
            )
        ),

    CONSTRAINT orders_amount_positive
        CHECK (amount > 0),

    CONSTRAINT orders_remaining_valid
        CHECK (remaining >= 0 AND remaining <= amount),

    CONSTRAINT orders_price_valid
        CHECK (
            price IS NULL
            OR price > 0
        ),

    CONSTRAINT orders_limit_price_required
        CHECK (
            type NOT IN ('limit', 'stop_limit')
            OR price IS NOT NULL
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS orders_client_order_unique
    ON orders (user_id, client_order_id)
    WHERE client_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_user_created_idx
    ON orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS orders_pair_status_idx
    ON orders (pair, status);

CREATE INDEX IF NOT EXISTS orders_orderbook_idx
    ON orders (pair, side, price, created_at)
    WHERE status IN ('open', 'partially_filled');


/* =========================================================
   11. TRADES
   ========================================================= */

CREATE TABLE IF NOT EXISTS trades (
    id BIGSERIAL PRIMARY KEY,

    trade_uuid UUID NOT NULL DEFAULT uuid_generate_v4(),

    pair VARCHAR(50) NOT NULL,

    maker_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    taker_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    side VARCHAR(10) NOT NULL,

    price NUMERIC(36,18) NOT NULL,
    amount NUMERIC(36,18) NOT NULL,

    fee NUMERIC(36,18) NOT NULL DEFAULT 0,

    maker_order_id BIGINT
        REFERENCES orders(id) ON DELETE SET NULL,

    taker_order_id BIGINT
        REFERENCES orders(id) ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT trades_uuid_unique
        UNIQUE (trade_uuid),

    CONSTRAINT trades_side_valid
        CHECK (side IN ('buy', 'sell')),

    CONSTRAINT trades_price_positive
        CHECK (price > 0),

    CONSTRAINT trades_amount_positive
        CHECK (amount > 0),

    CONSTRAINT trades_fee_non_negative
        CHECK (fee >= 0)
);

CREATE INDEX IF NOT EXISTS trades_pair_created_idx
    ON trades (pair, created_at DESC);

CREATE INDEX IF NOT EXISTS trades_maker_idx
    ON trades (maker_id, created_at DESC);

CREATE INDEX IF NOT EXISTS trades_taker_idx
    ON trades (taker_id, created_at DESC);


/* =========================================================
   12. MARKET CANDLES
   ========================================================= */

CREATE TABLE IF NOT EXISTS candles (
    id BIGSERIAL PRIMARY KEY,

    pair VARCHAR(50) NOT NULL,
    timeframe VARCHAR(20) NOT NULL,

    open NUMERIC(36,18) NOT NULL,
    high NUMERIC(36,18) NOT NULL,
    low NUMERIC(36,18) NOT NULL,
    close NUMERIC(36,18) NOT NULL,

    volume NUMERIC(36,18) NOT NULL DEFAULT 0,

    ts BIGINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT candles_ohlc_valid
        CHECK (
            high >= low
            AND high >= open
            AND high >= close
            AND low <= open
            AND low <= close
        ),

    CONSTRAINT candles_prices_positive
        CHECK (
            open > 0
            AND high > 0
            AND low > 0
            AND close > 0
        ),

    CONSTRAINT candles_volume_non_negative
        CHECK (volume >= 0),

    CONSTRAINT candles_pair_time_unique
        UNIQUE (pair, timeframe, ts)
);

CREATE INDEX IF NOT EXISTS candles_lookup_idx
    ON candles (pair, timeframe, ts DESC);


/* =========================================================
   13. CASINO SESSIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS casino_sessions (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    game VARCHAR(50) NOT NULL,

    bet NUMERIC(36,18) NOT NULL,
    payout NUMERIC(36,18) NOT NULL DEFAULT 0,
    multiplier NUMERIC(36,18) NOT NULL DEFAULT 0,

    result JSONB NOT NULL DEFAULT '{}'::jsonb,

    server_seed_hash TEXT,
    server_seed TEXT,
    client_seed TEXT,
    nonce BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT casino_bet_non_negative
        CHECK (bet >= 0),

    CONSTRAINT casino_payout_non_negative
        CHECK (payout >= 0),

    CONSTRAINT casino_multiplier_non_negative
        CHECK (multiplier >= 0),

    CONSTRAINT casino_nonce_non_negative
        CHECK (nonce IS NULL OR nonce >= 0),

    CONSTRAINT casino_result_object
        CHECK (jsonb_typeof(result) = 'object')
);

CREATE INDEX IF NOT EXISTS casino_user_created_idx
    ON casino_sessions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS casino_game_created_idx
    ON casino_sessions (game, created_at DESC);


/* =========================================================
   14. MINING SESSIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS mining_sessions (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    power NUMERIC(36,18) NOT NULL,
    reward NUMERIC(36,18) NOT NULL DEFAULT 0,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT mining_power_positive
        CHECK (power > 0),

    CONSTRAINT mining_reward_non_negative
        CHECK (reward >= 0),

    CONSTRAINT mining_status_valid
        CHECK (status IN ('active', 'completed', 'cancelled')),

    CONSTRAINT mining_end_time_valid
        CHECK (
            ended_at IS NULL
            OR ended_at >= started_at
        )
);

CREATE INDEX IF NOT EXISTS mining_user_status_idx
    ON mining_sessions (user_id, status);

CREATE INDEX IF NOT EXISTS mining_started_at_idx
    ON mining_sessions (started_at DESC);


/* =========================================================
   15. AIRDROPS
   ========================================================= */

CREATE TABLE IF NOT EXISTS airdrops (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    amount NUMERIC(36,18) NOT NULL,

    asset VARCHAR(20) NOT NULL DEFAULT 'BX',

    campaign VARCHAR(100) NOT NULL,

    claimed BOOLEAN NOT NULL DEFAULT FALSE,
    claimed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT airdrops_amount_positive
        CHECK (amount > 0),

    CONSTRAINT airdrops_campaign_not_empty
        CHECK (LENGTH(TRIM(campaign)) > 0),

    CONSTRAINT airdrops_claim_time_valid
        CHECK (
            (claimed = FALSE AND claimed_at IS NULL)
            OR
            (claimed = TRUE AND claimed_at IS NOT NULL)
        ),

    CONSTRAINT airdrops_user_campaign_unique
        UNIQUE (user_id, campaign)
);

CREATE INDEX IF NOT EXISTS airdrops_user_idx
    ON airdrops (user_id);

CREATE INDEX IF NOT EXISTS airdrops_campaign_idx
    ON airdrops (campaign);

CREATE INDEX IF NOT EXISTS airdrops_unclaimed_idx
    ON airdrops (user_id, created_at)
    WHERE claimed = FALSE;


/* =========================================================
   16. REFERRALS
   ========================================================= */

CREATE TABLE IF NOT EXISTS referrals (
    id BIGSERIAL PRIMARY KEY,

    referrer_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    referred_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    reward NUMERIC(36,18) NOT NULL DEFAULT 0,

    status VARCHAR(20) NOT NULL DEFAULT 'pending',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT referrals_reward_non_negative
        CHECK (reward >= 0),

    CONSTRAINT referrals_not_self
        CHECK (referrer_id <> referred_id),

    CONSTRAINT referrals_status_valid
        CHECK (
            status IN (
                'pending',
                'qualified',
                'rewarded',
                'rejected'
            )
        ),

    CONSTRAINT referrals_referred_unique
        UNIQUE (referred_id)
);

CREATE INDEX IF NOT EXISTS referrals_referrer_idx
    ON referrals (referrer_id, created_at DESC);


/* =========================================================
   17. AUDIT LOGS
   ========================================================= */

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    action VARCHAR(100) NOT NULL,

    ip_address INET,
    user_agent TEXT,

    meta JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT audit_action_not_empty
        CHECK (LENGTH(TRIM(action)) > 0),

    CONSTRAINT audit_meta_object
        CHECK (jsonb_typeof(meta) = 'object')
);

CREATE INDEX IF NOT EXISTS audit_user_created_idx
    ON audit_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_action_created_idx
    ON audit_logs (action, created_at DESC);


/* =========================================================
   18. SYSTEM SETTINGS
   ========================================================= */

CREATE TABLE IF NOT EXISTS system_settings (
    id BIGSERIAL PRIMARY KEY,

    key TEXT NOT NULL UNIQUE,
    value JSONB NOT NULL,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT system_settings_key_not_empty
        CHECK (LENGTH(TRIM(key)) > 0)
);


/* =========================================================
   19. NOTIFICATIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    type VARCHAR(50) NOT NULL,

    title TEXT NOT NULL,
    body TEXT,

    data JSONB NOT NULL DEFAULT '{}'::jsonb,

    read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT notifications_type_not_empty
        CHECK (LENGTH(TRIM(type)) > 0),

    CONSTRAINT notifications_title_not_empty
        CHECK (LENGTH(TRIM(title)) > 0),

    CONSTRAINT notifications_data_object
        CHECK (jsonb_typeof(data) = 'object'),

    CONSTRAINT notifications_read_time_valid
        CHECK (
            (read = FALSE AND read_at IS NULL)
            OR
            (read = TRUE AND read_at IS NOT NULL)
        )
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
    ON notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_unread_idx
    ON notifications (user_id, created_at DESC)
    WHERE read = FALSE;


/* =========================================================
   20. API KEYS
   ========================================================= */

CREATE TABLE IF NOT EXISTS api_keys (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    key_prefix VARCHAR(20) NOT NULL,
    key_hash TEXT NOT NULL,

    secret_hash TEXT,

    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,

    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT api_keys_hash_unique
        UNIQUE (key_hash),

    CONSTRAINT api_keys_permissions_array
        CHECK (jsonb_typeof(permissions) = 'array')
);

CREATE INDEX IF NOT EXISTS api_keys_user_idx
    ON api_keys (user_id);

CREATE INDEX IF NOT EXISTS api_keys_active_idx
    ON api_keys (user_id, expires_at)
    WHERE revoked_at IS NULL;


/* =========================================================
   21. LIQUIDATIONS
   ========================================================= */

CREATE TABLE IF NOT EXISTS liquidations (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    position_id BIGINT,

    pair VARCHAR(50) NOT NULL,

    amount NUMERIC(36,18) NOT NULL,
    price NUMERIC(36,18) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT liquidations_amount_positive
        CHECK (amount > 0),

    CONSTRAINT liquidations_price_positive
        CHECK (price > 0)
);

CREATE INDEX IF NOT EXISTS liquidations_user_created_idx
    ON liquidations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS liquidations_pair_created_idx
    ON liquidations (pair, created_at DESC);


/* =========================================================
   22. PNL HISTORY
   ========================================================= */

CREATE TABLE IF NOT EXISTS pnl_history (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    pair VARCHAR(50) NOT NULL,

    pnl NUMERIC(36,18) NOT NULL,

    asset VARCHAR(20),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pnl_user_created_idx
    ON pnl_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS pnl_pair_created_idx
    ON pnl_history (pair, created_at DESC);


/* =========================================================
   23. SYSTEM METRICS
   ========================================================= */

CREATE TABLE IF NOT EXISTS system_metrics (
    id BIGSERIAL PRIMARY KEY,

    metric VARCHAR(100) NOT NULL,

    value NUMERIC(36,18) NOT NULL,

    meta JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT system_metrics_name_not_empty
        CHECK (LENGTH(TRIM(metric)) > 0),

    CONSTRAINT system_metrics_meta_object
        CHECK (jsonb_typeof(meta) = 'object')
);

CREATE INDEX IF NOT EXISTS system_metrics_name_created_idx
    ON system_metrics (metric, created_at DESC);


/* =========================================================
   24. UPDATED_AT TRIGGERS
   ========================================================= */

DROP TRIGGER IF EXISTS users_set_updated_at ON users;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


DROP TRIGGER IF EXISTS wallet_balances_set_updated_at ON wallet_balances;

CREATE TRIGGER wallet_balances_set_updated_at
BEFORE UPDATE ON wallet_balances
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


DROP TRIGGER IF EXISTS payments_set_updated_at ON payments;

CREATE TRIGGER payments_set_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


DROP TRIGGER IF EXISTS orders_set_updated_at ON orders;

CREATE TRIGGER orders_set_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


DROP TRIGGER IF EXISTS system_settings_set_updated_at ON system_settings;

CREATE TRIGGER system_settings_set_updated_at
BEFORE UPDATE ON system_settings
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


/* =========================================================
   25. SCHEMA VERSION
   ========================================================= */

CREATE TABLE IF NOT EXISTS schema_versions (
    version VARCHAR(30) PRIMARY KEY,
    description TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_versions (version, description)
VALUES (
    '10.0',
    'BLOXIO enterprise schema: constraints, indexes, sessions, security and timestamps'
)
ON CONFLICT (version) DO NOTHING;


COMMIT;

/* =========================================================
   END OF BLOXIO DATABASE SCHEMA
   ========================================================= */
