
"use strict";

/*
====================================================
BXS NETWORK
PM2 ECOSYSTEM CONFIGURATION
Version: 3.0.0
====================================================

Services:
1. API
2. Blockchain Node
3. Consensus
4. Mempool
5. Bridge
6. Security
7. Monitoring

IMPORTANT:
- All script paths are relative to this file.
- Verify every script exists before deployment.
- This configuration does not initialize databases.
- This configuration does not guarantee service readiness.
====================================================
*/

const path = require("path");

const ROOT_DIR = __dirname;

const LOG_DIR = path.join(ROOT_DIR, "logs");

const NODE_ENV = process.env.NODE_ENV || "production";

const COMMON_ENV = {
    NODE_ENV,
    BXS_NETWORK: "MAIN"
};

/*
====================================================
COMMON PROCESS SETTINGS
====================================================
*/

function createService(options) {
    const {
        name,
        script,
        service,
        memory,
        maxRestarts = 10
    } = options;

    return {
        name,

        cwd: ROOT_DIR,

        script: path.join(ROOT_DIR, script),

        interpreter: "node",

        instances: 1,

        exec_mode: "fork",

        autorestart: true,

        watch: false,

        ignore_watch: [
            "node_modules",
            "logs",
            ".git"
        ],

        max_memory_restart: memory,

        min_uptime: "10s",

        max_restarts: maxRestarts,

        exp_backoff_restart_delay: 100,

        restart_delay: 1000,

        kill_timeout: 10000,

        listen_timeout: 10000,

        shutdown_with_message: false,

        time: true,

        merge_logs: true,

        env: {
            ...COMMON_ENV,
            SERVICE: service
        },

        error_file: path.join(
            LOG_DIR,
            `${service.toLowerCase()}-error.log`
        ),

        out_file: path.join(
            LOG_DIR,
            `${service.toLowerCase()}-out.log`
        ),

        log_date_format: "YYYY-MM-DD HH:mm:ss Z"
    };
}

/*
====================================================
APPLICATIONS
====================================================
*/

module.exports = {

    apps: [

        /*
        ==========================================
        API SERVER
        ==========================================
        */

        createService({
            name: "bxs-api",
            script: "server/index.js",
            service: "API",
            memory: "1G",
            maxRestarts: 10
        }),

        /*
        ==========================================
        BLOCKCHAIN NODE
        ==========================================
        */

        createService({
            name: "bxs-node",
            script: "bx-chain/node.js",
            service: "NODE",
            memory: "2G",
            maxRestarts: 20
        }),

        /*
        ==========================================
        CONSENSUS
        ==========================================
        */

        createService({
            name: "bxs-consensus",
            script: "bx-consensus/consensus.js",
            service: "CONSENSUS",
            memory: "1G",
            maxRestarts: 10
        }),

        /*
        ==========================================
        MEMPOOL
        ==========================================
        */

        createService({
            name: "bxs-mempool",
            script: "bx-mempool/mempool.js",
            service: "MEMPOOL",
            memory: "1G",
            maxRestarts: 10
        }),

        /*
        ==========================================
        BRIDGE
        ==========================================
        */

        createService({
            name: "bxs-bridge",
            script: "bx-bridge/bridge.js",
            service: "BRIDGE",
            memory: "1G",
            maxRestarts: 10
        }),

        /*
        ==========================================
        SECURITY
        ==========================================
        */

        createService({
            name: "bxs-security",
            script: "bx-security/security-core.js",
            service: "SECURITY",
            memory: "512M",
            maxRestarts: 10
        }),

        /*
        ==========================================
        MONITORING
        ==========================================
        */

        createService({
            name: "bxs-monitoring",
            script: "server/monitoring.js",
            service: "MONITORING",
            memory: "512M",
            maxRestarts: 10
        })

    ]

};
