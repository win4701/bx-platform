
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE QUORUM
Version: 4.2.0
====================================================

Features:
- Quorum loading and retrieval
- Quorum calculation and validation
- Requirement and participation queries
- Progress and history
- Statistics
- API dependency injection
- Browser and CommonJS support

Important:
- Quorum rules must be enforced by the server.
- This module does not independently calculate
  or cryptographically verify consensus quorum.
====================================================
*/

(function (root, factory) {

    const exported = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = exported;
    }

    if (root) {
        root.GovernanceQuorum = exported;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_CONFIG = Object.freeze({
            maxIdLength: 128
        });

        class GovernanceQuorumError extends Error {

            constructor(
                message,
                code = "GOVERNANCE_QUORUM_ERROR",
                details = null
            ) {
                super(message);

                this.name = "GovernanceQuorumError";
                this.code = code;
                this.details = details;
            }
        }

        class Quorum {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError("Invalid quorum options");
                }

                this.quorum = {};

                this.api = options.api || null;

                this.config = {
                    ...DEFAULT_CONFIG,
                    ...(options.config || {})
                };

                this.destroyed = false;

                this.metrics = {
                    requests: 0,
                    failures: 0,
                    successfulLoads: 0,
                    lastLoadAt: null,
                    lastError: null
                };

                this._validateConfig(this.config);
            }

            /*
            ==========================================
            CONFIG VALIDATION
            ==========================================
            */

            _validateConfig(config) {

                if (
                    !Number.isInteger(config.maxIdLength) ||
                    config.maxIdLength < 1
                ) {
                    throw new GovernanceQuorumError(
                        "Invalid maxIdLength configuration",
                        "INVALID_CONFIG"
                    );
                }
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceQuorumError(
                        "Quorum module has been destroyed",
                        "MODULE_DESTROYED"
                    );
                }
            }

            /*
            ==========================================
            ID VALIDATION
            ==========================================
            */

            _validateId(id) {

                if (
                    typeof id !== "string" &&
                    typeof id !== "number"
                ) {
                    throw new GovernanceQuorumError(
                        "Quorum ID must be a string or number",
                        "INVALID_QUORUM_ID"
                    );
                }

                const value = String(id).trim();

                if (
                    !value ||
                    value.length > this.config.maxIdLength
                ) {
                    throw new GovernanceQuorumError(
                        "Quorum ID is empty or too long",
                        "INVALID_QUORUM_ID"
                    );
                }

                return value;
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
                        // The module may be running in a browser.
                    }
                }

                throw new GovernanceQuorumError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            /*
            ==========================================
            API REQUEST
            ==========================================
            */

            async _request(method, path, body, options = {}) {

                this._assertActive();

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceQuorumError(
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
            LOAD
            ==========================================
            */

            async load(options = {}) {

                this._assertActive();

                const result = await this._request(
                    "GET",
                    "/quorum",
                    undefined,
                    options
                );

                if (
                    result === null ||
                    typeof result !== "object" ||
                    Array.isArray(result)
                ) {
                    throw new GovernanceQuorumError(
                        "Invalid quorum response",
                        "INVALID_API_RESPONSE"
                    );
                }

                this.quorum = result;

                this.metrics.successfulLoads++;
                this.metrics.lastLoadAt = new Date().toISOString();

                return this.quorum;
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "GET",
                    `/quorum/${encodeURIComponent(quorumId)}`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            CALCULATE
            ==========================================
            */

            async calculate(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "POST",
                    `/quorum/${encodeURIComponent(quorumId)}/calculate`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            VALIDATE
            ==========================================
            */

            async validate(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "GET",
                    `/quorum/${encodeURIComponent(quorumId)}/validate`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            REQUIREMENT
            ==========================================
            */

            async requirement(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "GET",
                    `/quorum/${encodeURIComponent(quorumId)}/requirement`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            PARTICIPATION
            ==========================================
            */

            async participation(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "GET",
                    `/quorum/${encodeURIComponent(quorumId)}/participation`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            PROGRESS
            ==========================================
            */

            async progress(id, options = {}) {

                const quorumId = this._validateId(id);

                return this._request(
                    "GET",
                    `/quorum/${encodeURIComponent(quorumId)}/progress`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            HISTORY
            ==========================================
            */

            async history(options = {}) {

                return this._request(
                    "GET",
                    "/quorum/history",
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            async statistics(options = {}) {

                return this._request(
                    "GET",
                    "/quorum/statistics",
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            LOCAL STATE
            ==========================================
            */

            getState() {

                this._assertActive();

                return {
                    ...this.quorum
                };
            }

            /*
            ==========================================
            RESET
            ==========================================
            */

            reset() {

                this._assertActive();

                this.quorum = {};

                return true;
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
                    throw new GovernanceQuorumError(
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

                this._assertActive();

                return {
                    version: VERSION,
                    quorum: {
                        ...this.quorum
                    },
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
                    loaded: Object.keys(this.quorum).length,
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
                    module: "quorum",
                    version: VERSION,
                    status: this.destroyed ? "stopped" : "ready",
                    healthy: !this.destroyed,
                    loaded: Object.keys(this.quorum).length,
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

                if (options.clearState === true) {
                    this.quorum = {};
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

        const instance = new Quorum();

        Object.defineProperties(instance, {

            Quorum: {
                value: Quorum,
                enumerable: true
            },

            GovernanceQuorum: {
                value: instance,
                enumerable: true
            },

            GovernanceQuorumError: {
                value: GovernanceQuorumError,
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
