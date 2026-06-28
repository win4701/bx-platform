"use strict";

/*
====================================================
BXS NETWORK
MONITOR ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");

class MonitorEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.chain =
            options.chain;

        this.validator =
            options.validator;

        this.wallet =
            options.wallet;

        this.treasury =
            options.treasury;

        this.bridge =
            options.bridge;

        this.indexer =
            options.indexer;

        this.security =
            options.security;

        this.api =
            options.api;

        this.explorer =
            options.explorer;

        this.metrics =
            options.metrics;

        this.alerts =
            options.alerts;

        this.config =
            options.config || {};

        this.running = false;

        this.lastScan = 0;

        this.metricsData = {};

        this.health = {};

        this.statisticsData = {

            scans: 0,

            alerts: 0,

            warnings: 0,

            critical: 0,

            startedAt: null

        };

    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (this.running) {

            return true;

        }

        this.running = true;

        this.statisticsData.startedAt =
            Date.now();

        this.emit(
            "monitor.started"
        );

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.running = false;

        this.emit(
            "monitor.stopped"
        );

        return true;

    }

    /*
    ==========================================
    SCAN
    ==========================================
    */

    async scan() {

        if (!this.running) {

            return false;

        }

        this.lastScan =
            Date.now();

        this.statisticsData.scans++;

        this.health = {

            chain:
                await this.check(
                    this.chain
                ),

            validator:
                await this.check(
                    this.validator
                ),

            wallet:
                await this.check(
                    this.wallet
                ),

            treasury:
                await this.check(
                    this.treasury
                ),

            bridge:
                await this.check(
                    this.bridge
                ),

            indexer:
                await this.check(
                    this.indexer
                ),

            security:
                await this.check(
                    this.security
                ),

            api:
                await this.check(
                    this.api
                ),

            explorer:
                await this.check(
                    this.explorer
                )

        };

        if (this.metrics) {

            this.metricsData =
                await this.metrics.collect();

        }

        if (this.alerts) {

            await this.evaluateAlerts();

        }

        this.emit(
            "monitor.scan",
            this.health
        );

        return this.health;

    }

    /*
    ==========================================
    HEALTH CHECK
    ==========================================
    */

    async check(service) {

        if (!service) {

            return {

                online: false,

                reason:
                    "SERVICE_NOT_FOUND"

            };

        }

        try {

            if (

                typeof service.health ===
                "function"

            ) {

                return await service.health();

            }

            return {

                online: true

            };

        }

        catch (error) {

            return {

                online: false,

                error:
                    error.message

            };

        }

    }

    /*
    ==========================================
    ALERTS
    ==========================================
    */

    async evaluateAlerts() {

        for (

            const [

                name,

                status

            ]

            of

            Object.entries(
                this.health
            )

        ) {

            if (

                status.online === false

            ) {

                this.statisticsData.alerts++;

                this.statisticsData.critical++;

                await this.alerts.raise({

                    level:
                        "CRITICAL",

                    service:
                        name,

                    message:
                        `${name} offline`

                });

            }

        }

    }

    /*
    ==========================================
    NETWORK STATUS
    ==========================================
    */

    status() {

        return {

            running:
                this.running,

            lastScan:
                this.lastScan,

            services:

                Object.keys(
                    this.health
                ).length,

            online:

                Object.values(
                    this.health
                )

                .filter(

                    service =>

                        service.online

                )

                .length

        };

    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    dashboard() {

        return {

            status:
                this.status(),

            metrics:
                this.metricsData,

            health:
                this.health,

            statistics:
                this.statistics()

        };

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            scans:
                this.statisticsData.scans,

            alerts:
                this.statisticsData.alerts,

            warnings:
                this.statisticsData.warnings,

            critical:
                this.statisticsData.critical,

            uptime:

                this.statisticsData.startedAt

                    ? Date.now() -

                      this.statisticsData.startedAt

                    : 0

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    healthStatus() {

        return {

            online:
                this.running,

            services:

                this.health,

            lastScan:
                this.lastScan,

            timestamp:
                Date.now()

        };

    }

}

module.exports = MonitorEngine;
