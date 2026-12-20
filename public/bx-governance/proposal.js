
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE PROPOSAL
Version: 4.2.0
====================================================

Responsibilities:
- Load governance proposals
- Retrieve a proposal
- Create and update proposals
- Delete, execute and cancel proposals
- Retrieve active and completed proposals
- Track local proposal state
- Expose health and lifecycle methods

Compatibility:
- Preserves V3.0.0 public methods
- Preserves existing API endpoint paths
- Supports browser and CommonJS environments
====================================================
*/

(function (root, factory) {

    const GovernanceProposal = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = GovernanceProposal;
        module.exports.GovernanceProposal = GovernanceProposal;
        module.exports.Proposal = GovernanceProposal.Proposal;
        module.exports.VERSION = GovernanceProposal.VERSION;
    }

    if (root) {
        root.GovernanceProposal = GovernanceProposal;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_OPTIONS = Object.freeze({
            maxProposals: 100000,
            strictResponses: false
        });

        class GovernanceProposalError extends Error {

            constructor(message, code = "GOVERNANCE_PROPOSAL_ERROR", details = {}) {
                super(message);

                this.name = "GovernanceProposalError";
                this.code = code;
                this.details = details;

                if (Error.captureStackTrace) {
                    Error.captureStackTrace(this, GovernanceProposalError);
                }
            }
        }

        class Proposal {

            constructor(options = {}) {

                if (!options || typeof options !== "object" || Array.isArray(options)) {
                    throw new TypeError("Proposal options must be an object.");
                }

                this.options = {
                    ...DEFAULT_OPTIONS,
                    ...options
                };

                this.api = options.api || null;

                this.proposals = [];

                this.started = false;
                this.destroyed = false;

                this.metrics = {
                    loads: 0,
                    reads: 0,
                    creates: 0,
                    updates: 0,
                    deletes: 0,
                    executions: 0,
                    cancellations: 0,
                    errors: 0,
                    lastOperation: null,
                    lastError: null,
                    lastUpdated: null
                };
            }

            /*
            ==========================================
            INTERNAL VALIDATION
            ==========================================
            */

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceProposalError(
                        "Proposal module has been destroyed.",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _validateId(id) {

                if (
                    !(
                        typeof id === "string" ||
                        typeof id === "number"
                    )
                ) {
                    throw new GovernanceProposalError(
                        "Proposal ID must be a string or number.",
                        "INVALID_PROPOSAL_ID"
                    );
                }

                const value = String(id).trim();

                if (!value || value.length > 256) {
                    throw new GovernanceProposalError(
                        "Proposal ID is empty or too long.",
                        "INVALID_PROPOSAL_ID"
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
                    throw new GovernanceProposalError(
                        "Proposal data must be an object.",
                        "INVALID_PROPOSAL_DATA"
                    );
                }

                return data;
            }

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
                        throw new GovernanceProposalError(
                            "Unable to load GovernanceAPI.",
                            "API_LOAD_FAILED",
                            { cause: error.message }
                        );
                    }
                }

                throw new GovernanceProposalError(
                    "GovernanceAPI is not available.",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, body, options) {

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceProposalError(
                        "GovernanceAPI.request is not available.",
                        "INVALID_API_CONTRACT"
                    );
                }

                if (body === undefined) {
                    return api.request(method, path, undefined, options);
                }

                return api.request(method, path, body, options);
            }

            _record(operation, error = null) {

                this.metrics.lastOperation = operation;

                if (error) {
                    this.metrics.errors++;
                    this.metrics.lastError = {
                        message: error.message,
                        code: error.code || "UNKNOWN_ERROR",
                        timestamp: Date.now()
                    };
                } else {
                    this.metrics.lastError = null;
                    this.metrics.lastUpdated = Date.now();
                }
            }

            _normalizeProposalList(response) {

                if (Array.isArray(response)) {
                    return response;
                }

                if (
                    response &&
                    typeof response === "object"
                ) {
                    if (Array.isArray(response.proposals)) {
                        return response.proposals;
                    }

                    if (Array.isArray(response.data)) {
                        return response.data;
                    }

                    if (
                        response.data &&
                        Array.isArray(response.data.proposals)
                    ) {
                        return response.data.proposals;
                    }
                }

                if (this.options.strictResponses) {
                    throw new GovernanceProposalError(
                        "API returned an invalid proposal list.",
                        "INVALID_API_RESPONSE"
                    );
                }

                return [];
            }

            _setProposals(response) {

                const proposals = this._normalizeProposalList(response);

                if (proposals.length > this.options.maxProposals) {
                    throw new GovernanceProposalError(
                        "Proposal list exceeds the configured limit.",
                        "PROPOSAL_LIMIT_EXCEEDED"
                    );
                }

                this.proposals = proposals;

                return this.proposals;
            }

            _path(id, suffix = "") {

                const safeId = encodeURIComponent(
                    this._validateId(id)
                );

                return `/proposals/${safeId}${suffix}`;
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
                        "/proposals",
                        undefined,
                        options
                    );

                    this._setProposals(response);

                    this.metrics.loads++;

                    this._record("load");

                    return this.proposals;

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

                this._validateData(data);

                try {

                    const response = await this._request(
                        "POST",
                        "/proposals",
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

                this._validateData(data);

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

                    this.proposals = this.proposals.filter(
                        proposal => {
                            if (!proposal || typeof proposal !== "object") {
                                return true;
                            }

                            return String(
                                proposal.id ?? proposal.proposalId ?? ""
                            ) !== String(id);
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
            EXECUTE
            ==========================================
            */

            async execute(id, options = {}) {

                this._assertActive();

                const path = this._path(id, "/execute");

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        undefined,
                        options
                    );

                    this.metrics.executions++;

                    this._record("execute");

                    return response;

                } catch (error) {

                    this._record("execute", error);

                    throw error;
                }
            }

            /*
            ==========================================
            CANCEL
            ==========================================
            */

            async cancel(id, options = {}) {

                this._assertActive();

                const path = this._path(id, "/cancel");

                try {

                    const response = await this._request(
                        "POST",
                        path,
                        undefined,
                        options
                    );

                    this.metrics.cancellations++;

                    this._record("cancel");

                    return response;

                } catch (error) {

                    this._record("cancel", error);

                    throw error;
                }
            }

            /*
            ==========================================
            ACTIVE
            ==========================================
            */

            async active(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/proposals/active",
                        undefined,
                        options
                    );

                    this._record("active");

                    return this._normalizeProposalList(response);

                } catch (error) {

                    this._record("active", error);

                    throw error;
                }
            }

            /*
            ==========================================
            COMPLETED
            ==========================================
            */

            async completed(options = {}) {

                this._assertActive();

                try {

                    const response = await this._request(
                        "GET",
                        "/proposals/completed",
                        undefined,
                        options
                    );

                    this._record("completed");

                    return this._normalizeProposalList(response);

                } catch (error) {

                    this._record("completed", error);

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

                return this.proposals.length;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                this._assertActive();

                return this.proposals.slice();
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    proposalCount: this.proposals.length,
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
                    module: "proposal",
                    version: VERSION,
                    status: this.destroyed
                        ? "destroyed"
                        : "ready",
                    started: this.started,
                    proposals: this.proposals.length,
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
                    this.proposals = [];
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

        const instance = new Proposal();

        instance.Proposal = Proposal;
        instance.ProposalError = GovernanceProposalError;
        instance.VERSION = VERSION;

        return instance;
    }
);
