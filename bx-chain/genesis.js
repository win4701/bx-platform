"use strict";

/*
====================================================
BXS NETWORK
GENESIS CONFIGURATION
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

const GENESIS_TIMESTAMP =
    1735689600000; // 2025-01-01 UTC

const GENESIS_VALIDATORS = [

    {
        address:
            "BXS_VALIDATOR_01",

        stake:
            "100000000000000"
    },

    {
        address:
            "BXS_VALIDATOR_02",

        stake:
            "100000000000000"
    },

    {
        address:
            "BXS_VALIDATOR_03",

        stake:
            "100000000000000"
    }

];

const GENESIS_ACCOUNTS = [

    {
        address:
            "BXS_TREASURY",

        balance:
            "250000000000000000000"
    },

    {
        address:
            "BXS_FOUNDATION",

        balance:
            "150000000000000000000"
    }

];

const GENESIS_STATE = {

    network: {

        name:
            "BXS Mainnet",

        symbol:
            "BX",

        decimals:
            12

    },

    supply: {

        max:
            "1000000000000000000000",

        circulating:
            "400000000000000000000"

    },

    treasury: {

        address:
            "BXS_TREASURY"

    },

    governance: {

        enabled:
            true

    }

};

const GENESIS_BLOCK = {

    version: 1,

    height: 0,

    previousHash:
        "0".repeat(64),

    timestamp:
        GENESIS_TIMESTAMP,

    transactions: [],

    validator:
        "GENESIS",

    stateRoot:
        "",

    merkleRoot:
        "",

    nonce: 0

};

GENESIS_BLOCK.hash = crypto

    .createHash("sha256")

    .update(

        JSON.stringify(
            GENESIS_BLOCK
        )

    )

    .digest("hex");

module.exports = {

    timestamp:
        GENESIS_TIMESTAMP,

    block:
        GENESIS_BLOCK,

    validators:
        GENESIS_VALIDATORS,

    accounts:
        GENESIS_ACCOUNTS,

    state:
        GENESIS_STATE

};
