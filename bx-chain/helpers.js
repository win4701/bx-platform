
"use strict";

const ChainHelpers = Object.freeze({
  isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  },

  isPlainObject(value) {
    if (!this.isObject(value)) return false;

    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  },

  isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
  },

  toNumber(value, fallback = null) {
    if (value === null || value === undefined || value === "") {
      return fallback;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  },

  toSafeInteger(value, fallback = null) {
    const number = this.toNumber(value, fallback);
    return Number.isSafeInteger(number) ? number : fallback;
  },

  clamp(value, minimum, maximum) {
    if (
      !Number.isFinite(value) ||
      !Number.isFinite(minimum) ||
      !Number.isFinite(maximum) ||
      minimum > maximum
    ) {
      throw new TypeError("Invalid clamp arguments");
    }

    return Math.min(maximum, Math.max(minimum, value));
  },

  sleep(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) {
      return Promise.reject(new TypeError("Invalid delay"));
    }

    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  },

  unique(items, key = null) {
    if (!Array.isArray(items)) return [];

    const seen = new Set();
    const result = [];

    for (const item of items) {
      const value =
        typeof key === "function"
          ? key(item)
          : key && this.isObject(item)
            ? item[key]
            : item;

      if (seen.has(value)) continue;

      seen.add(value);
      result.push(item);
    }

    return result;
  },

  pick(object, keys = []) {
    if (!this.isObject(object) || !Array.isArray(keys)) return {};

    const result = {};

    for (const key of keys) {
      if (
        typeof key === "string" &&
        Object.prototype.hasOwnProperty.call(object, key)
      ) {
        result[key] = object[key];
      }
    }

    return result;
  },

  omit(object, keys = []) {
    if (!this.isObject(object) || !Array.isArray(keys)) return {};

    const excluded = new Set(keys);

    return Object.fromEntries(
      Object.entries(object).filter(([key]) => !excluded.has(key))
    );
  },

  deepClone(value) {
    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
  },

  safeJsonParse(value, fallback = null) {
    if (typeof value !== "string") return fallback;

    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  },

  safeJsonStringify(value, fallback = null) {
    try {
      const result = JSON.stringify(value);
      return result === undefined ? fallback : result;
    } catch {
      return fallback;
    }
  },

  formatNumber(value, maximumFractionDigits = 2) {
    const number = this.toNumber(value);

    if (number === null) return "—";

    return new Intl.NumberFormat(undefined, {
      maximumFractionDigits
    }).format(number);
  },

  formatBytes(bytes, decimals = 2) {
    if (!Number.isFinite(bytes) || bytes < 0) return "—";
    if (bytes === 0) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB", "PB"];
    const index = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    );

    const value = bytes / 1024 ** index;

    return `${value.toFixed(Math.max(0, decimals))} ${units[index]}`;
  },

  formatDuration(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) {
      return "—";
    }

    const totalSeconds = Math.floor(milliseconds / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const parts = [];

    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);

    if (seconds || parts.length === 0) {
      parts.push(`${seconds}s`);
    }

    return parts.join(" ");
  },

  formatTimestamp(timestamp) {
    if (timestamp === null || timestamp === undefined || timestamp === "") {
      return "—";
    }

    let date;

    if (typeof timestamp === "number") {
      date = new Date(
        Math.abs(timestamp) < 1e12 ? timestamp * 1000 : timestamp
      );
    } else {
      date = new Date(timestamp);
    }

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString();
  },

  toISOString(timestamp = Date.now()) {
    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
      throw new TypeError("Invalid timestamp");
    }

    return date.toISOString();
  },

  truncate(value, maxLength = 18) {
    if (typeof value !== "string") return "";

    if (!Number.isSafeInteger(maxLength) || maxLength < 4) {
      return value;
    }

    if (value.length <= maxLength) return value;

    const left = Math.ceil((maxLength - 3) / 2);
    const right = Math.floor((maxLength - 3) / 2);

    return `${value.slice(0, left)}...${value.slice(-right)}`;
  },

  normalizeStatus(value, fallback = "unknown") {
    if (typeof value !== "string" || !value.trim()) {
      return fallback;
    }

    return value.trim().toLowerCase().replace(/\s+/g, "_");
  },

  normalizeAddress(value) {
    if (typeof value !== "string") return null;

    const address = value.trim();

    if (!address || /[\s\u0000-\u001f\u007f]/.test(address)) {
      return null;
    }

    return address;
  },

  normalizeList(value) {
    if (Array.isArray(value)) return value;

    if (!this.isObject(value)) return [];

    for (const key of ["items", "data", "results"]) {
      if (Array.isArray(value[key])) return value[key];
    }

    return [];
  },

  getErrorMessage(error, fallback = "An unexpected error occurred") {
    if (typeof error === "string" && error.trim()) {
      return error;
    }

    if (error instanceof Error && error.message) {
      return error.message;
    }

    if (this.isObject(error)) {
      const message = error.message ?? error.error ?? error.details;

      if (typeof message === "string" && message.trim()) {
        return message;
      }
    }

    return fallback;
  },

  createError(message, code = "CHAIN_ERROR", details = null) {
    const error = new Error(message);
    error.name = "ChainError";
    error.code = code;
    error.details = details;
    return error;
  },

  async withTimeout(operation, milliseconds = 15000, message = "Operation timed out") {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
      throw new TypeError("Timeout must be a positive number");
    }

    let timeoutId;

    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(this.createError(message, "CHAIN_REQUEST_TIMEOUT"));
      }, milliseconds);
    });

    try {
      const task =
        typeof operation === "function" ? operation() : operation;

      return await Promise.race([Promise.resolve(task), timeout]);
    } finally {
      clearTimeout(timeoutId);
    }
  },

  buildQuery(parameters = {}) {
    const query = new URLSearchParams();

    if (!this.isObject(parameters)) return "";

    for (const [key, value] of Object.entries(parameters)) {
      if (
        value === undefined ||
        value === null ||
        typeof value === "function"
      ) {
        continue;
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== undefined && item !== null) {
            query.append(key, String(item));
          }
        }
      } else if (this.isObject(value)) {
        query.set(key, JSON.stringify(value));
      } else {
        query.set(key, String(value));
      }
    }

    return query.toString();
  },

  buildUrl(baseUrl, path = "", parameters = {}) {
    if (typeof baseUrl !== "string" || !baseUrl.trim()) {
      throw new TypeError("Base URL is required");
    }

    if (typeof path !== "string") {
      throw new TypeError("Path must be a string");
    }

    const base = baseUrl.replace(/\/+$/, "");
    const suffix = path
      ? `${path.startsWith("/") ? "" : "/"}${path}`
      : "";

    const query = this.buildQuery(parameters);

    return `${base}${suffix}${query ? `?${query}` : ""}`;
  },

  getApi() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    return null;
  },

  async request(method, path, body, options = {}) {
    const api = this.getApi();

    if (!api || typeof api.request !== "function") {
      throw this.createError(
        "ChainAPI is unavailable",
        "CHAIN_API_UNAVAILABLE"
      );
    }

    return api.request(method, path, body, options);
  },

  async get(path, options = {}) {
    return this.request("GET", path, undefined, options);
  },

  async post(path, body, options = {}) {
    return this.request("POST", path, body, options);
  },

  async put(path, body, options = {}) {
    return this.request("PUT", path, body, options);
  },

  async patch(path, body, options = {}) {
    return this.request("PATCH", path, body, options);
  },

  async delete(path, options = {}) {
    return this.request("DELETE", path, undefined, options);
  }
});

if (typeof window !== "undefined") {
  window.ChainHelpers = ChainHelpers;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainHelpers;
}
