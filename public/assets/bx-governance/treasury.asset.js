
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE TREASURY ASSET
Version: 4.2.0
====================================================

Features:
- Treasury asset management
- Asset deposits and withdrawals
- Asset transfers
- Balance retrieval
- Treasury asset statistics
- API dependency injection
- Browser and CommonJS support

Financial safety:
- No floating-point calculations.
- No assumed token decimals or currency units.
- Transaction authorization and validation
  must be enforced by the server and blockchain.
====================================================
*/

(function (root, factory) {

    const exported = factory(root);

    if (typeof module !== "undefined" && module.exports) {
        module.exports = exported;
    }

    if (root) {
        root.GovernanceTreasuryAsset = exported;
    }

})(
    typeof globalThis !== "undefined" ? globalThis : this,
    function (root) {

        const VERSION = "4.2.0";

        const DEFAULT_CONFIG = Object.freeze({
            maxIdLength: 128,
            maxAssets: 10000,
            strictResponses: false
        });

        class GovernanceTreasuryAssetError extends Error {

            constructor(
                message,
                code = "GOVERNANCE_TREASURY_ASSET_ERROR",
                details = null
            ) {
                super(message);

                this.name = "GovernanceTreasuryAssetError";
                this.code = code;
                this.details = details;
            }
        }

        class TreasuryAsset {

            constructor(options = {}) {

                if (
                    !options ||
                    typeof options !== "object" ||
                    Array.isArray(options)
                ) {
                    throw new TypeError("Invalid treasury asset options");
                }

                this.assets = [];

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
            CONFIGURATION VALIDATION
            ==========================================
            */

            _validateConfig(config) {

                if (
                    !Number.isInteger(config.maxIdLength) ||
                    config.maxIdLength < 1 ||
                    !Number.isInteger(config.maxAssets) ||
                    config.maxAssets < 1 ||
                    typeof config.strictResponses !== "boolean"
                ) {
                    throw new GovernanceTreasuryAssetError(
                        "Invalid treasury asset configuration",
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
                    throw new GovernanceTreasuryAssetError(
                        "Treasury asset module has been destroyed",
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
                    throw new GovernanceTreasuryAssetError(
                        "Asset ID must be a string or number",
                        "INVALID_ASSET_ID"
                    );
                }

                const value = String(id).trim();

                if (
                    !value ||
                    value.length > this.config.maxIdLength
                ) {
                    throw new GovernanceTreasuryAssetError(
                        "Asset ID is empty or too long",
                        "INVALID_ASSET_ID"
                    );
                }

                return value;
            }

            /*
            ==========================================
            PAYLOAD VALIDATION
            ==========================================
            */

            _validateData(data, label = "Asset data") {

                if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data)
                ) {
                    throw new GovernanceTreasuryAssetError(
                        `${label} must be an object`,
                        "INVALID_ASSET_DATA"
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

                        const imported = require("../api");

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
                        // Browser environment or unavailable module.
                    }
                }

                throw new GovernanceTreasuryAssetError(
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
                    throw new GovernanceTreasuryAssetError(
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

            _normalizeAssets(response) {

                let assets = response;

                if (response && !Array.isArray(response)) {

                    if (Array.isArray(response.assets)) {
                        assets = response.assets;

                    } else if (
                        response.data &&
                        Array.isArray(response.data.assets)
                    ) {
                        assets = response.data.assets;

                    } else if (Array.isArray(response.data)) {
                        assets = response.data;

                    } else if (this.config.strictResponses) {

                        throw new GovernanceTreasuryAssetError(
                            "Invalid treasury assets response",
                            "INVALID_API_RESPONSE"
                        );

                    } else {
                        assets = [];
                    }
                }

                if (!Array.isArray(assets)) {
                    assets = [];
                }

                if (assets.length > this.config.maxAssets) {
                    throw new GovernanceTreasuryAssetError(
                        "Asset count exceeds configured limit",
                        "ASSET_LIMIT_EXCEEDED"
                    );
                }

                return assets;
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
                    "/treasury/assets",
                    undefined,
                    options
                );

                const assets = this._normalizeAssets(response);

                this.assets = assets;

                this.metrics.successfulLoads++;

                this.metrics.lastLoadAt =
                    new Date().toISOString();

                return this.assets;
            }

            /*
            ==========================================
            GET
            ==========================================
            */

            async get(id, options = {}) {

                const assetId = this._validateId(id);

                return this._request(
                    "GET",
                    `/treasury/assets/${encodeURIComponent(assetId)}`,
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

                const assetData = this._validateData(data);

                return this._request(
                    "POST",
                    "/treasury/assets",
                    assetData,
                    options
                );
            }

            /*
            ==========================================
            UPDATE
            ==========================================
            */

            async update(id, data = {}, options = {}) {

                const assetId = this._validateId(id);

                const assetData = this._validateData(
                    data,
                    "Asset update data"
                );

                return this._request(
                    "PUT",
                    `/treasury/assets/${encodeURIComponent(assetId)}`,
                    assetData,
                    options
                );
            }

            /*
            ==========================================
            DELETE
            ==========================================
            */

            async delete(id, options = {}) {

                const assetId = this._validateId(id);

                const result = await this._request(
                    "DELETE",
                    `/treasury/assets/${encodeURIComponent(assetId)}`,
                    undefined,
                    options
                );

                this.assets = this.assets.filter(asset => {

                    if (!asset || typeof asset !== "object") {
                        return true;
                    }

                    return (
                        String(asset.id ?? "") !== assetId &&
                        String(asset.assetId ?? "") !== assetId
                    );
                });

                return result;
            }

            /*
            ==========================================
            DEPOSIT
            ==========================================
            */

            async deposit(id, data = {}, options = {}) {

                const assetId = this._validateId(id);

                const depositData = this._validateData(
                    data,
                    "Deposit data"
                );

                return this._request(
                    "POST",
                    `/treasury/assets/${encodeURIComponent(assetId)}/deposit`,
                    depositData,
                    options
                );
            }

            /*
            ==========================================
            WITHDRAW
            ==========================================
            */

            async withdraw(id, data = {}, options = {}) {

                const assetId = this._validateId(id);

                const withdrawalData = this._validateData(
                    data,
                    "Withdrawal data"
                );

                return this._request(
                    "POST",
                    `/treasury/assets/${encodeURIComponent(assetId)}/withdraw`,
                    withdrawalData,
                    options
                );
            }

            /*
            ==========================================
            TRANSFER
            ==========================================
            */

            async transfer(id, data = {}, options = {}) {

                const assetId = this._validateId(id);

                const transferData = this._validateData(
                    data,
                    "Transfer data"
                );

                return this._request(
                    "POST",
                    `/treasury/assets/${encodeURIComponent(assetId)}/transfer`,
                    transferData,
                    options
                );
            }

            /*
            ==========================================
            BALANCE
            ==========================================
            */

            async balance(id, options = {}) {

                const assetId = this._validateId(id);

                return this._request(
                    "GET",
                    `/treasury/assets/${encodeURIComponent(assetId)}/balance`,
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
                    "/treasury/assets/statistics",
                    undefined,
                    options
                );
            }

            /*
            ==========================================
            LOCAL ACCESS
            ==========================================
            */

            count() {

                return this.assets.length;
            }

            list() {

                this._assertActive();

                return this.assets.slice();
            }

            find(id) {

                this._assertActive();

                const assetId = String(id).trim();

                return this.assets.find(asset => {

                    if (!asset || typeof asset !== "object") {
                        return false;
                    }

                    return (
                        String(asset.id ?? "") === assetId ||
                        String(asset.assetId ?? "") === assetId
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
                    throw new GovernanceTreasuryAssetError(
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
                    assets: this.list(),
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
                    assetCount: this.count(),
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
                    module: "treasury.asset",
                    version: VERSION,
                    status: this.destroyed ? "stopped" : "ready",
                    healthy: !this.destroyed,
                    assets: this.count(),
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

                if (options.clearAssets === true) {
                    this.assets = [];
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

        const instance = new TreasuryAsset();

        Object.defineProperties(instance, {

            TreasuryAsset: {
                value: TreasuryAsset,
                enumerable: true
            },

            GovernanceTreasuryAsset: {
                value: instance,
                enumerable: true
            },

            GovernanceTreasuryAssetError: {
                value: GovernanceTreasuryAssetError,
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
