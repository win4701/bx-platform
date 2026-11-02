
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE VOTING
Version: 4.2.0
====================================================

Features:
- Voting lifecycle management
- Create / Update / Delete
- Cast / Approve / Reject / Abstain
- Results and history
- Statistics
- API dependency injection
- Response validation
- Lifecycle and metrics

Compatibility:
- Preserves V3 public methods and routes
- Does not assume voting rules or quorum formulas
- Does not assume vote status values
====================================================
*/

(function (root, factory) {
    const api = factory();

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }

    if (root) {
        root.GovernanceVoting = api;
    }
})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function () {

        const VERSION = "4.2.0";

        const hasOwn = (object, key) =>
            Object.prototype.hasOwnProperty.call(object, key);

        function isObject(value) {
            return (
                value !== null &&
                typeof value === "object" &&
                !Array.isArray(value)
            );
        }

        function clone(value) {
            if (Array.isArray(value)) {
                return value.map(clone);
            }

            if (isObject(value)) {
                const result = {};

                for (const [key, item] of Object.entries(value)) {
                    if (
                        key === "__proto__" ||
                        key === "prototype" ||
                        key === "constructor"
                    ) {
                        continue;
                    }

                    result[key] = clone(item);
                }

                return result;
            }

            return value;
        }

        class GovernanceVotingError extends Error {
            constructor(
                message,
                code = "GOVERNANCE_VOTING_ERROR",
                details = null
            ) {
                super(message);

                this.name = "GovernanceVotingError";
                this.code = code;
                this.details = details;
            }
        }

        class GovernanceVoting {

            constructor(options = {}) {
                if (!isObject(options)) {
                    throw new TypeError(
                        "Voting options must be an object"
                    );
                }

                this.votes = [];

                this.api = options.api || null;

                this.config = {
                    strictResponses: options.strictResponses !== false,
                    maxCollectionSize:
                        Number.isSafeInteger(options.maxCollectionSize) &&
                        options.maxCollectionSize > 0
                            ? options.maxCollectionSize
                            : 10000
                };

                this.metrics = {
                    loads: 0,
                    gets: 0,
                    creates: 0,
                    updates: 0,
                    deletes: 0,
                    casts: 0,
                    approvals: 0,
                    rejections: 0,
                    abstentions: 0,
                    resultReads: 0,
                    historyReads: 0,
                    statisticsReads: 0,
                    errors: 0,
                    lastOperation: null,
                    lastError: null,
                    lastUpdated: null
                };

                this.started = false;
                this.destroyed = false;
                this.inFlight = new Map();
            }

            /*
            ==========================================
            INTERNAL
            ==========================================
            */

            _assertActive() {
                if (this.destroyed) {
                    throw new GovernanceVotingError(
                        "Voting module has been destroyed",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _resolveAPI() {
                this._assertActive();

                if (this.api) {
                    return this.api;
                }

                if (
                    typeof require === "function" &&
                    typeof module !== "undefined" &&
                    module.exports
                ) {
                    try {
                        const imported = require("./api");

                        this.api =
                            imported && imported.default
                                ? imported.default
                                : imported;

                        if (this.api && this.api.API) {
                            this.api = this.api.API;
                        }

                        if (this.api) {
                            return this.api;
                        }
                    } catch (error) {
                        // Fall through to browser global.
                    }
                }

                if (
                    typeof globalThis !== "undefined" &&
                    globalThis.GovernanceAPI
                ) {
                    this.api = globalThis.GovernanceAPI;
                    return this.api;
                }

                throw new GovernanceVotingError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            _assertAPI() {
                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceVotingError(
                        "GovernanceAPI.request is not available",
                        "API_METHOD_UNAVAILABLE"
                    );
                }

                return api;
            }

            _validateId(id) {
                if (
                    id === undefined ||
                    id === null ||
                    (typeof id !== "string" && typeof id !== "number")
                ) {
                    throw new GovernanceVotingError(
                        "Vote ID must be a string or number",
                        "INVALID_VOTE_ID"
                    );
                }

                const value = String(id);

                if (
                    value.trim() === "" ||
                    value.length > 256 ||
                    /[\u0000-\u001F\u007F]/.test(value)
                ) {
                    throw new GovernanceVotingError(
                        "Vote ID is invalid",
                        "INVALID_VOTE_ID"
                    );
                }

                return value;
            }

            _encodeId(id) {
                return encodeURIComponent(this._validateId(id));
            }

            _validateData(data, label = "Vote data") {
                if (!isObject(data)) {
                    throw new GovernanceVotingError(
                        `${label} must be an object`,
                        "INVALID_VOTE_DATA"
                    );
                }

                return data;
            }

            _normalizeVote(response) {
                if (response === undefined || response === null) {
                    if (this.config.strictResponses) {
                        throw new GovernanceVotingError(
                            "Vote response is empty",
                            "INVALID_VOTE_RESPONSE"
                        );
                    }

                    return response;
                }

                if (
                    isObject(response) &&
                    hasOwn(response, "data") &&
                    isObject(response.data)
                ) {
                    return clone(response.data);
                }

                return clone(response);
            }

            _normalizeList(response, key = "votes") {
                let data = response;

                if (
                    isObject(data) &&
                    hasOwn(data, "data")
                ) {
                    data = data.data;
                }

                if (
                    isObject(data) &&
                    hasOwn(data, key)
                ) {
                    data = data[key];
                }

                if (!Array.isArray(data)) {
                    if (!this.config.strictResponses) {
                        return [];
                    }

                    throw new GovernanceVotingError(
                        `Invalid ${key} response`,
                        "INVALID_VOTE_LIST"
                    );
                }

                if (data.length > this.config.maxCollectionSize) {
                    throw new GovernanceVotingError(
                        `${key} exceeds the configured limit`,
                        "COLLECTION_LIMIT_EXCEEDED",
                        {
                            limit: this.config.maxCollectionSize,
                            received: data.length
                        }
                    );
                }

                return clone(data);
            }

            _updateLocal(id, vote) {
                const normalizedId = String(id);

                const index = this.votes.findIndex(item =>
                    item &&
                    String(item.id ?? item.voteId ?? "") === normalizedId
                );

                if (index === -1) {
                    this.votes.push(clone(vote));
                } else {
                    this.votes[index] = clone(vote);
                }
            }

            _removeLocal(id) {
                const normalizedId = String(id);

                this.votes = this.votes.filter(item =>
                    !item ||
                    String(item.id ?? item.voteId ?? "") !== normalizedId
                );
            }

            _recordError(error, operation) {
                this.metrics.errors += 1;

                this.metrics.lastError = {
                    message: error?.message || String(error),
                    code: error?.code || "UNKNOWN_ERROR",
                    operation,
                    timestamp: new Date().toISOString()
                };

                throw error;
            }

            async _run(operation, callback) {
                this._assertActive();

                try {
                    const result = await callback();

                    this.metrics.lastOperation = operation;
                    this.metrics.lastError = null;

                    return result;
                } catch (error) {
                    return this._recordError(error, operation);
                }
            }

            async _request(method, path, body, options) {
                const api = this._assertAPI();

                return api.request(
                    method,
                    path,
                    body,
                    options
                );
            }

            _singleFlight(key, callback) {
                if (this.inFlight.has(key)) {
                    return this.inFlight.get(key);
                }

                const promise = Promise.resolve()
                    .then(callback)
                    .finally(() => {
                        if (this.inFlight.get(key) === promise) {
                            this.inFlight.delete(key);
                        }
                    });

                this.inFlight.set(key, promise);

                return promise;
            }

            _timestamp() {
                this.metrics.lastUpdated =
                    new Date().toISOString();
            }

            /*
            ==========================================
            LIFECYCLE
            ==========================================
            */

            async start() {
                this._assertActive();

                this._assertAPI();

                this.started = true;

                return this;
            }

            async stop() {
                this._assertActive();

                this.started = false;

                return true;
            }

            /*
            ==========================================
            LOAD
            ==========================================
            */

            async load(options = {}) {
                return this._singleFlight("load", () =>
                    this._run("load", async () => {
                        const response = await this._request(
                            "GET",
                            "/votes",
                            undefined,
                            options
                        );

                        this.votes = this._normalizeList(
                            response,
                            "votes"
                        );

                        this.metrics.loads += 1;

                        this._timestamp();

                        return this.list();
                    })
                );
            }

            /*
            ==========================================
            LIST
            ==========================================
            */

            list() {
                this._assertActive();

                return clone(this.votes);
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {
                return this._run("get", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "GET",
                        `/votes/${voteId}`,
                        undefined,
                        options
                    );

                    this.metrics.gets += 1;

                    return this._normalizeVote(response);
                });
            }

            /*
            ==========================================
            CREATE
            ==========================================
            */

            async create(data = {}, options = {}) {
                return this._run("create", async () => {
                    this._validateData(data);

                    const response = await this._request(
                        "POST",
                        "/votes",
                        data,
                        options
                    );

                    const result = this._normalizeVote(response);

                    if (isObject(result)) {
                        const id = result.id ?? result.voteId;

                        if (id !== undefined && id !== null) {
                            this._updateLocal(id, result);
                        }
                    }

                    this.metrics.creates += 1;

                    this._timestamp();

                    return result;
                });
            }

            /*
            ==========================================
            UPDATE
            ==========================================
            */

            async update(id, data = {}, options = {}) {
                return this._run("update", async () => {
                    const voteId = this._encodeId(id);

                    this._validateData(data);

                    const response = await this._request(
                        "PUT",
                        `/votes/${voteId}`,
                        data,
                        options
                    );

                    const result = this._normalizeVote(response);

                    if (isObject(result)) {
                        this._updateLocal(id, result);
                    }

                    this.metrics.updates += 1;

                    this._timestamp();

                    return result;
                });
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {
                return this._run("delete", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "DELETE",
                        `/votes/${voteId}`,
                        undefined,
                        options
                    );

                    this._removeLocal(id);

                    this.metrics.deletes += 1;

                    this._timestamp();

                    return response;
                });
            }

            /*
            ==========================================
            CAST
            ==========================================
            */

            async cast(id, data = {}, options = {}) {
                return this._run("cast", async () => {
                    const voteId = this._encodeId(id);

                    this._validateData(data, "Cast data");

                    const response = await this._request(
                        "POST",
                        `/votes/${voteId}/cast`,
                        data,
                        options
                    );

                    this.metrics.casts += 1;

                    this._timestamp();

                    return this._normalizeVote(response);
                });
            }

            /*
            ==========================================
            APPROVE
            ==========================================
            */

            async approve(id, options = {}) {
                return this._run("approve", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/votes/${voteId}/approve`,
                        undefined,
                        options
                    );

                    this.metrics.approvals += 1;

                    this._timestamp();

                    return this._normalizeVote(response);
                });
            }

            /*
            ==========================================
            REJECT
            ==========================================
            */

            async reject(id, options = {}) {
                return this._run("reject", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/votes/${voteId}/reject`,
                        undefined,
                        options
                    );

                    this.metrics.rejections += 1;

                    this._timestamp();

                    return this._normalizeVote(response);
                });
            }

            /*
            ==========================================
            ABSTAIN
            ==========================================
            */

            async abstain(id, options = {}) {
                return this._run("abstain", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "POST",
                        `/votes/${voteId}/abstain`,
                        undefined,
                        options
                    );

                    this.metrics.abstentions += 1;

                    this._timestamp();

                    return this._normalizeVote(response);
                });
            }

            /*
            ==========================================
            RESULTS
            ==========================================
            */

            async results(id, options = {}) {
                return this._run("results", async () => {
                    const voteId = this._encodeId(id);

                    const response = await this._request(
                        "GET",
                        `/votes/${voteId}/results`,
                        undefined,
                        options
                    );

                    if (
                        response === undefined ||
                        response === null
                    ) {
                        throw new GovernanceVotingError(
                            "Vote results response is empty",
                            "INVALID_VOTE_RESULTS"
                        );
                    }

                    this.metrics.resultReads += 1;

                    return clone(response);
                });
            }

            /*
            ==========================================
            HISTORY
            ==========================================
            */

            async history(options = {}) {
                return this._run("history", async () => {
                    const response = await this._request(
                        "GET",
                        "/votes/history",
                        undefined,
                        options
                    );

                    const result = this._normalizeList(
                        response,
                        "history"
                    );

                    this.metrics.historyReads += 1;

                    return result;
                });
            }

            /*
            ==========================================
            STATISTICS
            ==========================================
            */

            async statistics(options = {}) {
                return this._run("statistics", async () => {
                    const response = await this._request(
                        "GET",
                        "/votes/statistics",
                        undefined,
                        options
                    );

                    if (!isObject(response)) {
                        throw new GovernanceVotingError(
                            "Invalid voting statistics response",
                            "INVALID_STATISTICS_RESPONSE"
                        );
                    }

                    this.metrics.statisticsReads += 1;

                    return clone(response);
                });
            }

            /*
            ==========================================
            COUNT
            ==========================================
            */

            count() {
                this._assertActive();

                return this.votes.length;
            }

            /*
            ==========================================
            FIND
            ==========================================
            */

            find(id) {
                this._assertActive();

                const voteId = this._validateId(id);

                const vote = this.votes.find(item =>
                    item &&
                    String(item.id ?? item.voteId ?? "") === voteId
                );

                return vote ? clone(vote) : null;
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
                    started: this.started,
                    destroyed: this.destroyed,
                    votes: this.list(),
                    metrics: clone(this.metrics)
                };
            }

            /*
            ==========================================
            CONFIGURATION
            ==========================================
            */

            configure(options = {}) {
                this._assertActive();

                if (!isObject(options)) {
                    throw new TypeError(
                        "Configuration must be an object"
                    );
                }

                if (hasOwn(options, "api")) {
                    if (
                        options.api !== null &&
                        !isObject(options.api)
                    ) {
                        throw new TypeError(
                            "API must be an object or null"
                        );
                    }

                    this.api = options.api;
                }

                if (hasOwn(options, "strictResponses")) {
                    if (typeof options.strictResponses !== "boolean") {
                        throw new TypeError(
                            "strictResponses must be boolean"
                        );
                    }

                    this.config.strictResponses =
                        options.strictResponses;
                }

                if (hasOwn(options, "maxCollectionSize")) {
                    if (
                        !Number.isSafeInteger(options.maxCollectionSize) ||
                        options.maxCollectionSize <= 0
                    ) {
                        throw new TypeError(
                            "maxCollectionSize must be a positive safe integer"
                        );
                    }

                    this.config.maxCollectionSize =
                        options.maxCollectionSize;
                }

                return this;
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {
                this._assertActive();

                return {
                    ...clone(this.metrics),
                    count: this.votes.length,
                    inFlight: this.inFlight.size,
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
                    module: "voting",
                    version: VERSION,
                    online: !this.destroyed,
                    healthy: !this.destroyed,
                    started: this.started,
                    votes: this.votes.length,
                    inFlight: this.inFlight.size,
                    timestamp: new Date().toISOString(),
                    metrics: this.getStats()
                };
            }

            /*
            ==========================================
            DESTROY
            ==========================================
            */

            async destroy() {
                if (this.destroyed) {
                    return true;
                }

                this.started = false;

                // Existing HTTP requests are not cancelled here.
                // The API layer must handle AbortSignal if cancellation
                // is required by the application.

                this.inFlight.clear();
                this.votes = [];
                this.api = null;

                this.destroyed = true;

                return true;
            }
        }

        const instance = new GovernanceVoting();

        instance.GovernanceVoting = GovernanceVoting;
        instance.GovernanceVotingError = GovernanceVotingError;
        instance.VERSION = VERSION;

        return instance;
    }
);
