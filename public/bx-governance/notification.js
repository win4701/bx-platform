
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE NOTIFICATION
Version: 4.2.0
====================================================

Features:
- Notification loading and refresh
- Read and unread management
- Notification creation and deletion
- API dependency injection
- Request metrics and lifecycle management
- Browser and CommonJS support

Security:
- Server-side authorization is mandatory.
- Local read state is not proof of server-side read state.
====================================================
*/

(function (root, factory) {

    const exported = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = exported;
    }

    if (root) {
        root.GovernanceNotification = exported;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_CONFIG = Object.freeze({
            maxNotifications: 10000,
            maxIdLength: 128,
            strictResponses: false
        });

        class GovernanceNotificationError extends Error {

            constructor(
                message,
                code = "GOVERNANCE_NOTIFICATION_ERROR",
                details = null
            ) {
                super(message);

                this.name = "GovernanceNotificationError";
                this.code = code;
                this.details = details;
            }
        }

        class Notification {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError("Invalid notification options");
                }

                this.notifications = [];

                this.api = options.api || null;

                this.config = {
                    ...DEFAULT_CONFIG,
                    ...(options.config || {})
                };

                this.destroyed = false;

                this.metrics = {
                    requests: 0,
                    failures: 0,
                    loads: 0,
                    lastLoadAt: null,
                    lastError: null
                };

                this._validateConfig(this.config);
            }

            /*
            ==========================================
            VALIDATION
            ==========================================
            */

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceNotificationError(
                        "Notification module has been destroyed",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _validateConfig(config) {

                if (
                    !Number.isInteger(config.maxNotifications) ||
                    config.maxNotifications < 1 ||
                    !Number.isInteger(config.maxIdLength) ||
                    config.maxIdLength < 1 ||
                    typeof config.strictResponses !== "boolean"
                ) {
                    throw new GovernanceNotificationError(
                        "Invalid notification configuration",
                        "INVALID_CONFIG"
                    );
                }
            }

            _validateId(id) {

                if (
                    typeof id !== "string" &&
                    typeof id !== "number"
                ) {
                    throw new GovernanceNotificationError(
                        "Notification ID must be a string or number",
                        "INVALID_NOTIFICATION_ID"
                    );
                }

                const value = String(id).trim();

                if (
                    !value ||
                    value.length > this.config.maxIdLength
                ) {
                    throw new GovernanceNotificationError(
                        "Notification ID is empty or too long",
                        "INVALID_NOTIFICATION_ID"
                    );
                }

                return value;
            }

            _validateData(data) {

                if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data)
                ) {
                    throw new GovernanceNotificationError(
                        "Notification data must be an object",
                        "INVALID_NOTIFICATION_DATA"
                    );
                }

                return data;
            }

            /*
            ==========================================
            API RESOLUTION
            ==========================================
            */

            _resolveAPI() {

                if (this.api) {
                    return this.api;
                }

                if (
                    root &&
                    root.GovernanceAPI &&
                    typeof root.GovernanceAPI.request === "function"
                ) {
                    return root.GovernanceAPI;
                }

                if (typeof require === "function") {

                    try {

                        const imported = require("./api");

                        const api =
                            imported &&
                            imported.API &&
                            typeof imported.API.request === "function"
                                ? imported.API
                                : imported;

                        if (
                            api &&
                            typeof api.request === "function"
                        ) {
                            return api;
                        }

                    } catch (_) {
                        // Module may be running in a browser.
                    }
                }

                throw new GovernanceNotificationError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, body, options = {}) {

                this._assertActive();

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceNotificationError(
                        "Invalid GovernanceAPI implementation",
                        "INVALID_API"
                    );
                }

                this.metrics.requests++;

                try {

                    const result = await api.request(
                        method,
                        path,
                        body,
                        options
                    );

                    this.metrics.lastError = null;

                    return result;

                } catch (error) {

                    this.metrics.failures++;

                    this.metrics.lastError = {
                        message: error.message || String(error),
                        code: error.code || "API_REQUEST_FAILED",
                        timestamp: new Date().toISOString()
                    };

                    throw error;
                }
            }

            /*
            ==========================================
            RESPONSE NORMALIZATION
            ==========================================
            */

            _normalizeList(response) {

                let list = response;

                if (response && !Array.isArray(response)) {

                    if (Array.isArray(response.notifications)) {
                        list = response.notifications;

                    } else if (
                        response.data &&
                        Array.isArray(response.data.notifications)
                    ) {
                        list = response.data.notifications;

                    } else if (Array.isArray(response.data)) {
                        list = response.data;

                    } else if (this.config.strictResponses) {

                        throw new GovernanceNotificationError(
                            "Invalid notifications API response",
                            "INVALID_API_RESPONSE"
                        );

                    } else {
                        list = [];
                    }
                }

                if (!Array.isArray(list)) {
                    list = [];
                }

                if (list.length > this.config.maxNotifications) {
                    throw new GovernanceNotificationError(
                        "Notification count exceeds configured limit",
                        "NOTIFICATION_LIMIT_EXCEEDED"
                    );
                }

                return list;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {

                this._assertActive();

                const response = await this._request(
                    "GET",
                    "/notifications",
                    undefined,
                    options
                );

                const notifications = this._normalizeList(response);

                this.notifications = notifications;

                this.metrics.loads++;
                this.metrics.lastLoadAt = new Date().toISOString();

                return this.notifications;
            }

            /*
            ==========================================
            REFRESH
            ==========================================
            */

            async refresh(options = {}) {

                return this.load(options);
            }

            /*
            ==========================================
            LIST
            ==========================================
            */

            list() {

                this._assertActive();

                return this.notifications.slice();
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                const notificationId = this._validateId(id);

                return this._request(
                    "GET",
                    `/notifications/${encodeURIComponent(notificationId)}`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            CREATE
            ==========================================
            */

            async create(data = {}, options = {}) {

                const notificationData = this._validateData(data);

                return this._request(
                    "POST",
                    "/notifications",
                    notificationData,
                    options
                );
            }

            /*
            ==========================================
            READ
            ==========================================
            */

            async read(id, options = {}) {

                const notificationId = this._validateId(id);

                return this._request(
                    "POST",
                    `/notifications/${encodeURIComponent(notificationId)}/read`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            READ ALL
            ==========================================
            */

            async readAll(options = {}) {

                return this._request(
                    "POST",
                    "/notifications/read-all",
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {

                const notificationId = this._validateId(id);

                const result = await this._request(
                    "DELETE",
                    `/notifications/${encodeURIComponent(notificationId)}`,
                    undefined,
                    options
                );

                this.notifications = this.notifications.filter(
                    notification => {

                        if (!notification || typeof notification !== "object") {
                            return true;
                        }

                        return (
                            String(notification.id ?? "") !== notificationId &&
                            String(notification.notificationId ?? "") !== notificationId
                        );
                    }
                );

                return result;
            }

            /*
            ==========================================
            CLEAR
            ==========================================
            */

            async clear(options = {}) {

                const result = await this._request(
                    "DELETE",
                    "/notifications",
                    undefined,
                    options
                );

                this.notifications = [];

                return result;
            }

            /*
            ==========================================
            UNREAD
            ==========================================
            */

            unread() {

                this._assertActive();

                return this.notifications.filter(
                    notification =>
                        notification &&
                        typeof notification === "object" &&
                        !notification.read
                );
            }

            /*
            ==========================================
            READ COUNT
            ==========================================
            */

            readCount() {

                return this.notifications.filter(
                    notification =>
                        notification &&
                        typeof notification === "object" &&
                        Boolean(notification.read)
                ).length;
            }

            /*
            ==========================================
            COUNT
            ==========================================
            */

            count() {

                return this.notifications.length;
            }

            /*
            ==========================================
            LOCAL LOOKUP
            ==========================================
            */

            find(id) {

                const notificationId = String(id).trim();

                return this.notifications.find(notification => {

                    if (
                        !notification ||
                        typeof notification !== "object"
                    ) {
                        return false;
                    }

                    return (
                        String(notification.id ?? "") === notificationId ||
                        String(notification.notificationId ?? "") === notificationId
                    );

                }) || null;
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            configure(options = {}) {

                this._assertActive();

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new GovernanceNotificationError(
                        "Invalid configuration options",
                        "INVALID_CONFIG"
                    );
                }

                const next = {
                    ...this.config,
                    ...options
                };

                this._validateConfig(next);

                this.config = next;

                return this;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                return {
                    version: VERSION,
                    notifications: this.list(),
                    count: this.count(),
                    unread: this.unread().length,
                    read: this.readCount(),
                    metrics: {
                        ...this.metrics
                    }
                };
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    count: this.count(),
                    unread: this.unread().length,
                    read: this.readCount(),
                    version: VERSION,
                    destroyed: this.destroyed
                };
            }

            /*
            ==========================================
            HEALTH
            ==========================================
            */

            health() {

                return {
                    module: "notification",
                    version: VERSION,
                    status: this.destroyed ? "stopped" : "ready",
                    healthy: !this.destroyed,
                    notifications: this.count(),
                    unread: this.unread().length,
                    apiAvailable: Boolean(
                        this.api ||
                        (
                            root &&
                            root.GovernanceAPI &&
                            typeof root.GovernanceAPI.request === "function"
                        )
                    ),
                    metrics: this.getStats(),
                    timestamp: new Date().toISOString()
                };
            }

            /*
            ==========================================
            DESTROY
            ==========================================
            */

            destroy(options = {}) {

                if (this.destroyed) {
                    return false;
                }

                if (options.clearNotifications === true) {
                    this.notifications = [];
                }

                this.destroyed = true;

                return true;
            }
        }

        /*
        ==========================================
        DEFAULT INSTANCE
        ==========================================
        */

        const instance = new Notification();

        Object.defineProperties(instance, {

            Notification: {
                value: Notification,
                enumerable: true
            },

            GovernanceNotification: {
                value: instance,
                enumerable: true
            },

            GovernanceNotificationError: {
                value: GovernanceNotificationError,
                enumerable: true
            },

            VERSION: {
                value: VERSION,
                enumerable: true
            }

        });

        return instance;
    }
);
