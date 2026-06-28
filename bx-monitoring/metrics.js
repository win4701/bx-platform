"use strict";

/*
====================================================
BXS NETWORK
METRICS ENGINE
Version: 3.0.0
====================================================
*/

const os = require("os");
const process = require("process");

class MetricsEngine {

    constructor(options = {}) {

        this.chain =
            options.chain;

        this.validator =
            options.validator;

        this.wallet =
            options.wallet;

        this.indexer =
            options.indexer;

        this.bridge =
            options.bridge;

        this.treasury =
            options.treasury;

        this.security =
            options.security;

        this.mempool =
            options.mempool;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.startedAt =
            Date.now();

    }

    /*
    ==========================================
    COLLECT
    ==========================================
    */

    async collect() {

        return {

            timestamp:
                Date.now(),

            uptime:
                this.uptime(),

            blockchain:
                await this.blockchain(),

            validator:
                await this.validatorMetrics(),

            wallets:
                await this.walletMetrics(),

            mempool:
                await this.mempoolMetrics(),

            treasury:
                await this.treasuryMetrics(),

            bridge:
                await this.bridgeMetrics(),

            indexer:
                await this.indexerMetrics(),

            security:
                await this.securityMetrics(),

            cache:
                await this.cacheMetrics(),

            system:
                this.systemMetrics(),

            process:
                this.processMetrics()

        };

    }

    /*
    ==========================================
    BLOCKCHAIN
    ==========================================
    */

    async blockchain() {

        if (

            !this.chain ||

            typeof this.chain.statistics !==
            "function"

        ) {

            return {};

        }

        return this.chain.statistics();

    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validatorMetrics() {

        if (

            !this.validator ||

            typeof this.validator.statistics !==
            "function"

        ) {

            return {};

        }

        return this.validator.statistics();

    }

    /*
    ==========================================
    WALLETS
    ==========================================
    */

    async walletMetrics() {

        if (

            !this.wallet ||

            typeof this.wallet.statistics !==
            "function"

        ) {

            return {};

        }

        return this.wallet.statistics();

    }

    /*
    ==========================================
    MEMPOOL
    ==========================================
    */

    async mempoolMetrics() {

        if (

            !this.mempool ||

            typeof this.mempool.statistics !==
            "function"

        ) {

            return {};

        }

        return this.mempool.statistics();

    }

    /*
    ==========================================
    TREASURY
    ==========================================
    */

    async treasuryMetrics() {

        if (

            !this.treasury ||

            typeof this.treasury.statistics !==
            "function"

        ) {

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

        if (

            !this.bridge ||

            typeof this.bridge.statistics !==
            "function"

        ) {

            return {};

        }

        return this.bridge.statistics();

    }

    /*
    ==========================================
    INDEXER
    ==========================================
    */

    async indexerMetrics() {

        if (

            !this.indexer ||

            typeof this.indexer.statistics !==
            "function"

        ) {

            return {};

        }

        return this.indexer.statistics();

    }

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    async securityMetrics() {

        if (

            !this.security ||

            typeof this.security.statistics !==
            "function"

        ) {

            return {};

        }

        return this.security.statistics();

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async cacheMetrics() {

        if (

            !this.cache ||

            typeof this.cache.statistics !==
            "function"

        ) {

            return {};

        }

        return this.cache.statistics();

    }

    /*
    ==========================================
    SYSTEM
    ==========================================
    */

    systemMetrics() {

        return {

            hostname:
                os.hostname(),

            platform:
                os.platform(),

            release:
                os.release(),

            arch:
                os.arch(),

            cpus:
                os.cpus().length,

            cpuModel:
                os.cpus()[0]?.model,

            loadAverage:
                os.loadavg(),

            totalMemory:
                os.totalmem(),

            freeMemory:
                os.freemem(),

            usedMemory:

                os.totalmem() -

                os.freemem(),

            memoryUsage:

                Number(

                    (

                        (

                            (

                                os.totalmem() -

                                os.freemem()

                            )

                            * 100

                        )

                        /

                        os.totalmem()

                    ).toFixed(2)

                )

        };

    }

    /*
    ==========================================
    PROCESS
    ==========================================
    */

    processMetrics() {

        const memory =
            process.memoryUsage();

        return {

            pid:
                process.pid,

            node:
                process.version,

            rss:
                memory.rss,

            heapTotal:
                memory.heapTotal,

            heapUsed:
                memory.heapUsed,

            external:
                memory.external,

            arrayBuffers:
                memory.arrayBuffers,

            cpuUsage:
                process.cpuUsage(),

            uptime:
                process.uptime()

        };

    }

    /*
    ==========================================
    UPTIME
    ==========================================
    */

    uptime() {

        return Date.now() -

            this.startedAt;

    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary() {

        const metrics =
            await this.collect();

        return {

            blockchain:
                metrics.blockchain,

            validators:
                metrics.validator,

            wallets:
                metrics.wallets,

            mempool:
                metrics.mempool,

            treasury:
                metrics.treasury,

            bridge:
                metrics.bridge,

            indexer:
                metrics.indexer,

            security:
                metrics.security

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            uptime:
                this.uptime(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = MetricsEngine;
