/* =========================================================
   BXS ENTERPRISE SEEDS
========================================================= */

/* =========================================================
   SYSTEM SETTINGS
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES

(
    'platform_name',
    '"BXS Network"'::jsonb,
    NOW()
),

(
    'platform_symbol',
    '"BX"'::jsonb,
    NOW()
),

(
    'platform_decimals',
    '8'::jsonb,
    NOW()
),

(
    'maintenance_mode',
    'false'::jsonb,
    NOW()
),

(
    'exchange_enabled',
    'true'::jsonb,
    NOW()
),

(
    'casino_enabled',
    'true'::jsonb,
    NOW()
),

(
    'payments_enabled',
    'true'::jsonb,
    NOW()
),

(
    'withdraw_enabled',
    'true'::jsonb,
    NOW()
),

(
    'deposit_enabled',
    'true'::jsonb,
    NOW()
)

ON CONFLICT(key)
DO NOTHING;

/* Admin accounts are provisioned out-of-band with a real password hash.
   Never seed a known/default credential into an environment. */

/* =========================================================
   DEFAULT ASSETS
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'supported_assets',

    '[
        "BX",
        "USDT",
        "BTC",
        "ETH",
        "BNB",
        "TON",
        "SOL",
        "USDC",
        "TRX",
        "LTC"
    ]'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   TRADING PAIRS
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'trading_pairs',

    '[
        "BX_USDT",
        "BTC_USDT",
        "ETH_USDT",
        "TON_USDT",
        "SOL_USDT"
    ]'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   EXCHANGE CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'exchange_config',

    '{
        "maker_fee": 0.001,
        "taker_fee": 0.002,
        "min_order_size": 1,
        "max_order_size": 1000000,
        "max_leverage": 100
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   CASINO CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'casino_config',

    '{
        "house_edge": 0.02,
        "max_bet": 100000,
        "min_bet": 1,
        "provably_fair": true
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   MINING CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'mining_config',

    '{
        "base_reward": 10,
        "halving_interval": 210000,
        "max_power": 1000000
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   AIRDROP CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'airdrop_config',

    '{
        "enabled": true,
        "reward": 100,
        "max_claims": 100000
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   API CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'api_config',

    '{
        "rate_limit": 500,
        "ws_limit": 100,
        "max_connections": 10000
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   TREASURY WALLETS
========================================================= */

INSERT INTO treasury_wallets (asset, address, balance, wallet_type, created_at)
SELECT v.asset, v.address, v.balance, v.wallet_type, NOW()
FROM (VALUES
    ('BX', 'BXS_TREASURY_MAIN', 1000000000::numeric, 'cold'),
    ('USDT', 'USDT_HOT_WALLET', 1000000::numeric, 'hot'),
    ('BTC', 'BTC_HOT_WALLET', 100::numeric, 'hot'),
    ('ETH', 'ETH_HOT_WALLET', 1000::numeric, 'hot')
) AS v(asset, address, balance, wallet_type)
WHERE NOT EXISTS (
    SELECT 1 FROM treasury_wallets t
    WHERE t.asset = v.asset AND t.address = v.address
);

/* =========================================================
   DEFAULT METRICS
========================================================= */

INSERT INTO system_metrics (metric, value, created_at)
SELECT v.metric, 0, NOW()
FROM (VALUES
    ('users_total'),
    ('trades_total'),
    ('wallet_volume'),
    ('casino_volume'),
    ('exchange_volume')
) AS v(metric)
WHERE NOT EXISTS (
    SELECT 1 FROM system_metrics m WHERE m.metric = v.metric
);

/* No default admin, API key, or notification is created by this seed file. */

/* =========================================================
   DEFAULT CLUSTER NODE
========================================================= */

INSERT INTO cluster_nodes (

    node_name,
    node_type,
    status,
    heartbeat_at,
    created_at

)

SELECT 'bxs-core-node', 'core', 'online', NOW(), NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM cluster_nodes WHERE node_name = 'bxs-core-node'
);

/* =========================================================
   MATCHING ENGINE CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'matching_engine',

    '{
        "mode": "ultra-low-latency",
        "shards": 4,
        "workers": 8,
        "max_orderbook_depth": 1000
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   BLOCKCHAIN CONFIG
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'blockchain_config',

    '{
        "chain": "BXS",
        "symbol": "BX",
        "supply": 1000000000,
        "decimals": 8,
        "gas_token": "BX"
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   DEFAULT FRAUD RULES
========================================================= */

INSERT INTO system_settings (

    key,
    value,
    updated_at

)

VALUES (

    'fraud_rules',

    '{
        "max_single_tx": 100000,
        "max_daily_withdraw": 500000,
        "max_login_attempts": 5,
        "velocity_window": 60
    }'::jsonb,

    NOW()

)

ON CONFLICT(key)
DO NOTHING;

/* =========================================================
   SYSTEM JOBS
========================================================= */

INSERT INTO system_jobs (queue, payload, status, retries, created_at)
SELECT v.queue, '{}'::jsonb, 'pending', 0, NOW()
FROM (VALUES ('metrics'), ('cleanup'), ('fraud'), ('blockchain')) AS v(queue)
WHERE NOT EXISTS (
    SELECT 1 FROM system_jobs j
    WHERE j.queue = v.queue AND j.status = 'pending'
);

/* =========================================================
   FINAL SEED COMPLETE
========================================================= */

INSERT INTO audit_logs (

    action,
    meta,
    created_at

)

SELECT 'seed_complete', jsonb_build_object('system', 'BXS', 'version', 'enterprise'), NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM audit_logs WHERE action = 'seed_complete'
);
