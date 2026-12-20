
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE DELEGATE
Version: 4.2.0
====================================================

Features:
- Load delegates
- Get delegate details
- Create, update and delete delegates
- Assign members
- Revoke delegation
- Retrieve delegate members
- Retrieve delegate statistics
- API dependency injection
- Input validation
- Lifecycle management
- Runtime metrics

Compatibility:
- Preserves V3.0.0 public methods
- Preserves original API paths
- Browser and CommonJS support
====================================================
*/

(function (root, factory) {

    const instance = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = instance;
        module.exports.GovernanceDelegate = instance.GovernanceDelegate;
        module.exports.Delegate = instance.GovernanceDelegate;
        module.exports.VERSION = instance.VERSION;
    }

    if (root) {
        root.GovernanceDelegate = instance;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_OPTIONS = Object.freeze({
            maxDelegates: 100000,
            strictResponses: false
        });

        class GovernanceDelegateError extends Error {

            constructor(
                message,
                code = "DELEGATE_ERROR",
                details = {}
            ) {
                super(message);

                this.name = "GovernanceDelegateError";
                this.code = code;
                this.details = details;

                if (Error.captureStackTrace) {
                    Error.captureStackTrace(
                        this,
                        GovernanceDelegateError
                    );
                }
            }
        }

        class Delegate {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError(
                        "Delegate options must be an object."
                    );
                }

                this.options = {
                    ...DEFAULT_OPTIONS,
                    ...options
                };

                this.api = options.api || null;

                this.delegates = [];

                this.started = false;
                this.destroyed = false;

                this.metrics = {
                    loads: 0,
                    reads: 0,
                    creates: 0,
                    updates: 0,
                    deletes: 0,
                    assignments: 0,
                    revocations: 0,
                    memberReads: 0,
                    statisticsReads: 0,
                    errors: 0,
                    lastOperation: null,
                    lastError: null,
                    lastUpdated: null
                };

                this._validateOptions();
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            _validateOptions() {

                if (
                    !Number.isSafeInteger(
                        this.options.maxDelegates
                    ) ||
                    this.options.maxDelegates < 1
                ) {
                    throw new GovernanceDelegateError(
                        "maxDelegates must be a positive safe integer.",
                        "INVALID_CONFIGURATION"
                    );
                }

                if (
                    typeof this.options.strictResponses !== "boolean"
                ) {
                    throw new GovernanceDelegateError(
                        "strictResponses must be boolean.",
                        "INVALID_CONFIGURATION"
                    );
                }
            }

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceDelegateError(
                        "Delegate module has been destroyed.",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _validateId(id) {

                if (
                    typeof id !== "string" &&
                    typeof id !== "number"
                ) {
                    throw new GovernanceDelegateError(
                        "Delegate ID must be a string or number.",
                        "INVALID_DELEGATE_ID"
                    );
                }

                const value = String(id).trim();

                if (!value || value.length > 256) {
                    throw new GovernanceDelegateError(
                        "Delegate ID is empty or too long.",
                        "INVALID_DELEGATE_ID"
                    );
                }

                return value;
            }

            _validateObject(data, label = "Data") {

                if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data)
                ) {
                    throw new GovernanceDelegateError(
                        `${label} must be an object.`,
                        "INVALID_DATA"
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

                this._assertActive();

                if (this.api) {
                    return this.api;
                }

                if (root && root.GovernanceAPI) {
                    return root.GovernanceAPI;
                }

                if (typeof require === "function") {

                    try {

                        const imported = require("./api");

                        this.api =
                            imported && imported.API
                                ? imported.API
                                : imported;

                        if (this.api) {
                            return this.api;
                        }

                    } catch (error) {

                        throw new GovernanceDelegateError(
                            "Unable to load GovernanceAPI.",
                            "API_LOAD_FAILED",
                            {
                                cause: error.message
                            }
                        );
                    }
                }

                throw new GovernanceDelegateError(
                    "GovernanceAPI is not available.",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, body, options) {

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceDelegateError(
                        "GovernanceAPI.request is not available.",
                        "INVALID_API_CONTRACT"
                    );
                }

                return api.request(
                    method,
                    path,
                    body,
                    options
                );
            }

            /*
            ==========================================
            RESPONSE HANDLING
            ==========================================
            */

            _normalizeDelegates(response) {

                if (Array.isArray(response)) {
                    return response;
                }

                if (
                    response &&
                    typeof response === "object"
                ) {
                    if (Array.isArray(response.delegates)) {
                        return response.delegates;
                    }

                    if (Array.isArray(response.data)) {
                        return response.data;
                    }

                    if (
                        response.data &&
                        Array.isArray(response.data.delegates)
                    ) {
                        return response.data.delegates;
                    }
                }

                if (this.options.strictResponses) {
                    throw new GovernanceDelegateError(
                        "API returned an invalid delegates list.",
                        "INVALID_API_RESPONSE"
                    );
                }

                return [];
            }

            _setDelegates(response) {

                const delegates = this._normalizeDelegates(
                    response
                );

                if (
                    delegates.length >
                    this.options.maxDelegates
                ) {
                    throw new GovernanceDelegateError(
                        "Delegate list exceeds the configured limit.",
                        "DELEGATE_LIMIT_EXCEEDED"
                    );
                }

                this.delegates = delegates;

                return this.delegates;
            }

            _path(id, suffix = "") {

                return (
                    "/delegates/" +
                    encodeURIComponent(this._validateId(id)) +
                    suffix
                );
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            _record(operation, error = null) {

                this.metrics.lastOperation = operation;

                if (error) {

                    this.metrics.errors++;

                    this.metrics.lastError = {
                        message: error.message,
                        code: error.code || "UNKNOWN_ERROR",
                        timestamp: Date.now()
                    };

                    return;
                }

                this.metrics.lastError = null;
                this.metrics.lastUpdated = Date.now();
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            start() {

                this._assertActive();

                this.started = true;

                return this;
            }

            stop() {

                this._assertActive();

                this.started = false;

                return this;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/delegates",
                        undefined,
                        options
                    );

                    this._setDelegates(response);

                    this.metrics.loads++;

                    this._record("load");

                    return this.delegates;

                } catch (error) {

                    this._record("load", error);

                    throw error;
                }
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                this._assertActive();

                const path = this._path(id);

                try {

                    const response = await this._request(
                        "GET",
                        path,
                        undefined,
                        options
                    );

                    this.metrics.reads++;

                    this._record("get");

                    return response;

                } catch (error) {

                    this._record("get", error);

                    throw error;
                }
            }

            /*
            ==========================================
            CREATE
            ==========================================
            */

            async create(data = {}, options = {}) {

                this._assertActive();

                this._validateObject(
                    data,
                    "Delegate data"
                );

                try {

                    const response = await this._request(
                        "POST",
                        "/delegates",
                        data,
                        options
                    );

                    this.metrics.creates++;

                    this._record("create");

                    return response;

                } catch (error) {

                    this._record("create", error);

                    throw error;
                }
            }

            /*
            ==========================================
            UPDATE
            ==========================================
            */

            async update(id, data = {}, options = {}) {

                this._assertActive();

                this._validateObject(
                    data,
                    "Delegate update data"
                );

                const path = this._path(id);

                try {

                    const response = await this._request(
                        "PUT",
                        path,
                        data,
                        options
                    );

                    this.metrics.updates++;

                    this._record("update");

                    return response;

                } catch (error) {

                    this._record("update", error);

                    throw error;
                }
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {

                this._assertActive();

                const path = this._path(id);

                try {

                    const response = await this._request(
                        "DELETE",
                        path,
                        undefined,
                        options
                    );

                    this.delegates = this.delegates.filter(
                        delegate => {

                            if (
                                !delegate ||
                                typeof delegate !== "object"
                            ) {
                                return true;
                            }

                            const delegateId =
                                delegate.id ??
                                delegate.delegateId;

                            return String(delegateId ?? "") !==
                                String(id);
                        }
                    );

                    this.metrics.deletes++;

                    this._record("delete");

                    return response;

                } catch (error) {

                    this._record("delete", error);

                    throw error;
                }
            }

            /*
            ==========================================
            ASSIGN
            ==========================================
            */

            async assign(id, member, options = {}) {

                this._assertActive();

                this._validateObject(
                    member,
                    "Member data"
                );

                const path = this._path(
                    id,
                    "/assign"
                );

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        member,
                        options
                    );

                    this.metrics.assignments++;

                    this._record("assign");

                    return response;

                } catch (error) {

                    this._record("assign", error);

                    throw error;
                }
            }

            /*
            ==========================================
            REVOKE
            ==========================================
            */

            async revoke(id, options = {}) {

                this._assertActive();

                const path = this._path(
                    id,
                    "/revoke"
                );

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        undefined,
                        options
                    );

                    this.metrics.revocations++;

                    this._record("revoke");

                    return response;

                } catch (error) {

                    this._record("revoke", error);

                    throw error;
                }
            }

            /*
            ==========================================
            MEMBERS
            ==========================================
            */

            async members(id, options = {}) {

                this._assertActive();

                const path = this._path(
                    id,
                    "/members"
                );

                try {

                    const response = await this._request(
                        "GET",
                        path,
                        undefined,
                        options
                    );

                    this.metrics.memberReads++;

                    this._record("members");

                    return response;

                } catch (error) {

                    this._record("members", error);

                    throw error;
                }
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            async statistics(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/delegates/statistics",
                        undefined,
                        options
                    );

                    this.metrics.statisticsReads++;

                    this._record("statistics");

                    return response;

                } catch (error) {

                    this._record("statistics", error);

                    throw error;
                }
            }

            /*
            ==========================================
            COUNT
            ==========================================
            */

            count() {

                this._assertActive();

                return this.delegates.length;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                this._assertActive();

                return this.delegates.slice();
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    delegateCount: this.delegates.length,
                    started: this.started,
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
                    module: "delegate",
                    version: VERSION,
                    status: this.destroyed
                        ? "destroyed"
                        : "ready",
                    started: this.started,
                    delegates: this.delegates.length,
                    apiAvailable: Boolean(
                        this.api ||
                        (root && root.GovernanceAPI)
                    ),
                    metrics: this.getStats()
                };
            }

            /*
            ==========================================
            DESTROY
            ==========================================
            */

            destroy(options = {}) {

                if (this.destroyed) {
                    return true;
                }

                this.started = false;

                if (options.clear !== false) {
                    this.delegates = [];
                }

                if (options.releaseAPI === true) {
                    this.api = null;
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

        const instance = new Delegate();

        instance.GovernanceDelegate = Delegate;
        instance.Delegate = Delegate;
        instance.DelegateError = GovernanceDelegateError;
        instance.VERSION = VERSION;

        return instance;
    }
);
