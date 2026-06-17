"use strict";

/*
====================================================
BXS NETWORK
PM2 ECOSYSTEM CONFIG
Version: 1.0.0
====================================================
*/

module.exports = {

    apps: [

        /*
        ==========================================
        API SERVER
        ==========================================
        */

        {
            name: "bxs-api",

            script: "./server/index.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "1G",

            min_uptime: "10s",

            max_restarts: 10,

            env: {

                NODE_ENV: "production",

                SERVICE: "API"

            },

            error_file:
                "./logs/api-error.log",

            out_file:
                "./logs/api-out.log",

            log_date_format:
                "YYYY-MM-DD HH:mm:ss"

        },

        /*
        ==========================================
        BLOCKCHAIN NODE
        ==========================================
        */

        {
            name: "bxs-node",

            script:
                "./bx-chain/node.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "2G",

            min_uptime: "10s",

            max_restarts: 20,

            env: {

                NODE_ENV: "production",

                SERVICE: "NODE"

            },

            error_file:
                "./logs/node-error.log",

            out_file:
                "./logs/node-out.log"

        },

        /*
        ==========================================
        CONSENSUS
        ==========================================
        */

        {
            name: "bxs-consensus",

            script:
                "./bx-consensus/consensus.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "1G",

            env: {

                NODE_ENV: "production",

                SERVICE: "CONSENSUS"

            }

        },

        /*
        ==========================================
        MEMPOOL
        ==========================================
        */

        {
            name: "bxs-mempool",

            script:
                "./bx-mempool/mempool.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "1G",

            env: {

                NODE_ENV: "production",

                SERVICE: "MEMPOOL"

            }

        },

        /*
        ==========================================
        BRIDGE
        ==========================================
        */

        {
            name: "bxs-bridge",

            script:
                "./bx-bridge/bridge.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "1G",

            env: {

                NODE_ENV: "production",

                SERVICE: "BRIDGE"

            }

        },

        /*
        ==========================================
        SECURITY
        ==========================================
        */

        {
            name: "bxs-security",

            script:
                "./bx-security/security-core.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "512M",

            env: {

                NODE_ENV: "production",

                SERVICE: "SECURITY"

            }

        },

        /*
        ==========================================
        MONITORING
        ==========================================
        */

        {
            name: "bxs-monitoring",

            script:
                "./server/monitoring.js",

            instances: 1,

            exec_mode: "fork",

            autorestart: true,

            watch: false,

            max_memory_restart: "512M",

            env: {

                NODE_ENV: "production",

                SERVICE: "MONITORING"

            }

        }

    ]

};
