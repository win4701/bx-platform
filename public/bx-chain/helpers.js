
"use strict";

/**
 * BX-CHAIN Helpers
 * Version: 4.2.0
 *
 * Shared utility functions for BX-CHAIN.
 *
 * Compatibility:
 * - Node.js / CommonJS
 * - Modern browsers
 *
 * Important:
 * - Monetary and blockchain integer values must not
 *   be converted to floating-point numbers.
 * - This module does not perform protocol verification.
 */

const ChainHelpers = Object.freeze({

  // --------------------------------------------------
  // Object Utilities
  // --------------------------------------------------

  isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  },

  isPlainObject(value) {
    if (!this.isObject(value)) {
      return false;
    }

    try {
      const prototype = Object.getPrototypeOf(value);

      return (
        prototype === Object.prototype ||
        prototype === null
      );
    } catch {
      return false;
    }
  },

  isNonEmptyString(value) {
    return (
      typeof value === "string" &&
      value.trim().length > 0
    );
  },

  isSafeKey(key) {
    return (
      typeof key === "string" &&
      key !== "__proto__" &&
      key !== "prototype" &&
      key !== "constructor"
    );
  },

  // --------------------------------------------------
  // Numeric Utilities
  // --------------------------------------------------

  toNumber(value, fallback = null) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return fallback;
    }

    if (
      typeof value === "bigint" ||
      typeof value === "symbol"
    ) {
      return fallback;
    }

    if (
      typeof value === "string" &&
      !value.trim()
    ) {
      return fallback;
    }

    try {
      const number = Number(value);

      return Number.isFinite(number)
        ? number
        : fallback;
    } catch {
      return fallback;
    }
  },

  toSafeInteger(value, fallback = null) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return fallback;
    }

    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return fallback;
    }

    if (
      typeof value === "string" &&
      !/^-?\d+$/.test(value.trim())
    ) {
      return fallback;
    }

    if (
      typeof value === "bigint" &&
      (
        value > BigInt(Number.MAX_SAFE_INTEGER) ||
        value < BigInt(Number.MIN_SAFE_INTEGER)
      )
    ) {
      return fallback;
    }

    const number = this.toNumber(value, fallback);

    return Number.isSafeInteger(number)
      ? number
      : fallback;
  },

  toIntegerString(value, options = {}) {
    const allowNegative =
      options.allowNegative === true;

    if (typeof value === "bigint") {
      if (!allowNegative && value < 0n) {
        return null;
      }

      return value.toString();
    }

    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {
      return null;
    }

    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return null;
    }

    const normalized = String(value).trim();

    const pattern = allowNegative
      ? /^-?\d+$/
      : /^\d+$/;

    if (!pattern.test(normalized)) {
      return null;
    }

    const negative = normalized.startsWith("-");
    const digits = negative
      ? normalized.slice(1)
      : normalized;

    const cleanDigits =
      digits.replace(/^0+(?=\d)/, "");

    if (cleanDigits.length > 1000) {
      return null;
    }

    if (cleanDigits === "0") {
      return "0";
    }

    return negative
      ? `-${cleanDigits}`
      : cleanDigits;
  },

  clamp(value, minimum, maximum) {
    if (
      !Number.isFinite(value) ||
      !Number.isFinite(minimum) ||
      !Number.isFinite(maximum) ||
      minimum > maximum
    ) {
      throw new TypeError(
        "Invalid clamp arguments"
      );
    }

    return Math.min(
      maximum,
      Math.max(minimum, value)
    );
  },

  // --------------------------------------------------
  // Async Utilities
  // --------------------------------------------------

  sleep(milliseconds, options = {}) {
    if (
      !Number.isFinite(milliseconds) ||
      milliseconds < 0
    ) {
      return Promise.reject(
        new TypeError("Invalid delay")
      );
    }

    const signal = options?.signal;

    if (signal?.aborted) {
      return Promise.reject(
        this.createError(
          "Operation aborted",
          "CHAIN_OPERATION_ABORTED"
        )
      );
    }

    return new Promise((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);

        if (signal) {
          signal.removeEventListener(
            "abort",
            onAbort
          );
        }
      };

      const finish = (callback, value) => {
        if (settled) return;

        settled = true;
        cleanup();
        callback(value);
      };

      const onAbort = () => {
        finish(
          reject,
          this.createError(
            "Operation aborted",
            "CHAIN_OPERATION_ABORTED"
          )
        );
      };

      const timer = setTimeout(() => {
        finish(resolve);
      }, milliseconds);

      if (signal) {
        signal.addEventListener(
          "abort",
          onAbort,
          { once: true }
        );
      }
    });
  },

  async withTimeout(
    operation,
    milliseconds = 15000,
    message = "Operation timed out",
    options = {}
  ) {
    if (
      !Number.isFinite(milliseconds) ||
      milliseconds <= 0
    ) {
      throw new TypeError(
        "Timeout must be a positive number"
      );
    }

    const signal = options?.signal;

    if (signal?.aborted) {
      throw this.createError(
        "Operation aborted",
        "CHAIN_OPERATION_ABORTED"
      );
    }

    let timeoutId;
    let abortHandler;

    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          this.createError(
            message,
            "CHAIN_REQUEST_TIMEOUT"
          )
        );
      }, milliseconds);
    });

    const aborted = signal
      ? new Promise((_, reject) => {
          abortHandler = () => {
            reject(
              this.createError(
                "Operation aborted",
                "CHAIN_OPERATION_ABORTED"
              )
            );
          };

          signal.addEventListener(
            "abort",
            abortHandler,
            { once: true }
          );
        })
      : null;

    try {
      const task =
        typeof operation === "function"
          ? operation()
          : operation;

      const promises = [Promise.resolve(task), timeout];

      if (aborted) {
        promises.push(aborted);
      }

      return await Promise.race(promises);
    } finally {
      clearTimeout(timeoutId);

      if (signal && abortHandler) {
        signal.removeEventListener(
          "abort",
          abortHandler
        );
      }
    }
  },

  // --------------------------------------------------
  // Collection Utilities
  // --------------------------------------------------

  unique(items, key = null) {
    if (!Array.isArray(items)) {
      return [];
    }

    const seen = new Set();
    const result = [];

    for (const item of items) {
      let value;

      if (typeof key === "function") {
        value = key(item);
      } else if (
        typeof key === "string" &&
        this.isObject(item)
      ) {
        value = item[key];
      } else {
        value = item;
      }

      if (seen.has(value)) {
        continue;
      }

      seen.add(value);
      result.push(item);
    }

    return result;
  },

  pick(object, keys = []) {
    if (
      !this.isObject(object) ||
      !Array.isArray(keys)
    ) {
      return {};
    }

    const result = Object.create(null);

    for (const key of keys) {
      if (
        !this.isSafeKey(key) ||
        !Object.prototype.hasOwnProperty.call(
          object,
          key
        )
      ) {
        continue;
      }

      result[key] = object[key];
    }

    return result;
  },

  omit(object, keys = []) {
    if (
      !this.isObject(object) ||
      !Array.isArray(keys)
    ) {
      return {};
    }

    const excluded = new Set(
      keys.filter(
        (key) => typeof key === "string"
      )
    );

    const result = Object.create(null);

    for (const [key, value] of Object.entries(object)) {
      if (
        !this.isSafeKey(key) ||
        excluded.has(key)
      ) {
        continue;
      }

      result[key] = value;
    }

    return result;
  },

  // --------------------------------------------------
  // Deep Clone
  // --------------------------------------------------

  deepClone(value, seen = new WeakMap()) {
    if (
      value === null ||
      typeof value !== "object"
    ) {
      return value;
    }

    if (seen.has(value)) {
      return seen.get(value);
    }

    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch {
        // Use the fallback for unsupported values.
      }
    }

    if (value instanceof Date) {
      return new Date(value.getTime());
    }

    if (value instanceof RegExp) {
      return new RegExp(
        value.source,
        value.flags
      );
    }

    if (value instanceof Map) {
      const result = new Map();
      seen.set(value, result);

      for (const [key, item] of value) {
        result.set(
          this.deepClone(key, seen),
          this.deepClone(item, seen)
        );
      }

      return result;
    }

    if (value instanceof Set) {
      const result = new Set();
      seen.set(value, result);

      for (const item of value) {
        result.add(
          this.deepClone(item, seen)
        );
      }

      return result;
    }

    if (ArrayBuffer.isView(value)) {
      if (value instanceof DataView) {
        return new DataView(
          value.buffer.slice(
            value.byteOffset,
            value.byteOffset + value.byteLength
          )
        );
      }

      return new value.constructor(value);
    }

    if (value instanceof ArrayBuffer) {
      return value.slice(0);
    }

    if (Array.isArray(value)) {
      const result = [];
      seen.set(value, result);

      for (const item of value) {
        result.push(
          this.deepClone(item, seen)
        );
      }

      return result;
    }

    if (!this.isPlainObject(value)) {
      throw new TypeError(
        "Unsupported object type for deepClone"
      );
    }

    const result = Object.create(
      Object.getPrototypeOf(value)
    );

    seen.set(value, result);

    for (const key of Reflect.ownKeys(value)) {
      const descriptor =
        Object.getOwnPropertyDescriptor(value, key);

      if (!descriptor) continue;

      if ("value" in descriptor) {
        descriptor.value = this.deepClone(
          descriptor.value,
          seen
        );
      }

      Object.defineProperty(
        result,
        key,
        descriptor
      );
    }

    return result;
  },

  // --------------------------------------------------
  // JSON Utilities
  // --------------------------------------------------

  safeJsonParse(value, fallback = null) {
    if (typeof value !== "string") {
      return fallback;
    }

    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  },

  safeJsonStringify(value, fallback = null) {
    try {
      const result = JSON.stringify(value);

      return result === undefined
        ? fallback
        : result;
    } catch {
      return fallback;
    }
  },

  // --------------------------------------------------
  // Formatting
  // --------------------------------------------------

  formatNumber(
    value,
    maximumFractionDigits = 2
  ) {
    if (
      !Number.isSafeInteger(maximumFractionDigits) ||
      maximumFractionDigits < 0 ||
      maximumFractionDigits > 20
    ) {
      throw new RangeError(
        "Invalid maximumFractionDigits"
      );
    }

    const number = this.toNumber(value);

    if (number === null) {
      return "—";
    }

    return new Intl.NumberFormat(undefined, {
      maximumFractionDigits
    }).format(number);
  },

  formatBytes(bytes, decimals = 2) {
    if (
      !Number.isFinite(bytes) ||
      bytes < 0
    ) {
      return "—";
    }

    if (
      !Number.isSafeInteger(decimals) ||
      decimals < 0 ||
      decimals > 10
    ) {
      throw new RangeError(
        "Invalid decimals"
      );
    }

    if (bytes === 0) {
      return "0 B";
    }

    const units = [
      "B",
      "KB",
      "MB",
      "GB",
      "TB",
      "PB",
      "EB"
    ];

    const index = Math.min(
      Math.floor(
        Math.log(bytes) / Math.log(1024)
      ),
      units.length - 1
    );

    const value = bytes / 1024 ** index;

    return `${value.toFixed(decimals)} ${units[index]}`;
  },

  formatDuration(milliseconds) {
    if (
      !Number.isFinite(milliseconds) ||
      milliseconds < 0
    ) {
      return "—";
    }

    const totalSeconds = Math.floor(
      milliseconds / 1000
    );

    const days = Math.floor(
      totalSeconds / 86400
    );

    const hours = Math.floor(
      (totalSeconds % 86400) / 3600
    );

    const minutes = Math.floor(
      (totalSeconds % 3600) / 60
    );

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
    if (
      timestamp === null ||
      timestamp === undefined ||
      timestamp === ""
    ) {
      return "—";
    }

    let date;

    if (typeof timestamp === "number") {
      if (!Number.isFinite(timestamp)) {
        return "—";
      }

      date = new Date(
        Math.abs(timestamp) < 1e12
          ? timestamp * 1000
          : timestamp
      );
    } else if (
      typeof timestamp === "string" ||
      timestamp instanceof Date
    ) {
      date = new Date(timestamp);
    } else {
      return "—";
    }

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return date.toLocaleString();
  },

  toISOString(timestamp = Date.now()) {
    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
      throw new TypeError(
        "Invalid timestamp"
      );
    }

    return date.toISOString();
  },

  truncate(value, maxLength = 18) {
    if (typeof value !== "string") {
      return "";
    }

    if (
      !Number.isSafeInteger(maxLength) ||
      maxLength < 4
    ) {
      return value;
    }

    if (value.length <= maxLength) {
      return value;
    }

    const left = Math.ceil(
      (maxLength - 3) / 2
    );

    const right = Math.floor(
      (maxLength - 3) / 2
    );

    return `${value.slice(0, left)}...${value.slice(-right)}`;
  },

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  normalizeStatus(value, fallback = "unknown") {
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
      return fallback;
    }

    return value
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
  },

  normalizeAddress(value) {
    if (typeof value !== "string") {
      return null;
    }

    const address = value.trim();

    if (
      !address ||
      /[\s\u0000-\u001f\u007f]/.test(address)
    ) {
      return null;
    }

    // Preserve case: some address formats are case-sensitive.
    return address;
  },

  normalizeList(value) {
    if (Array.isArray(value)) {
      return value;
    }

    if (!this.isObject(value)) {
      return [];
    }

    for (const key of [
      "items",
      "data",
      "results"
    ]) {
      if (Array.isArray(value[key])) {
        return value[key];
      }
    }

    return [];
  },

  // --------------------------------------------------
  // Error Utilities
  // --------------------------------------------------

  getErrorMessage(
    error,
    fallback = "An unexpected error occurred"
  ) {
    if (
      typeof error === "string" &&
      error.trim()
    ) {
      return error;
    }

    if (
      error instanceof Error &&
      error.message
    ) {
      return error.message;
    }

    if (this.isObject(error)) {
      const message =
        error.message ??
        error.error ??
        error.details;

      if (
        typeof message === "string" &&
        message.trim()
      ) {
        return message;
      }
    }

    return fallback;
  },

  createError(
    message,
    code = "CHAIN_ERROR",
    details = null
  ) {
    const error = new Error(
      String(message || "Unknown error")
    );

    error.name = "ChainError";
    error.code = code;
    error.details = details;

    return error;
  },

  // --------------------------------------------------
  // Query Utilities
  // --------------------------------------------------

  buildQuery(parameters = {}) {
    const query = new URLSearchParams();

    if (!this.isPlainObject(parameters)) {
      return "";
    }

    for (const [key, value] of Object.entries(parameters)) {
      if (
        !this.isSafeKey(key) ||
        value === undefined ||
        value === null ||
        typeof value === "function" ||
        typeof value === "symbol"
      ) {
        continue;
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          if (
            item !== undefined &&
            item !== null &&
            typeof item !== "object" &&
            typeof item !== "function"
          ) {
            query.append(key, String(item));
          }
        }
      } else if (this.isPlainObject(value)) {
        const serialized =
          this.safeJsonStringify(value);

        if (serialized !== null) {
          query.set(key, serialized);
        }
      } else if (
        typeof value === "object"
      ) {
        continue;
      } else {
        query.set(key, String(value));
      }
    }

    return query.toString();
  },

  buildUrl(baseUrl, path = "", parameters = {}) {
    if (
      typeof baseUrl !== "string" ||
      !baseUrl.trim()
    ) {
      throw new TypeError(
        "Base URL is required"
      );
    }

    if (typeof path !== "string") {
      throw new TypeError(
        "Path must be a string"
      );
    }

    if (
      /[\u0000-\u001f\u007f]/.test(baseUrl) ||
      /[\u0000-\u001f\u007f]/.test(path)
    ) {
      throw new TypeError(
        "Invalid URL characters"
      );
    }

    const base = baseUrl.replace(/\/+$/, "");

    const suffix = path
      ? `${path.startsWith("/") ? "" : "/"}${path}`
      : "";

    const query = this.buildQuery(parameters);

    return `${base}${suffix}${query ? `?${query}` : ""}`;
  },

  // --------------------------------------------------
  // API Integration
  // --------------------------------------------------

  getApi() {
    if (
      typeof window !== "undefined" &&
      window.ChainAPI
    ) {
      return window.ChainAPI;
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis.ChainAPI
    ) {
      return globalThis.ChainAPI;
    }

    return null;
  },

  async request(
    method,
    path,
    body,
    options = {}
  ) {
    const api = this.getApi();

    if (
      !api ||
      typeof api.request !== "function"
    ) {
      throw this.createError(
        "ChainAPI is unavailable",
        "CHAIN_API_UNAVAILABLE"
      );
    }

    if (
      typeof method !== "string" ||
      !/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i.test(
        method
      )
    ) {
      throw new TypeError(
        "Invalid HTTP method"
      );
    }

    if (
      typeof path !== "string" ||
      !path.trim()
    ) {
      throw new TypeError(
        "API path is required"
      );
    }

    if (
      !this.isPlainObject(options)
    ) {
      throw new TypeError(
        "Request options must be a plain object"
      );
    }

    return api.request(
      method.toUpperCase(),
      path,
      body,
      options
    );
  },

  async get(path, options = {}) {
    return this.request(
      "GET",
      path,
      undefined,
      options
    );
  },

  async post(path, body, options = {}) {
    return this.request(
      "POST",
      path,
      body,
      options
    );
  },

  async put(path, body, options = {}) {
    return this.request(
      "PUT",
      path,
      body,
      options
    );
  },

  async patch(path, body, options = {}) {
    return this.request(
      "PATCH",
      path,
      body,
      options
    );
  },

  async delete(path, options = {}) {
    return this.request(
      "DELETE",
      path,
      undefined,
      options
    );
  }

});

// --------------------------------------------------
// Browser Export
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainHelpers = ChainHelpers;
}

// --------------------------------------------------
// CommonJS Export
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainHelpers;
}
