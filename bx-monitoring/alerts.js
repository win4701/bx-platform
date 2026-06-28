"use strict";

/*
====================================================
BXS NETWORK
ALERT ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class AlertsEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.config =
            options.config || {};

        this.storage =
            options.storage || null;

        this.cache =
            options.cache || null;

        this.alerts =
            new Map();

        this.active =
            new Map();

        this.history =
            [];

        this.handlers =
            [];

        this.thresholds =

            this.config.THRESHOLDS ||

            {};

        this.metrics = {

            total: 0,

            active: 0,

            resolved: 0,

            dismissed: 0,

            critical: 0,

            warning: 0,

            info: 0,

            emergency: 0

        };

    }

    /*
    ==========================================
    RAISE
    ==========================================
    */

    async raise(data = {}) {

        const alert = {

            id:
                crypto.randomUUID(),

            level:
                data.level ||

                "INFO",

            type:
                data.type ||

                "SYSTEM",

            service:
                data.service ||

                "UNKNOWN",

            title:
                data.title ||

                "Alert",

            message:
                data.message ||

                "",

            metadata:
                data.metadata ||

                {},

            status:
                "ACTIVE",

            acknowledged:
                false,

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.alerts.set(
            alert.id,
            alert
        );

        this.active.set(
            alert.id,
            alert
        );

        this.history.unshift(
            alert
        );

        this.updateMetrics(
            alert.level
        );

        await this.persist(
            alert
        );

        await this.updateCache();

        await this.notify(
            alert
        );

        this.emit(
            "alert.created",
            alert
        );

        return alert;

    }

    /*
    ==========================================
    ACKNOWLEDGE
    ==========================================
    */

    acknowledge(id) {

        const alert =
            this.alerts.get(id);

        if (!alert) {

            return false;

        }

        alert.acknowledged =
            true;

        alert.updatedAt =
            Date.now();

        this.emit(
            "alert.acknowledged",
            alert
        );

        return true;

    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(id) {

        const alert =
            this.alerts.get(id);

        if (!alert) {

            return false;

        }

        alert.status =
            "RESOLVED";

        alert.updatedAt =
            Date.now();

        this.active.delete(
            id
        );

        this.metrics.active--;

        this.metrics.resolved++;

        this.emit(
            "alert.resolved",
            alert
        );

        return true;

    }

    /*
    ==========================================
    DISMISS
    ==========================================
    */

    dismiss(id) {

        const alert =
            this.alerts.get(id);

        if (!alert) {

            return false;

        }

        alert.status =
            "DISMISSED";

        alert.updatedAt =
            Date.now();

        this.active.delete(
            id
        );

        this.metrics.active--;

        this.metrics.dismissed++;

        this.emit(
            "alert.dismissed",
            alert
        );

        return true;

    }

    /*
    ==========================================
    REGISTER HANDLER
    ==========================================
    */

    register(handler) {

        if (

            typeof handler ===
            "function"

        ) {

            this.handlers.push(
                handler
            );

        }

        return true;

    }

    /*
    ==========================================
    NOTIFY
    ==========================================
    */

    async notify(alert) {

        for (

            const handler

            of

            this.handlers

        ) {

            try {

                await handler(
                    alert
                );

            }

            catch (_) {}

        }

    }

    /*
    ==========================================
    THRESHOLD CHECK
    ==========================================
    */

    async check(

        service,

        value

    ) {

        const limit =

            this.thresholds[
                service
            ];

        if (

            limit === undefined

        ) {

            return false;

        }

        if (

            value >

            limit

        ) {

            return this.raise({

                level:
                    "WARNING",

                service,

                type:
                    "THRESHOLD",

                title:
                    `${service} threshold exceeded`,

                message:

                    `${value} > ${limit}`

            });

        }

        return false;

    }

    /*
    ==========================================
    LOOKUP
    ==========================================
    */

    get(id) {

        return this.alerts.get(
            id
        ) || null;

    }

    activeAlerts() {

        return Array.from(

            this.active.values()

        );

    }

    all() {

        return Array.from(

            this.alerts.values()

        );

    }

    historyList(
        limit = 100
    ) {

        return this.history.slice(
            0,
            limit
        );

    }

    byLevel(level) {

        return this.all()

            .filter(

                alert =>

                    alert.level ===
                    level

            );

    }

    byService(service) {

        return this.all()

            .filter(

                alert =>

                    alert.service ===
                    service

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.all()

            .filter(

                alert =>

                    alert.service

                        .toLowerCase()

                        .includes(
                            keyword
                        )

                    ||

                    alert.type

                        .toLowerCase()

                        .includes(
                            keyword
                        )

                    ||

                    alert.message

                        .toLowerCase()

                        .includes(
                            keyword
                        )

            );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clearResolved() {

        for (

            const [

                id,

                alert

            ]

            of

            this.alerts

        ) {

            if (

                alert.status ===
                "RESOLVED"

            ) {

                this.alerts.delete(
                    id
                );

            }

        }

        return true;

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(alert) {

        if (

            !this.storage

        ) {

            return;
        }

        await this.storage.set(

            `alert:${alert.id}`,

            alert

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async updateCache() {

        if (

            !this.cache

        ) {

            return;
        }

        await this.cache.set(

            "alerts.active",

            this.activeAlerts()

        );

        await this.cache.set(

            "alerts.statistics",

            this.statistics()

        );

    }

    /*
    ==========================================
    METRICS
    ==========================================
    */

    updateMetrics(level) {

        this.metrics.total++;

        this.metrics.active++;

        switch (level) {

            case "INFO":

                this.metrics.info++;

                break;

            case "WARNING":

                this.metrics.warning++;

                break;

            case "CRITICAL":

                this.metrics.critical++;

                break;

            case "EMERGENCY":

                this.metrics.emergency++;

                break;

        }

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            total:
                this.metrics.total,

            active:
                this.active.size,

            resolved:
                this.metrics.resolved,

            dismissed:
                this.metrics.dismissed,

            critical:
                this.metrics.critical,

            warning:
                this.metrics.warning,

            info:
                this.metrics.info,

            emergency:
                this.metrics.emergency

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

            active:
                this.active.size,

            alerts:
                this.alerts.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = AlertsEngine;
