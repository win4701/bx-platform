"use strict";

/*
==================================================
BXS NETWORK
MONITORING ENGINE
Version: 3.0.0
==================================================
*/

const EventEmitter = require("events");

class BXMonitoring extends EventEmitter {

    constructor(dependencies = {}) {

        super();

        this.chain = dependencies.chain;
        this.mempool = dependencies.mempool;
        this.validators = dependencies.validators;
        this.treasury = dependencies.treasury;
        this.bridge = dependencies.bridge;
        this.users = dependencies.users;
        this.audit = dependencies.audit;
        this.database = dependencies.database;

        this.alerts = [];

        this.thresholds = {

            maxMempoolSize: 100000,

            minValidators: 5,

            maxCPUUsage: 90,

            maxMemoryUsage: 90

        };

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {

        return {

            network:
                await this.network(),

            chain:
                await this.chainMetrics(),

            mempool:
                await this.mempoolMetrics(),

            validators:
                await this.validatorMetrics(),

            treasury:
                await this.treasuryMetrics(),

            bridge:
                await this.bridgeMetrics(),

            users:
                await this.userMetrics(),

            system:
                await this.systemMetrics()

        };

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    async network() {

        return {

            online: true,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    CHAIN
    ==========================================
    */

    async chainMetrics() {

        if (!this.chain) {

            return {};
        }

        return {

            latestBlock:
                await this.chain.latestBlock(),

            height:
                await this.chain.height(),

            tps:
                await this.chain.tps(),

            finality:
                await this.chain.finality()

        };

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async mempoolMetrics() {

        if (!this.mempool) {

            return {};
        }

        return {

            pending:
                await this.mempool.pending(),

            queued:
                await this.mempool.queueSize(),

            metrics:
                await this.mempool.metrics()

        };

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validatorMetrics() {

        if (!this.validators) {

            return {};
        }

        return this.validators.statistics();

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasuryMetrics() {

        if (!this.treasury) {

            return {};
        }

        return this.treasury.statistics();

    }

    /*
    ==========================================
    BRIDGE
    ==========================================
    */

    async bridgeMetrics() {

        if (!this.bridge) {

            return {};
        }

        return this.bridge.statistics();

    }

    /*
    ==========================================
    USERS
    ==========================================
    */

    async userMetrics() {

        if (!this.users) {

            return {};
        }

        return this.users.statistics();

    }

    /*
    ==========================================
    DATABASE
    ==========================================
    */

    async databaseMetrics() {

        if (!this.database) {

            return {};
        }

        return {

            connected: true,

            poolSize:
                await this.database.poolSize(),

            activeConnections:
                await this.database.connections()

        };

    }

    /*
    ==========================================
    SYSTEM
    ==========================================
    */

    async systemMetrics() {

        const memory =
            process.memoryUsage();

        return {

            uptime:
                process.uptime(),

            pid:
                process.pid,

            rss:
                memory.rss,

            heapUsed:
                memory.heapUsed,

            heapTotal:
                memory.heapTotal

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        const validators =
            await this.validatorMetrics();

        const mempool =
            await this.mempoolMetrics();

        return {

            network:
                "HEALTHY",

            validators:
                validators.activeValidators || 0,

            pendingTransactions:
                mempool.pending || 0,

            timestamp:
                Date.now()

        };

    }

    /*
    ==========================================
    ALERTS
    ==========================================
    */

    async checkAlerts() {

        const alerts = [];

        const validatorStats =
            await this.validatorMetrics();

        if (

            validatorStats.activeValidators <

            this.thresholds.minValidators

        ) {

            alerts.push({

                severity:
                    "CRITICAL",

                code:
                    "LOW_VALIDATOR_COUNT"

            });

        }

        const mempool =
            await this.mempoolMetrics();

        if (

            mempool.pending >

            this.thresholds.maxMempoolSize

        ) {

            alerts.push({

                severity:
                    "HIGH",

                code:
                    "MEMPOOL_OVERFLOW"

            });

        }

        this.alerts = alerts;

        return alerts;

    }

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    async securityMetrics() {

        const auditStats =
            await this.audit.statistics();

        return {

            failedEvents:
                auditStats.failedEvents,

            criticalEvents:
                auditStats.criticalEvents

        };

    }

    /*
    ==========================================
    REPORTS
    ==========================================
    */

    async report() {

        return {

            generatedAt:
                Date.now(),

            dashboard:
                await this.dashboard(),

            health:
                await this.health(),

            alerts:
                await this.checkAlerts()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        return {

            alerts:
                this.alerts.length,

            generatedAt:
                Date.now()

        };

    }

}

module.exports = BXMonitoring;
