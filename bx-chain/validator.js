
"use strict";

/*
====================================================
BXS CHAIN
VALIDATOR MANAGER
Version: 4.2.0
====================================================
- Precision-safe stake values
- Concurrent loading protection
- Safe cache updates
- Backward-compatible ChainAPI interface
- Browser and CommonJS support
====================================================
*/

class ChainValidator {
    static validators = new Map();
    static loading = false;
    static error = null;
    static lastUpdated = null;
    static listeners = new Set();

    static _loadPromise = null;
    static _loadGeneration = 0;
    static _requestGeneration = 0;

    static statistics = {
        total: 0,
        active: 0,
        inactive: 0,
        totalStake: null
    };

    // ==============================================
    // API
    // ==============================================

    static API() {
        if (typeof window !== "undefined" && window.ChainAPI) {
            return window.ChainAPI;
        }

        if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
            return globalThis.ChainAPI;
        }

        throw new Error("ChainAPI is not initialized");
    }

    // ==============================================
    // EVENTS
    // ==============================================

    static subscribe(listener) {
        if (typeof listener !== "function") {
            throw new TypeError("Listener must be a function");
        }

        this.listeners.add(listener);

        return () => this.listeners.delete(listener);
    }

    static emit() {
        const state = this.getState();

        for (const listener of [...this.listeners]) {
            try {
                listener(state);
            } catch (error) {
                console.error("[ChainValidator] Listener error:", error);
            }
        }
    }

    static getState() {
        return {
            validators: this.getAll(),
            loading: this.loading,
            error: this.error,
            lastUpdated: this.lastUpdated,
            statistics: { ...this.statistics }
        };
    }

    // ==============================================
    // NORMALIZATION
    // ==============================================

    static toNumber(value) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return null;
        }

        const number = Number(value);

        return Number.isFinite(number) ? number : null;
    }

    /*
     * Financial values must not pass through Number().
     * Preserve stake as a string to avoid precision loss.
     */
    static toAmountString(value) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return null;
        }

        if (
            typeof value !== "string" &&
            typeof value !== "number" &&
            typeof value !== "bigint"
        ) {
            return null;
        }

        const result = String(value).trim();

        if (!/^-?\d+(?:\.\d+)?$/.test(result)) {
            return null;
        }

        return result;
    }

    static normalize(validator) {
        if (
            !validator ||
            typeof validator !== "object" ||
            Array.isArray(validator)
        ) {
            throw new TypeError("Invalid validator data");
        }

        const source =
            validator.validator ??
            validator.data ??
            validator;

        if (
            !source ||
            typeof source !== "object" ||
            Array.isArray(source)
        ) {
            throw new TypeError("Invalid validator source");
        }

        const address =
            source.address ??
            source.validatorAddress ??
            source.publicKey ??
            source.id ??
            null;

        return {
            ...source,

            address:
                address === null
                    ? null
                    : String(address).trim(),

            name:
                source.name ??
                source.moniker ??
                null,

            publicKey:
                source.publicKey ??
                source.public_key ??
                null,

            stake: this.toAmountString(
                source.stake ??
                source.totalStake ??
                source.bondedAmount
            ),

            commission: this.toNumber(
                source.commission ??
                source.commissionRate
            ),

            status: source.status ?? "unknown",

            active:
                typeof source.active === "boolean"
                    ? source.active
                    : typeof source.isActive === "boolean"
                        ? source.isActive
                        : null,

            blocksProduced: this.toNumber(
                source.blocksProduced ??
                source.producedBlocks
            ),

            uptime: this.toNumber(
                source.uptime ??
                source.uptimePercentage
            )
        };
    }

    // ==============================================
    // RESPONSE EXTRACTION
    // ==============================================

    static extractList(response) {
        if (Array.isArray(response)) {
            return response;
        }

        if (!response || typeof response !== "object") {
            return [];
        }

        for (const key of [
            "validators",
            "items",
            "data",
            "results"
        ]) {
            if (Array.isArray(response[key])) {
                return response[key];
            }
        }

        return [];
    }

    // ==============================================
    // LOAD
    // ==============================================

    static async load(options = {}) {
        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("Invalid load options");
        }

        if (this._loadPromise && !options.force) {
            return this._loadPromise;
        }

        const generation = ++this._loadGeneration;

        this.loading = true;
        this.error = null;
        this.emit();

        const operation = this._loadInternal(options, generation);

        this._loadPromise = operation;

        try {
            return await operation;
        } finally {
            if (this._loadPromise === operation) {
                this._loadPromise = null;
                this.loading = false;
                this.emit();
            }
        }
    }

    static async _loadInternal(options, generation) {
        try {
            const api = this.API();

            if (typeof api.getValidators !== "function") {
                throw new Error(
                    "ChainAPI must implement getValidators()"
                );
            }

            const response = await api.getValidators(options);
            const list = this.extractList(response);

            const next = new Map();

            for (const item of list) {
                const validator = this.normalize(item);

                if (validator.address !== null && validator.address !== "") {
                    next.set(validator.address, validator);
                }
            }

            // Ignore stale responses.
            if (generation !== this._loadGeneration) {
                return this.getAll();
            }

            this.validators = next;

            this.updateStatistics(response);
            this.lastUpdated = new Date().toISOString();

            return this.getAll();
        } catch (error) {
            if (generation === this._loadGeneration) {
                this.error = error;
            }

            throw error;
        }
    }

    static async refresh(options = {}) {
        return this.load({
            ...options,
            force: true
        });
    }

    // ==============================================
    // STATISTICS
    // ==============================================

    static updateStatistics(response = {}) {
        const source =
            response &&
            typeof response === "object" &&
            !Array.isArray(response)
                ? response.statistics ??
                  response.stats ??
                  response
                : {};

        const all = this.getAll();

        const active = all.filter(validator => {
            if (validator.active !== null) {
                return validator.active;
            }

            return [
                "active",
                "bonded",
                "enabled"
            ].includes(
                String(validator.status).toLowerCase()
            );
        }).length;

        const reportedTotal = this.toNumber(
            source.total ??
            source.totalValidators ??
            source.count
        );

        const reportedActive = this.toNumber(
            source.active ??
            source.activeValidators
        );

        const reportedInactive = this.toNumber(
            source.inactive ??
            source.inactiveValidators
        );

        this.statistics = {
            total: reportedTotal ?? all.length,

            active: reportedActive ?? active,

            inactive:
                reportedInactive ??
                Math.max(0, all.length - active),

            // Preserve exact integer/decimal representation.
            totalStake: this.toAmountString(
                source.totalStake ??
                source.stakedAmount
            )
        };
    }

    // ==============================================
    // GET VALIDATOR
    // ==============================================

    static async get(address) {
        if (
            address === undefined ||
            address === null ||
            String(address).trim() === ""
        ) {
            throw new TypeError("Validator address is required");
        }

        const key = String(address).trim();

        if (this.validators.has(key)) {
            return this.validators.get(key);
        }

        const api = this.API();

        if (typeof api.getValidator !== "function") {
            throw new Error(
                "ChainAPI must implement getValidator()"
            );
        }

        const generation = ++this._requestGeneration;

        const response = await api.getValidator(key);
        const validator = this.normalize(response);

        if (validator.address === null || validator.address === "") {
            throw new Error(
                "API returned validator without an address"
            );
        }

        // Do not overwrite a validator inserted by a newer load.
        if (
            generation === this._requestGeneration &&
            !this.validators.has(validator.address)
        ) {
            this.validators.set(
                validator.address,
                validator
            );
        }

        return this.validators.get(validator.address) || validator;
    }

    // ==============================================
    // QUERIES
    // ==============================================

    static getAll() {
        return Array.from(this.validators.values());
    }

    static getActive() {
        return this.getAll().filter(validator => {
            if (validator.active !== null) {
                return validator.active;
            }

            return [
                "active",
                "bonded",
                "enabled"
            ].includes(
                String(validator.status).toLowerCase()
            );
        });
    }

    static getInactive() {
        return this.getAll().filter(validator => {
            if (validator.active !== null) {
                return !validator.active;
            }

            return [
                "inactive",
                "unbonded",
                "disabled",
                "jailed"
            ].includes(
                String(validator.status).toLowerCase()
            );
        });
    }

    static getByStatus(status) {
        if (typeof status !== "string" || !status.trim()) {
            throw new TypeError("Validator status is required");
        }

        const target = status.trim().toLowerCase();

        return this.getAll().filter(
            validator =>
                String(validator.status).toLowerCase() === target
        );
    }

    // ==============================================
    // ACCESSORS
    // ==============================================

    static getStatistics() {
        return { ...this.statistics };
    }

    static getCount() {
        return this.validators.size;
    }

    static getLastUpdated() {
        return this.lastUpdated;
    }

    static getError() {
        return this.error;
    }

    static isLoading() {
        return this.loading;
    }

    // ==============================================
    // CACHE
    // ==============================================

    static clearCache() {
        // Invalidate any pending load response.
        this._loadGeneration++;
        this._requestGeneration++;

        this.validators.clear();

        this.error = null;
        this.lastUpdated = null;

        this.statistics = {
            total: 0,
            active: 0,
            inactive: 0,
            totalStake: null
        };

        this.emit();
    }
}

// ==============================================
// EXPORTS
// ==============================================

if (typeof window !== "undefined") {
    window.ChainValidator = ChainValidator;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = ChainValidator;
}
