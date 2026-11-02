
"use strict";

/*
====================================================
BXS NETWORK
ALERT ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

const VALID_LEVELS = new Set([
    "INFO",
    "WARNING",
    "CRITICAL",
    "EMERGENCY"
]);

class AlertsEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.config = options.config || {};
        this.storage = options.storage || null;
        this.cache = options.cache || null;

        const cfg = this.config.ALERTS || {};

        this.maxActive =
            Number.isSafeInteger(cfg.MAX_ACTIVE) && cfg.MAX_ACTIVE > 0
                ? cfg.MAX_ACTIVE : 1000;

        this.retention =
            Number.isSafeInteger(cfg.RETENTION) && cfg.RETENTION > 0
                ? cfg.RETENTION : 50000;

        this.deduplication =
            cfg.DEDUPLICATION !== false;

        this.alerts = new Map();
        this.active = new Map();
        this.history = [];
        this.handlers = [];
        this.dedupKeys = new Map();

        this.thresholds =
            this.config.THRESHOLDS || {};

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

        this.lastError = null;
    }

    /*
    ==========================================
    RAISE ALERT
    ==========================================
    */

    async raise(data = {}) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new TypeError("INVALID_ALERT_DATA");
        }

        const level =
            String(data.level || "INFO").toUpperCase();

        if (!VALID_LEVELS.has(level)) {
            throw new Error("INVALID_ALERT_LEVEL");
        }

        const type =
            String(data.type || "SYSTEM").trim();

        const service =
            String(data.service || "UNKNOWN").trim();

        if (!type || !service) {
            throw new Error("INVALID_ALERT_FIELDS");
        }

        const dedupKey =
            `${level}:${service}:${type}`;

        /*
        Prevent duplicate active alerts
        */

        if (this.deduplication) {

            const existingId =
                this.dedupKeys.get(dedupKey);

            const existing =
                existingId
                    ? this.active.get(existingId)
                    : null;

            if (existing) {

                existing.occurrences++;
                existing.lastSeenAt = Date.now();
                existing.updatedAt = Date.now();

                await this.persist(existing);
                await this.updateCache();

                return {
                    ...existing,
                    deduplicated: true
                };
            }
        }

        if (this.active.size >= this.maxActive) {
            throw new Error("MAX_ACTIVE_ALERTS_REACHED");
        }

        const now = Date.now();

        const alert = {

            id: crypto.randomUUID(),

            level,

            type,

            service,

            title:
                String(data.title || "Alert"),

            message:
                String(data.message || ""),

            metadata:
                data.metadata &&
                typeof data.metadata === "object" &&
                !Array.isArray(data.metadata)
                    ? { ...data.metadata }
                    : {},

            status: "ACTIVE",

            acknowledged: false,

            occurrences: 1,

            createdAt: now,

            updatedAt: now,

            lastSeenAt: now
        };

        this.alerts.set(alert.id, alert);
        this.active.set(alert.id, alert);
        this.history.unshift(alert);

        this.dedupKeys.set(
            dedupKey,
            alert.id
        );

        this.metrics.total++;
        this.metrics.active++;
        this.metrics[level.toLowerCase()]++;

        this.trimHistory();

        await this.persist(alert);
        await this.updateCache();
        await this.notify(alert);

        this.safeEmit(
            "alert.created",
            { ...alert }
        );

        return { ...alert };
    }

    /*
    ==========================================
    ACKNOWLEDGE
    ==========================================
    */

    acknowledge(id) {

        const alert = this.alerts.get(id);

        if (
            !alert ||
            alert.status !== "ACTIVE"
        ) {
            return false;
        }

        if (alert.acknowledged) {
            return true;
        }

        alert.acknowledged = true;
        alert.updatedAt = Date.now();

        this.safeEmit(
            "alert.acknowledged",
            { ...alert }
        );

        this.persist(alert).catch(
            error => this.recordError(error)
        );

        return true;
    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(id) {

        return this.close(
            id,
            "RESOLVED"
        );
    }

    /*
    ==========================================
    DISMISS
    ==========================================
    */

    dismiss(id) {

        return this.close(
            id,
            "DISMISSED"
        );
    }

    /*
    ==========================================
    CLOSE ALERT
    ==========================================
    */

    close(id, status) {

        const alert = this.alerts.get(id);

        if (
            !alert ||
            alert.status !== "ACTIVE"
        ) {
            return false;
        }

        alert.status = status;
        alert.updatedAt = Date.now();

        this.active.delete(id);

        const dedupKey =
            `${alert.level}:${alert.service}:${alert.type}`;

        if (
            this.dedupKeys.get(dedupKey) === id
        ) {
            this.dedupKeys.delete(dedupKey);
        }

        this.metrics.active =
            Math.max(0, this.metrics.active - 1);

        if (status === "RESOLVED") {
            this.metrics.resolved++;
        }

        if (status === "DISMISSED") {
            this.metrics.dismissed++;
        }

        this.safeEmit(
            `alert.${status.toLowerCase()}`,
            { ...alert }
        );

        this.persist(alert).catch(
            error => this.recordError(error)
        );

        this.updateCache().catch(
            error => this.recordError(error)
        );

        return true;
    }

    /*
    ==========================================
    REGISTER HANDLER
    ==========================================
    */

    register(handler) {

        if (typeof handler !== "function") {
            throw new TypeError(
                "HANDLER_MUST_BE_FUNCTION"
            );
        }

        if (!this.handlers.includes(handler)) {
            this.handlers.push(handler);
        }

        /*
        Return unregister function
        */

        return () => {

            const index =
                this.handlers.indexOf(handler);

            if (index !== -1) {
                this.handlers.splice(index, 1);
            }

        };
    }

    /*
    ==========================================
    NOTIFY
    ==========================================
    */

    async notify(alert) {

        for (const handler of this.handlers) {

            try {

                await handler({ ...alert });

            } catch (error) {

                this.recordError(error);

            }
        }
    }

    /*
    ==========================================
    THRESHOLD CHECK
    ==========================================
    */

    async check(service, value) {

        const limit =
            this.thresholds[service];

        if (
            typeof limit !== "number" ||
            !Number.isFinite(limit)
        ) {
            return false;
        }

        if (
            typeof value !== "number" ||
            !Number.isFinite(value)
        ) {
            return false;
        }

        if (value > limit) {

            return this.raise({

                level: "WARNING",

                service,

                type: "THRESHOLD",

                title:
                    `${service} threshold exceeded`,

                message:
                    `${value} > ${limit}`,

                metadata: {
                    value,
                    limit
                }

            });
        }

        return false;
    }

    /*
    ==========================================
    GET ALERT
    ==========================================
    */

    get(id) {

        const alert = this.alerts.get(id);

        return alert
            ? this.cloneAlert(alert)
            : null;
    }

    /*
    ==========================================
    ACTIVE ALERTS
    ==========================================
    */

    activeAlerts() {

        return Array.from(
            this.active.values(),
            alert => this.cloneAlert(alert)
        );
    }

    /*
    ==========================================
    ALL ALERTS
    ==========================================
    */

    all() {

        return Array.from(
            this.alerts.values(),
            alert => this.cloneAlert(alert)
        );
    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    historyList(limit = 100) {

        if (
            !Number.isSafeInteger(limit) ||
            limit < 0
        ) {
            throw new RangeError(
                "INVALID_HISTORY_LIMIT"
            );
        }

        return this.history
            .slice(0, limit)
            .map(alert => this.cloneAlert(alert));
    }

    /*
    ==========================================
    FILTER BY LEVEL
    ==========================================
    */

    byLevel(level) {

        const normalized =
            String(level).toUpperCase();

        return this.all().filter(
            alert => alert.level === normalized
        );
    }

    /*
    ==========================================
    FILTER BY SERVICE
    ==========================================
    */

    byService(service) {

        return this.all().filter(
            alert => alert.service === service
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword = "") {

        const query =
            String(keyword).toLowerCase();

        return this.all().filter(alert => {

            return [
                alert.service,
                alert.type,
                alert.title,
                alert.message
            ].some(value =>
                String(value)
                    .toLowerCase()
                    .includes(query)
            );

        });
    }

    /*
    ==========================================
    CLEAR RESOLVED
    ==========================================
    */

    clearResolved() {

        for (const [id, alert] of this.alerts) {

            if (
                alert.status === "RESOLVED" ||
                alert.status === "DISMISSED"
            ) {
                this.alerts.delete(id);
            }
        }

        this.history =
            this.history.filter(
                alert => this.alerts.has(alert.id)
            );

        return true;
    }

    /*
    ==========================================
    TRIM HISTORY
    ==========================================
    */

    trimHistory() {

        while (
            this.history.length > this.retention
        ) {

            const removed =
                this.history.pop();

            if (
                removed &&
                removed.status !== "ACTIVE"
            ) {
                this.alerts.delete(removed.id);
            }
        }
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(alert) {

        if (
            !this.storage ||
            typeof this.storage.set !== "function"
        ) {
            return false;
        }

        await this.storage.set(
            `alert:${alert.id}`,
            this.cloneAlert(alert)
        );

        return true;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async updateCache() {

        if (
            !this.cache ||
            typeof this.cache.set !== "function"
        ) {
            return false;
        }

        await this.cache.set(
            "alerts.active",
            this.activeAlerts()
        );

        await this.cache.set(
            "alerts.statistics",
            this.statistics()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            ...this.metrics,

            active: this.active.size,

            stored: this.alerts.size,

            history: this.history.length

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

            active: this.active.size,

            alerts: this.alerts.size,

            handlers: this.handlers.length,

            lastError: this.lastError,

            timestamp: Date.now()

        };
    }

    /*
    ==========================================
    CLONE ALERT
    ==========================================
    */

    cloneAlert(alert) {

        return {

            ...alert,

            metadata: {
                ...alert.metadata
            }

        };
    }

    /*
    ==========================================
    SAFE EVENT
    ==========================================
    */

    safeEmit(event, data) {

        try {

            this.emit(event, data);

        } catch (error) {

            this.recordError(error);

        }
    }

    /*
    ==========================================
    ERROR TRACKING
    ==========================================
    */

    recordError(error) {

        this.lastError =
            error && error.message
                ? error.message
                : String(error);
    }
}

module.exports = AlertsEngine;
