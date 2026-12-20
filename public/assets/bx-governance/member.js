
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE MEMBER
Version: 4.2.0
====================================================

Responsibilities:
- Governance member management
- Member profiles
- Member proposals and votes
- Delegate assignment
- Member statistics

Compatibility:
- Preserves V3.0.0 public methods
- Preserves existing API endpoint paths
- Supports browser and CommonJS environments

Security notes:
- Server-side authorization is mandatory.
- Client-side validation is not an authorization boundary.
====================================================
*/

(function (root, factory) {
    const exported = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = exported;
    }

    if (root) {
        root.GovernanceMember = exported;
    }
})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULTS = Object.freeze({
            maxMembers: 100000,
            maxIdLength: 128,
            strictResponses: false
        });

        class GovernanceMemberError extends Error {
            constructor(message, code = "GOVERNANCE_MEMBER_ERROR", details = null) {
                super(message);
                this.name = "GovernanceMemberError";
                this.code = code;
                this.details = details;
            }
        }

        class Member {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError("Invalid member options");
                }

                this.members = [];

                this.api = options.api || null;

                this.config = {
                    ...DEFAULTS,
                    ...(options.config || {})
                };

                this.metrics = {
                    requests: 0,
                    failures: 0,
                    successfulLoads: 0,
                    lastLoadAt: null,
                    lastError: null
                };

                this.destroyed = false;
            }

            /*
            ==========================================
            INTERNAL VALIDATION
            ==========================================
            */

            _assertActive() {

                if (this.destroyed) {
                    throw new GovernanceMemberError(
                        "Member module has been destroyed",
                        "MODULE_DESTROYED"
                    );
                }
            }

            _validateId(id) {

                const validType =
                    typeof id === "string" ||
                    typeof id === "number";

                if (!validType) {
                    throw new GovernanceMemberError(
                        "Member ID must be a string or number",
                        "INVALID_MEMBER_ID"
                    );
                }

                const value = String(id).trim();

                if (
                    !value ||
                    value.length > this.config.maxIdLength
                ) {
                    throw new GovernanceMemberError(
                        "Member ID is empty or too long",
                        "INVALID_MEMBER_ID"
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
                    throw new GovernanceMemberError(
                        "Member data must be an object",
                        "INVALID_MEMBER_DATA"
                    );
                }

                return data;
            }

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
                        // Browser-only or unavailable module.
                    }
                }

                throw new GovernanceMemberError(
                    "GovernanceAPI is not available",
                    "API_UNAVAILABLE"
                );
            }

            async _request(method, path, body, options = {}) {

                this._assertActive();

                const api = this._resolveAPI();

                if (typeof api.request !== "function") {
                    throw new GovernanceMemberError(
                        "GovernanceAPI.request is not available",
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

            _normalizeList(response) {

                let list = response;

                if (response && !Array.isArray(response)) {

                    if (Array.isArray(response.members)) {
                        list = response.members;

                    } else if (
                        response.data &&
                        Array.isArray(response.data.members)
                    ) {
                        list = response.data.members;

                    } else if (Array.isArray(response.data)) {
                        list = response.data;

                    } else if (this.config.strictResponses) {
                        throw new GovernanceMemberError(
                            "Invalid members response",
                            "INVALID_API_RESPONSE"
                        );
                    } else {
                        list = [];
                    }
                }

                if (!Array.isArray(list)) {
                    list = [];
                }

                if (list.length > this.config.maxMembers) {
                    throw new GovernanceMemberError(
                        "Members response exceeds configured limit",
                        "MEMBER_LIMIT_EXCEEDED"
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
                    "/members",
                    undefined,
                    options
                );

                const members = this._normalizeList(response);

                this.members = members;

                this.metrics.successfulLoads++;
                this.metrics.lastLoadAt = new Date().toISOString();

                return this.members;
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                const memberId = this._validateId(id);

                return this._request(
                    "GET",
                    `/members/${encodeURIComponent(memberId)}`,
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

                const memberData = this._validateData(data);

                return this._request(
                    "POST",
                    "/members",
                    memberData,
                    options
                );
            }

            /*
            ==========================================
            UPDATE
            ==========================================
            */

            async update(id, data = {}, options = {}) {

                const memberId = this._validateId(id);
                const memberData = this._validateData(data);

                return this._request(
                    "PUT",
                    `/members/${encodeURIComponent(memberId)}`,
                    memberData,
                    options
                );
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {

                const memberId = this._validateId(id);

                return this._request(
                    "DELETE",
                    `/members/${encodeURIComponent(memberId)}`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            PROFILE
            ==========================================
            */

            async profile(id, options = {}) {

                const memberId = this._validateId(id);

                return this._request(
                    "GET",
                    `/members/${encodeURIComponent(memberId)}/profile`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            PROPOSALS
            ==========================================
            */

            async proposals(id, options = {}) {

                const memberId = this._validateId(id);

                return this._request(
                    "GET",
                    `/members/${encodeURIComponent(memberId)}/proposals`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            VOTES
            ==========================================
            */

            async votes(id, options = {}) {

                const memberId = this._validateId(id);

                return this._request(
                    "GET",
                    `/members/${encodeURIComponent(memberId)}/votes`,
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            DELEGATE
            ==========================================
            */

            async delegate(id, delegate, options = {}) {

                const memberId = this._validateId(id);

                if (
                    delegate === undefined ||
                    delegate === null
                ) {
                    throw new GovernanceMemberError(
                        "Delegate information is required",
                        "INVALID_DELEGATE"
                    );
                }

                // Preserve the original delegate payload contract.
                return this._request(
                    "POST",
                    `/members/${encodeURIComponent(memberId)}/delegate`,
                    delegate,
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
                    "/members/statistics",
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            LOCAL MEMBER ACCESS
            ==========================================
            */

            count() {

                return this.members.length;
            }

            list() {

                return this.members.slice();
            }

            find(id) {

                const memberId = String(id).trim();

                return this.members.find(member => {

                    if (!member || typeof member !== "object") {
                        return false;
                    }

                    return (
                        String(member.id ?? "") === memberId ||
                        String(member.memberId ?? "") === memberId
                    );
                }) || null;
            }

            /*
            ==========================================
            SNAPSHOT
            ==========================================
            */

            snapshot() {

                return {
                    version: VERSION,
                    members: this.list(),
                    count: this.count(),
                    metrics: {
                        ...this.metrics
                    }
                };
            }

            /*
            ==========================================
            METRICS
            ==========================================
            */

            getStats() {

                return {
                    ...this.metrics,
                    memberCount: this.count(),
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
                    module: "member",
                    version: VERSION,
                    status: this.destroyed ? "stopped" : "ready",
                    healthy: !this.destroyed,
                    members: this.count(),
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
                    throw new GovernanceMemberError(
                        "Invalid configuration",
                        "INVALID_CONFIG"
                    );
                }

                const next = {
                    ...this.config,
                    ...options
                };

                if (
                    !Number.isInteger(next.maxMembers) ||
                    next.maxMembers < 1 ||
                    !Number.isInteger(next.maxIdLength) ||
                    next.maxIdLength < 1 ||
                    typeof next.strictResponses !== "boolean"
                ) {
                    throw new GovernanceMemberError(
                        "Invalid member configuration values",
                        "INVALID_CONFIG"
                    );
                }

                this.config = next;

                return this;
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

                if (options.clearMembers === true) {
                    this.members = [];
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

        const instance = new Member();

        Object.defineProperties(instance, {
            Member: {
                value: Member,
                enumerable: true
            },
            GovernanceMember: {
                value: instance,
                enumerable: true
            },
            GovernanceMemberError: {
                value: GovernanceMemberError,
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
