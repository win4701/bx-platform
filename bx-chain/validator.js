
"use strict";

class ChainValidator {
  static validators = new Map();
  static loading = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();
  static statistics = {
    total: 0,
    active: 0,
    inactive: 0,
    totalStake: null
  };

  static API() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit() {
    const state = this.getState();

    for (const listener of this.listeners) {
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

  static toNumber(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  static normalize(validator) {
    if (!validator || typeof validator !== "object") {
      throw new TypeError("Invalid validator data");
    }

    const source = validator.validator ?? validator.data ?? validator;

    return {
      ...source,
      address:
        source.address ??
        source.validatorAddress ??
        source.publicKey ??
        source.id ??
        null,
      name: source.name ?? source.moniker ?? null,
      publicKey: source.publicKey ?? source.public_key ?? null,
      stake: source.stake ?? source.totalStake ?? source.bondedAmount ?? null,
      commission: this.toNumber(
        source.commission ?? source.commissionRate
      ),
      status: source.status ?? "unknown",
      active:
        typeof source.active === "boolean"
          ? source.active
          : typeof source.isActive === "boolean"
            ? source.isActive
            : null,
      blocksProduced: this.toNumber(
        source.blocksProduced ?? source.producedBlocks
      ),
      uptime: this.toNumber(source.uptime ?? source.uptimePercentage)
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of ["validators", "items", "data", "results"]) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
    }

    return [];
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return this.getAll();
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getValidators !== "function") {
        throw new Error("ChainAPI must implement getValidators()");
      }

      const response = await api.getValidators(options);
      const list = this.extractList(response);
      const next = new Map();

      for (const item of list) {
        const validator = this.normalize(item);

        if (validator.address !== null) {
          next.set(String(validator.address), validator);
        }
      }

      this.validators = next;
      this.updateStatistics(response);
      this.lastUpdated = new Date().toISOString();

      return this.getAll();
    } catch (error) {
      this.error = error;
      throw error;
    } finally {
      this.loading = false;
      this.emit();
    }
  }

  static async refresh(options = {}) {
    return this.load({ ...options, force: true });
  }

  static updateStatistics(response = {}) {
    const source =
      response && typeof response === "object" && !Array.isArray(response)
        ? response.statistics ?? response.stats ?? response
        : {};

    const all = this.getAll();

    const active = all.filter((validator) => {
      if (validator.active !== null) return validator.active;

      return ["active", "bonded", "enabled"].includes(
        String(validator.status).toLowerCase()
      );
    }).length;

    const reportedTotal = this.toNumber(
      source.total ?? source.totalValidators ?? source.count
    );

    const reportedActive = this.toNumber(
      source.active ?? source.activeValidators
    );

    this.statistics = {
      total: reportedTotal ?? all.length,
      active: reportedActive ?? active,
      inactive:
        this.toNumber(source.inactive ?? source.inactiveValidators) ??
        Math.max(0, all.length - active),
      totalStake: source.totalStake ?? source.stakedAmount ?? null
    };
  }

  static async get(address) {
    if (address === undefined || address === null || String(address).trim() === "") {
      throw new TypeError("Validator address is required");
    }

    const key = String(address).trim();

    if (this.validators.has(key)) {
      return this.validators.get(key);
    }

    const api = this.API();

    if (typeof api.getValidator === "function") {
      const response = await api.getValidator(key);
      const validator = this.normalize(response);

      if (validator.address !== null) {
        this.validators.set(String(validator.address), validator);
      }

      return validator;
    }

    throw new Error("ChainAPI must implement getValidator()");
  }

  static getAll() {
    return Array.from(this.validators.values());
  }

  static getActive() {
    return this.getAll().filter((validator) => {
      if (validator.active !== null) return validator.active;

      return ["active", "bonded", "enabled"].includes(
        String(validator.status).toLowerCase()
      );
    });
  }

  static getInactive() {
    return this.getAll().filter((validator) => {
      if (validator.active !== null) return !validator.active;

      return ["inactive", "unbonded", "disabled", "jailed"].includes(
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
      (validator) => String(validator.status).toLowerCase() === target
    );
  }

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

  static clearCache() {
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

if (typeof window !== "undefined") {
  window.ChainValidator = ChainValidator;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainValidator;
}
