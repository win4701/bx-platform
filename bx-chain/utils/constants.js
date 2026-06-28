"use strict";

/*
====================================================
BXS NETWORK
GLOBAL CONSTANTS
Version: 3.0.0
====================================================
*/

module.exports = Object.freeze({

    /*
    ====================================================
    NETWORK
    ====================================================
    */

    NETWORK: {

        NAME: "BXS Network",

        SYMBOL: "BX",

        VERSION: "3.0.0",

        CHAIN_ID: 1001,

        DECIMALS: 12,

        ADDRESS_PREFIX: "BXS",

        DID_PREFIX: "did:bxs",

        MAINNET: "mainnet",

        TESTNET: "testnet",

        DEVNET: "devnet"

    },

    /*
    ====================================================
    BLOCKCHAIN
    ====================================================
    */

    BLOCKCHAIN: {

        GENESIS_HEIGHT: 0,

        BLOCK_TIME: 3000,

        MAX_BLOCK_SIZE: 2 * 1024 * 1024,

        MAX_TRANSACTIONS: 5000,

        MAX_GAS_LIMIT: 100000000,

        DIFFICULTY: 1,

        MAX_FUTURE_TIME: 60000,

        CHECKPOINT_INTERVAL: 1000,

        SNAPSHOT_INTERVAL: 10000

    },

    /*
    ====================================================
    TRANSACTIONS
    ====================================================
    */

    TRANSACTION: {

        TRANSFER: "TRANSFER",

        STAKE: "STAKE",

        UNSTAKE: "UNSTAKE",

        REWARD: "REWARD",

        SLASH: "SLASH",

        GOVERNANCE: "GOVERNANCE",

        TREASURY: "TREASURY",

        TOKEN_CREATE: "TOKEN_CREATE",

        TOKEN_TRANSFER: "TOKEN_TRANSFER",

        BRIDGE: "BRIDGE"

    },

    /*
    ====================================================
    CONSENSUS
    ====================================================
    */

    CONSENSUS: {

        EPOCH_LENGTH: 1000,

        MAX_VALIDATORS: 100,

        MIN_STAKE: "1000000000000",

        VOTING_THRESHOLD: 0.67,

        FINALITY_CONFIRMATIONS: 12,

        MAX_MISSED_BLOCKS: 50

    },

    /*
    ====================================================
    MEMPOOL
    ====================================================
    */

    MEMPOOL: {

        MAX_SIZE: 100000,

        MAX_TRANSACTION_SIZE: 262144,

        TTL: 3600000

    },

    /*
    ====================================================
    CACHE
    ====================================================
    */

    CACHE: {

        DEFAULT_TTL: 300000,

        CLEANUP_INTERVAL: 60000,

        MAX_ENTRIES: 100000

    },

    /*
    ====================================================
    STORAGE
    ====================================================
    */

    STORAGE: {

        BLOCK_PREFIX: "block:",

        TX_PREFIX: "tx:",

        STATE_PREFIX: "state:",

        ACCOUNT_PREFIX: "account:",

        VALIDATOR_PREFIX: "validator:",

        TOKEN_PREFIX: "token:",

        TREASURY_PREFIX: "treasury:",

        SNAPSHOT_PREFIX: "snapshot:"

    },

    /*
    ====================================================
    GOVERNANCE
    ====================================================
    */

    GOVERNANCE: {

        PROPOSAL_DURATION: 86400000,

        MIN_QUORUM: 0.50,

        APPROVAL_THRESHOLD: 0.67

    },

    /*
    ====================================================
    TREASURY
    ====================================================
    */

    TREASURY: {

        RESERVE_ACCOUNT: "TREASURY",

        MULTISIG_THRESHOLD: 3

    },

    /*
    ====================================================
    BRIDGE
    ====================================================
    */

    BRIDGE: {

        MIN_CONFIRMATIONS: 12,

        MAX_TRANSFER: "1000000000000000000"

    },

    /*
    ====================================================
    SECURITY
    ====================================================
    */

    SECURITY: {

        HASH: "sha256",

        SIGNATURE: "ed25519",

        ENCRYPTION: "aes-256-gcm"

    },

    /*
    ====================================================
    STATUS
    ====================================================
    */

    STATUS: {

        ACTIVE: "ACTIVE",

        PENDING: "PENDING",

        CONFIRMED: "CONFIRMED",

        FAILED: "FAILED",

        REJECTED: "REJECTED",

        EXPIRED: "EXPIRED",

        DISABLED: "DISABLED",

        JAILED: "JAILED",

        REVOKED: "REVOKED"

    },

    /*
    ====================================================
    ALERT LEVELS
    ====================================================
    */

    ALERT: {

        INFO: "INFO",

        WARNING: "WARNING",

        CRITICAL: "CRITICAL",

        EMERGENCY: "EMERGENCY"

    },

    /*
    ====================================================
    API
    ====================================================
    */

    API: {

        DEFAULT_LIMIT: 25,

        MAX_LIMIT: 100,

        REQUEST_TIMEOUT: 30000

    },

    /*
    ====================================================
    EVENTS
    ====================================================
    */

    EVENTS: {

        BLOCK_CREATED: "block.created",

        BLOCK_FINALIZED: "block.finalized",

        TRANSACTION_RECEIVED: "transaction.received",

        TRANSACTION_CONFIRMED: "transaction.confirmed",

        VALIDATOR_JOINED: "validator.joined",

        VALIDATOR_LEFT: "validator.left",

        GOVERNANCE_PROPOSAL: "governance.proposal",

        TREASURY_WITHDRAWAL: "treasury.withdrawal",

        BRIDGE_TRANSFER: "bridge.transfer"

    },

    /*
    ====================================================
    ERRORS
    ====================================================
    */

    ERRORS: {

        INVALID_BLOCK: "INVALID_BLOCK",

        INVALID_TRANSACTION: "INVALID_TRANSACTION",

        INVALID_SIGNATURE: "INVALID_SIGNATURE",

        INVALID_HASH: "INVALID_HASH",

        INVALID_NONCE: "INVALID_NONCE",

        INVALID_STATE: "INVALID_STATE",

        INSUFFICIENT_BALANCE: "INSUFFICIENT_BALANCE",

        VALIDATOR_NOT_FOUND: "VALIDATOR_NOT_FOUND",

        ACCOUNT_NOT_FOUND: "ACCOUNT_NOT_FOUND"

    }

});
