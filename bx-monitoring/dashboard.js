"use strict";

/*
====================================================
BXS NETWORK
DASHBOARD ENGINE
Version: 3.0.0
====================================================
*/

class DashboardEngine {

    constructor(options = {}) {

        this.monitor =
            options.monitor;

        this.metrics =
            options.metrics;

        this.alerts =
            options.alerts;

        this.config =
            options.config || {};

        this.startedAt =
            Date.now();

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async data() {

        const [

            monitor,

            metrics,

            alerts

        ] = await Promise.all([

            this.monitor
                ?.dashboard?.() ||

            {},

            this.metrics
                ?.collect?.() ||

            {},

            this.alerts
                ?.statistics?.() ||

            {}

        ]);

        return {

            version:
                "3.0.0",

            network:
                this.network(metrics),

            blockchain:
                metrics.blockchain || {},

            validators:
                metrics.validator || {},

            wallets:
                metrics.wallets || {},

            mempool:
                metrics.mempool || {},

            treasury:
                metrics.treasury || {},

            bridge:
                metrics.bridge || {},

            indexer:
                metrics.indexer || {},

            security:
                metrics.security || {},

            cache:
                metrics.cache || {},

            system:
                metrics.system || {},

            process:
                metrics.process || {},

            monitor,

            alerts,

            generatedAt:
                Date.now()

        };

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network(metrics = {}) {

        return {

            status:
                "ONLINE",

            uptime:
                this.uptime(),

            height:

                metrics
                    ?.blockchain
                    ?.height ||

                0,

            validators:

                metrics
                    ?.validator
                    ?.validators ||

                0,

            wallets:

                metrics
                    ?.wallets
                    ?.wallets ||

                0,

            transactions:

                metrics
                    ?.blockchain
                    ?.transactions ||

                0,

            tps:

                metrics
                    ?.blockchain
                    ?.tps ||

                0

        };

    }

    /*
    ==========================================
    SUMMARY
    ==========================================
    */

    async summary() {

        const dashboard =
            await this.data();

        return {

            network:
                dashboard.network,

            blockchain:
                dashboard.blockchain,

            validators:
                dashboard.validators,

            treasury:
                dashboard.treasury,

            bridge:
                dashboard.bridge,

            security:
                dashboard.security,

            alerts:
                dashboard.alerts

        };

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async status() {

        const dashboard =
            await this.data();

        return {

            online: true,

            generatedAt:
                dashboard.generatedAt,

            alerts:

                dashboard
                    .alerts
                    ?.active ||

                0,

            uptime:
                this.uptime()

        };

    }

    /*
    ==========================================
    EXPORT JSON
    ==========================================
    */

    async export() {

        return JSON.stringify(

            await this.data(),

            null,

            2

        );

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

module.exports = DashboardEngine;
