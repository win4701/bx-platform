
"use strict";

/*
====================================================
BXS NETWORK
INDEXER CONFIGURATION
Version: 4.2.0
====================================================
*/

const CONFIG = {
    VERSION: "4.2.0",

    ENABLED: true,
    AUTO_START: true,
    NODE_ROLE: "INDEXER",

    INDEXER: {
        ENABLED: true,
        AUTO_SYNC: true,
        PARALLEL_INDEXING: true,

        VERIFY_BLOCKS: true,
        VERIFY_TRANSACTIONS: true,
        VERIFY_STATE: true,

        REINDEX_ON_STARTUP: false,
        REBUILD_INDEX: false,

        REORG_DEPTH: 20,
        CHECKPOINT_INTERVAL: 1000,
        SNAPSHOT_INTERVAL: 10000,

        CACHE_REFRESH_INTERVAL: 30000,
        HEALTH_INTERVAL: 10000,
        STATISTICS_INTERVAL: 30000,

        MAX_BATCH_SIZE: 500,
        MAX_PARALLEL_BATCHES: 8,
        MAX_RETRY: 5
    },

    SYNC: {
        ENABLED: true,
        AUTO_SYNC: true,

        FULL_SYNC: false,
        FAST_SYNC: true,
        CONTINUOUS: true,

        POLLING_INTERVAL: 1000,
        MAX_BLOCKS_PER_CYCLE: 500,

        VERIFY_AFTER_SYNC: true,
        STORE_PROGRESS: true,
        RESUME_ON_RESTART: true,

        FORK_DETECTION: true,
        FORK_RECOVERY: true
    },

    QUEUE: {
        ENABLED: true,

        WORKERS: 8,
        MAX_SIZE: 100000,

        MAX_RETRIES: 5,
        RETRY_DELAY: 2000,
        JOB_TIMEOUT: 30000,

        CLEANUP_INTERVAL: 60000,

        PRIORITY_ENABLED: true,
        PARALLEL_EXECUTION: true
    },

    CACHE: {
        ENABLED: true,

        DRIVER: "memory",
        NAMESPACE: "bxs-indexer",

        MAX_ENTRIES: 100000,
        DEFAULT_TTL: 300000,
        CLEANUP_INTERVAL: 60000,

        COMPRESS: false,
        VERIFY_CHECKSUM: true,
        PERSISTENT: false
    },

    STORAGE: {
        PERSIST_INDEX: true,

        SAVE_INTERVAL: 30000,
        COMPACT_INTERVAL: 3600000,

        VERIFY_WRITES: true,

        BACKUP_ENABLED: true,
        BACKUP_INTERVAL: 86400000
    },

    BLOCKS: {
        ENABLED: true,

        INDEX_HEADERS: true,
        INDEX_TRANSACTIONS: true,
        INDEX_RECEIPTS: true,

        STORE_RAW_BLOCKS: false,
        STORE_FULL_TRANSACTIONS: true,

        LATEST_CACHE: 100
    },

    TRANSACTIONS: {
        ENABLED: true,

        INDEX_SIGNATURES: true,
        INDEX_RECEIPTS: true,
        INDEX_EVENTS: true,

        INDEX_BY_ADDRESS: true,
        INDEX_BY_BLOCK: true,
        INDEX_BY_STATUS: true,

        STORE_MEMO: true,

        LATEST_CACHE: 200
    },

    WALLETS: {
        ENABLED: true,

        TRACK_BALANCE: true,
        TRACK_NONCE: true,
        TRACK_HISTORY: true,

        TRACK_FEES: true,
        TRACK_TOKENS: true,

        TRACK_STAKING: true,
        TRACK_REWARDS: true,

        RICH_LIST_SIZE: 100
    },

    VALIDATORS: {
        ENABLED: true,

        TRACK_STAKE: true,
        TRACK_REWARDS: true,
        TRACK_SLASHING: true,

        TRACK_UPTIME: true,
        TRACK_BLOCKS: true,
        TRACK_VOTING_POWER: true,

        TOP_VALIDATORS: 100
    },

    MEMPOOL: {
        ENABLED: true,

        MAX_SIZE: 100000,
        TTL: 3600000,

        INDEX_PENDING: true,
        PRIORITY_BY_FEE: true,

        REMOVE_CONFIRMED: true,
        AUTO_CLEANUP: true
    },

    TOKENS: {
        ENABLED: true,

        INDEX_TRANSFERS: true,
        INDEX_HOLDERS: true,
        INDEX_SUPPLY: true,
        INDEX_METADATA: true,

        INDEX_BXS20: true
    },

    GOVERNANCE: {
        ENABLED: true,

        INDEX_PROPOSALS: true,
        INDEX_VOTES: true,
        INDEX_RESULTS: true,
        INDEX_EXECUTIONS: true
    },

    TREASURY: {
        ENABLED: true,

        INDEX_VAULTS: true,
        INDEX_RESERVES: true,
        INDEX_WITHDRAWALS: true,
        INDEX_MULTISIG: true
    },

    BRIDGE: {
        ENABLED: true,

        INDEX_TRANSFERS: true,
        INDEX_CHAINS: true,
        INDEX_VALIDATORS: true,
        INDEX_LIQUIDITY: true
    },

    SNAPSHOTS: {
        ENABLED: true,

        AUTO_CREATE: true,
        KEEP_LAST: 100,

        VERIFY: true,
        COMPRESS: false,
        EXPORT_ENABLED: true
    },

    API: {
        ENABLED: true,

        CACHE_RESPONSES: true,

        MAX_PAGE_SIZE: 100,
        DEFAULT_PAGE_SIZE: 25,

        RATE_LIMIT: 1000
    },

    LOGGING: {
        ENABLED: true,

        LEVEL: "info",

        INDEX_EVENTS: false,
        QUEUE_EVENTS: false,
        CACHE_EVENTS: false,

        ERROR_STACK: true
    },

    SECURITY: {
        VERIFY_SIGNATURES: true,
        VERIFY_HASHES: true,

        VERIFY_STATE_ROOT: true,
        VERIFY_MERKLE_ROOT: true,

        VERIFY_SNAPSHOTS: true,

        STRICT_MODE: true
    },

    PERFORMANCE: {
        ENABLED: true,

        GC_INTERVAL: 300000,

        MEMORY_WARNING_MB: 1024,
        MEMORY_CRITICAL_MB: 2048,

        CPU_WARNING: 80,
        CPU_CRITICAL: 95
    }
};

/*
====================================================
VALIDATION
====================================================
*/

function assert(condition, message) {
    if (!condition) {
        throw new Error(`[BXS INDEXER CONFIG] ${message}`);
    }
}

function isPositiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function validateConfig(config) {
    assert(
        config.VERSION === "4.2.0",
        "Invalid configuration version."
    );

    assert(
        config.NODE_ROLE === "INDEXER",
        "NODE_ROLE must be INDEXER."
    );

    const positiveFields = [
        [config.INDEXER, "REORG_DEPTH"],
        [config.INDEXER, "CHECKPOINT_INTERVAL"],
        [config.INDEXER, "SNAPSHOT_INTERVAL"],
        [config.INDEXER, "CACHE_REFRESH_INTERVAL"],
        [config.INDEXER, "HEALTH_INTERVAL"],
        [config.INDEXER, "STATISTICS_INTERVAL"],
        [config.INDEXER, "MAX_BATCH_SIZE"],
        [config.INDEXER, "MAX_PARALLEL_BATCHES"],

        [config.SYNC, "POLLING_INTERVAL"],
        [config.SYNC, "MAX_BLOCKS_PER_CYCLE"],

        [config.QUEUE, "WORKERS"],
        [config.QUEUE, "MAX_SIZE"],
        [config.QUEUE, "JOB_TIMEOUT"],
        [config.QUEUE, "CLEANUP_INTERVAL"],

        [config.CACHE, "MAX_ENTRIES"],
        [config.CACHE, "DEFAULT_TTL"],
        [config.CACHE, "CLEANUP_INTERVAL"],

        [config.STORAGE, "SAVE_INTERVAL"],
        [config.STORAGE, "COMPACT_INTERVAL"],

        [config.API, "MAX_PAGE_SIZE"],
        [config.API, "DEFAULT_PAGE_SIZE"],
        [config.API, "RATE_LIMIT"]
    ];

    for (const [section, key] of positiveFields) {
        assert(
            isPositiveInteger(section[key]),
            `${key} must be a positive safe integer.`
        );
    }

    assert(
        config.API.DEFAULT_PAGE_SIZE <= config.API.MAX_PAGE_SIZE,
        "DEFAULT_PAGE_SIZE cannot exceed MAX_PAGE_SIZE."
    );

    assert(
        config.PERFORMANCE.MEMORY_WARNING_MB <
        config.PERFORMANCE.MEMORY_CRITICAL_MB,
        "MEMORY_WARNING_MB must be lower than MEMORY_CRITICAL_MB."
    );

    assert(
        config.PERFORMANCE.CPU_WARNING >= 1 &&
        config.PERFORMANCE.CPU_WARNING <= 100,
        "CPU_WARNING must be between 1 and 100."
    );

    assert(
        config.PERFORMANCE.CPU_CRITICAL >= 1 &&
        config.PERFORMANCE.CPU_CRITICAL <= 100,
        "CPU_CRITICAL must be between 1 and 100."
    );

    assert(
        config.PERFORMANCE.CPU_WARNING <
        config.PERFORMANCE.CPU_CRITICAL,
        "CPU_WARNING must be lower than CPU_CRITICAL."
    );

    assert(
        ["debug", "info", "warn", "error"].includes(
            config.LOGGING.LEVEL
        ),
        "Invalid LOGGING.LEVEL."
    );

    assert(
        config.CACHE.DRIVER === "memory",
        "Unsupported CACHE.DRIVER."
    );

    assert(
        typeof config.ENABLED === "boolean" &&
        typeof config.AUTO_START === "boolean",
        "ENABLED and AUTO_START must be boolean."
    );

    return true;
}

/*
====================================================
DEEP FREEZE
====================================================
*/

function deepFreeze(object) {
    if (
        object === null ||
        typeof object !== "object" ||
        Object.isFrozen(object)
    ) {
        return object;
    }

    Object.freeze(object);

    for (const key of Object.keys(object)) {
        deepFreeze(object[key]);
    }

    return object;
}

/*
====================================================
INITIALIZATION
====================================================
*/

validateConfig(CONFIG);

module.exports = deepFreeze(CONFIG);
