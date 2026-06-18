"use strict";

/*
====================================================
BXS NETWORK
CHAIN CONFIGURATION
Version: 1.0.0
====================================================
*/

module.exports = {

    /*
    ==================================================
    NETWORK
    ==================================================
    */

    NETWORK: {

        NAME:
            "BXS Mainnet",

        SYMBOL:
            "BX",

        CHAIN_ID:
            "bxs-mainnet",

        NETWORK_ID:
            1,

        VERSION:
            "1.0.0",

        ENVIRONMENT:
            "production"

    },

    /*
    ==================================================
    NATIVE COIN
    ==================================================
    */

    COIN: {

        NAME:
            "BX",

        SYMBOL:
            "BX",

        DECIMALS:
            12,

        TOTAL_SUPPLY:
            "1000000000000000000000"

    },

    /*
    ==================================================
    CONSENSUS
    ==================================================
    */

    CONSENSUS: {

        TYPE:
            "BXS-POS",

        FINALITY:
            "BFT",

        BLOCK_TIME:
            2,

        MAX_VALIDATORS:
            101,

        MIN_VALIDATORS:
            21,

        EPOCH_LENGTH:
            21600,

        CHECKPOINT_INTERVAL:
            1000

    },

    /*
    ==================================================
    BLOCKS
    ==================================================
    */

    BLOCKS: {

        VERSION:
            1,

        MAX_SIZE:
            5 * 1024 * 1024,

        MAX_TRANSACTIONS:
            10000,

        MAX_GAS:
            50000000

    },

    /*
    ==================================================
    TRANSACTIONS
    ==================================================
    */

    TRANSACTIONS: {

        MAX_SIZE:
            128 * 1024,

        MIN_FEE:
            "1000",

        MAX_FEE:
            "1000000000",

        NONCE_REQUIRED:
            true

    },

    /*
    ==================================================
    MEMPOOL
    ==================================================
    */

    MEMPOOL: {

        MAX_TRANSACTIONS:
            500000,

        MAX_SIZE_MB:
            2048,

        EVICTION_ENABLED:
            true,

        SPAM_PROTECTION:
            true

    },

    /*
    ==================================================
    VALIDATORS
    ==================================================
    */

    VALIDATORS: {

        MIN_STAKE:
            "100000000000000",

        UNBONDING_PERIOD:
            604800,

        MAX_COMMISSION:
            20,

        DEFAULT_COMMISSION:
            5,

        SLASHING_ENABLED:
            true

    },

    /*
    ==================================================
    REWARDS
    ==================================================
    */

    REWARDS: {

        BLOCK_REWARD:
            "100000000000",

        VALIDATOR_SHARE:
            90,

        TREASURY_SHARE:
            10

    },

    /*
    ==================================================
    TREASURY
    ==================================================
    */

    TREASURY: {

        ENABLED:
            true,

        MULTISIG_REQUIRED:
            true,

        REQUIRED_SIGNATURES:
            3

    },

    /*
    ==================================================
    GOVERNANCE
    ==================================================
    */

    GOVERNANCE: {

        ENABLED:
            true,

        MIN_PROPOSAL_STAKE:
            "10000000000000",

        VOTING_PERIOD:
            604800,

        QUORUM_PERCENT:
            25

    },

    /*
    ==================================================
    BXS-20
    ==================================================
    */

    TOKEN_STANDARD: {

        NAME:
            "BXS-20",

        DECIMALS:
            12,

        MAX_SUPPLY:
            "999999999999999999999999"

    },

    /*
    ==================================================
    BXS-721
    ==================================================
    */

    NFT_STANDARD: {

        NAME:
            "BXS-721"

    },

    /*
    ==================================================
    BRIDGE
    ==================================================
    */

    BRIDGE: {

        ENABLED:
            true,

        MAX_TRANSFER:
            "100000000000000",

        REQUIRE_CONFIRMATIONS:
            true

    },

    /*
    ==================================================
    SECURITY
    ==================================================
    */

    SECURITY: {

        ENABLED:
            true,

        MAX_RISK_SCORE:
            80,

        AUTO_LOCK:
            true

    },

    /*
    ==================================================
    STORAGE
    ==================================================
    */

    STORAGE: {

        SNAPSHOT_INTERVAL:
            10000,

        PRUNE_ENABLED:
            false,

        CHECKPOINT_INTERVAL:
            1000

    },

    /*
    ==================================================
    FEATURES
    ==================================================
    */

    FEATURES: {

        GOVERNANCE:
            true,

        TREASURY:
            true,

        BRIDGE:
            true,

        NFT:
            true,

        TOKENS:
            true

    }

};
