
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE HELPERS
Version: 4.2.0
====================================================

Features:
- Safe deep clone
- Object merging
- Precision-aware BX formatting
- Precision-aware USDC formatting
- Percentage formatting
- Date and datetime formatting
- Cryptographically secure IDs
- Async delay
- Browser DOM compatibility
- Node.js compatibility
- Input validation
- Health reporting

====================================================
*/

(function initializeGovernanceHelpers(root) {

    const VERSION = "4.2.0";

    const MAX_ID_LENGTH = 256;

    // ================================================
    // GENERAL HELPERS
    // ================================================

    function isPlainObject(value) {
        if (
            value === null ||
            typeof value !== "object"
        ) {
            return false;
        }

        const prototype = Object.getPrototypeOf(value);

        return (
            prototype === Object.prototype ||
            prototype === null
        );
    }

    function assertPlainObject(value, name = "value") {
        if (!isPlainObject(value)) {
            throw new TypeError(
                `${name} must be a plain object`
            );
        }
    }

    function assertFiniteNumber(value, name = "value") {
        if (
            typeof value !== "number" ||
            !Number.isFinite(value)
        ) {
            throw new TypeError(
                `${name} must be a finite number`
            );
        }

        return value;
    }

    function assertPositiveInteger(value, name = "value") {
        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new RangeError(
                `${name} must be a non-negative safe integer`
            );
        }

        return value;
    }

    // ================================================
    // CLONE
    // ================================================

    function deepClone(value, seen = new WeakMap()) {

        if (
            value === null ||
            typeof value !== "object"
        ) {
            return value;
        }

        if (seen.has(value)) {
            return seen.get(value);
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

            for (const [key, item] of value.entries()) {
                result.set(
                    deepClone(key, seen),
                    deepClone(item, seen)
                );
            }

            return result;
        }

        if (value instanceof Set) {
            const result = new Set();

            seen.set(value, result);

            for (const item of value.values()) {
                result.add(deepClone(item, seen));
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
                    deepClone(item, seen)
                );
            }

            return result;
        }

        if (!isPlainObject(value)) {
            throw new TypeError(
                "Cannot clone unsupported object type"
            );
        }

        const result = Object.create(
            Object.getPrototypeOf(value)
        );

        seen.set(value, result);

        for (const key of Reflect.ownKeys(value)) {
            const descriptor =
                Object.getOwnPropertyDescriptor(value, key);

            if (!descriptor) {
                continue;
            }

            if ("value" in descriptor) {
                descriptor.value = deepClone(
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
    }

    // ================================================
    // OBJECT MERGE
    // ================================================

    const FORBIDDEN_KEYS = new Set([
        "__proto__",
        "prototype",
        "constructor"
    ]);

    function safeMerge(...objects) {

        const result = {};

        for (const object of objects) {

            if (object === null || object === undefined) {
                continue;
            }

            assertPlainObject(object, "merge argument");

            for (const key of Object.keys(object)) {

                if (FORBIDDEN_KEYS.has(key)) {
                    throw new Error(
                        `Forbidden merge key: ${key}`
                    );
                }

                /*
                 * Preserve the original shallow merge behavior.
                 * Later objects override earlier objects.
                 */
                Object.defineProperty(result, key, {
                    value: object[key],
                    enumerable: true,
                    configurable: true,
                    writable: true
                });
            }
        }

        return result;
    }

    function deepMerge(...objects) {

        const result = {};

        for (const object of objects) {

            if (object === null || object === undefined) {
                continue;
            }

            assertPlainObject(object, "merge argument");

            for (const key of Object.keys(object)) {

                if (FORBIDDEN_KEYS.has(key)) {
                    throw new Error(
                        `Forbidden merge key: ${key}`
                    );
                }

                const incoming = object[key];

                if (
                    isPlainObject(incoming) &&
                    isPlainObject(result[key])
                ) {
                    result[key] = deepMerge(
                        result[key],
                        incoming
                    );
                } else {
                    result[key] = deepClone(incoming);
                }
            }
        }

        return result;
    }

    // ================================================
    // FINANCIAL FORMATTING
    // ================================================

    /*
     * Formats integer and decimal strings without
     * converting large monetary values to Number.
     *
     * This is display formatting only.
     * It does not convert token units or apply decimals.
     */

    function formatDecimalString(value) {

        if (typeof value === "bigint") {
            value = value.toString();
        }

        if (typeof value === "number") {

            if (!Number.isFinite(value)) {
                throw new TypeError(
                    "Financial value must be finite"
                );
            }

            if (
                !Number.isSafeInteger(value) &&
                Number.isInteger(value)
            ) {
                throw new RangeError(
                    "Unsafe integer cannot be formatted precisely; use a string or BigInt"
                );
            }

            value = String(value);
        }

        if (typeof value !== "string") {
            throw new TypeError(
                "Financial value must be a string, number, or BigInt"
            );
        }

        const normalized = value.trim();

        const match = normalized.match(
            /^([+-]?)(\d+)(?:\.(\d+))?$/
        );

        if (!match) {
            throw new TypeError(
                "Invalid financial decimal value"
            );
        }

        const sign = match[1] === "-" ? "-" : "";
        const integer = match[2];
        const fraction = match[3];

        const grouped = integer.replace(
            /\B(?=(\d{3})+(?!\d))/g,
            ","
        );

        return sign + grouped +
            (fraction !== undefined ? `.${fraction}` : "");
    }

    // ================================================
    // FORMAT BX
    // ================================================

    function formatBX(value = 0) {
        return `${formatDecimalString(value)} BX`;
    }

    // ================================================
    // FORMAT USDC
    // ================================================

    function formatUSDC(value = 0) {
        return `${formatDecimalString(value)} USDC`;
    }

    // ================================================
    // PERCENT
    // ================================================

    function formatPercent(value = 0) {

        const number = Number(value);

        assertFiniteNumber(number, "percentage");

        return `${number.toFixed(2)}%`;
    }

    // ================================================
    // DATE NORMALIZATION
    // ================================================

    function toValidDate(value) {

        const date = value instanceof Date
            ? new Date(value.getTime())
            : new Date(value);

        if (Number.isNaN(date.getTime())) {
            throw new RangeError(
                "Invalid date value"
            );
        }

        return date;
    }

    // ================================================
    // DATE
    // ================================================

    function formatDate(value) {
        return toValidDate(value).toLocaleDateString();
    }

    // ================================================
    // DATETIME
    // ================================================

    function formatDateTime(value) {
        return toValidDate(value).toLocaleString();
    }

    // ================================================
    // SECURE RANDOM BYTES
    // ================================================

    function randomBytes(length) {

        const cryptoObject =
            root?.crypto ||
            (typeof globalThis !== "undefined"
                ? globalThis.crypto
                : null);

        if (
            cryptoObject &&
            typeof cryptoObject.getRandomValues === "function"
        ) {
            const bytes = new Uint8Array(length);

            cryptoObject.getRandomValues(bytes);

            return bytes;
        }

        if (
            typeof require === "function"
        ) {
            try {
                const nodeCrypto = require("crypto");

                return nodeCrypto.randomBytes(length);
            } catch (_) {
                // Continue to explicit failure.
            }
        }

        throw new Error(
            "Cryptographically secure random generator is unavailable"
        );
    }

    // ================================================
    // RANDOM ID
    // ================================================

    function generateID(length = 16) {

        if (
            !Number.isInteger(length) ||
            length < 1 ||
            length > MAX_ID_LENGTH
        ) {
            throw new RangeError(
                `ID length must be between 1 and ${MAX_ID_LENGTH}`
            );
        }

        const alphabet =
            "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

        const output = [];

        /*
         * Rejection sampling avoids modulo bias.
         */

        const limit = 256 - (256 % alphabet.length);

        while (output.length < length) {

            const remaining = length - output.length;

            const bytes = randomBytes(
                Math.max(16, remaining * 2)
            );

            for (const byte of bytes) {

                if (byte >= limit) {
                    continue;
                }

                output.push(
                    alphabet[byte % alphabet.length]
                );

                if (output.length === length) {
                    break;
                }
            }
        }

        return output.join("");
    }

    // ================================================
    // DELAY
    // ================================================

    function delay(ms = 0, options = {}) {

        assertPositiveInteger(ms, "delay");

        const signal = options.signal;

        if (signal?.aborted) {
            return Promise.reject(
                signal.reason ||
                new Error("Delay aborted")
            );
        }

        return new Promise((resolve, reject) => {

            let timer = null;

            const cleanup = () => {

                if (timer !== null) {
                    clearTimeout(timer);
                    timer = null;
                }

                signal?.removeEventListener(
                    "abort",
                    onAbort
                );
            };

            const onAbort = () => {
                cleanup();

                reject(
                    signal.reason ||
                    new Error("Delay aborted")
                );
            };

            timer = setTimeout(() => {
                cleanup();
                resolve();
            }, ms);

            signal?.addEventListener(
                "abort",
                onAbort,
                { once: true }
            );

        });
    }

    // ================================================
    // DOM HELPERS
    // ================================================

    function getDocument() {

        if (
            typeof document === "undefined" ||
            !document
        ) {
            return null;
        }

        return document;
    }

    function element(id) {

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            return null;
        }

        const doc = getDocument();

        if (!doc) {
            return null;
        }

        return doc.getElementById(id);
    }

    function query(selector, parent) {

        if (
            typeof selector !== "string" ||
            !selector.trim()
        ) {
            return null;
        }

        const doc = getDocument();

        const target = parent || doc;

        if (
            !target ||
            typeof target.querySelector !== "function"
        ) {
            return null;
        }

        return target.querySelector(selector);
    }

    function queryAll(selector, parent) {

        if (
            typeof selector !== "string" ||
            !selector.trim()
        ) {
            return [];
        }

        const doc = getDocument();

        const target = parent || doc;

        if (
            !target ||
            typeof target.querySelectorAll !== "function"
        ) {
            return [];
        }

        return Array.from(
            target.querySelectorAll(selector)
        );
    }

    // ================================================
    // HEALTH
    // ================================================

    function health() {

        const browserAvailable =
            typeof document !== "undefined";

        const secureRandomAvailable = Boolean(
            root?.crypto?.getRandomValues ||
            (
                typeof globalThis !== "undefined" &&
                globalThis.crypto?.getRandomValues
            ) ||
            typeof require === "function"
        );

        return {
            module: "helpers",
            version: VERSION,
            status: "ready",
            browserAvailable,
            secureRandomAvailable,
            timestamp: Date.now()
        };
    }

    // ================================================
    // HELPERS CLASS
    // ================================================

    class GovernanceHelpers {

        clone(value) {
            return deepClone(value);
        }

        merge(...objects) {
            return safeMerge(...objects);
        }

        deepMerge(...objects) {
            return deepMerge(...objects);
        }

        bx(value = 0) {
            return formatBX(value);
        }

        usdc(value = 0) {
            return formatUSDC(value);
        }

        percent(value = 0) {
            return formatPercent(value);
        }

        date(value) {
            return formatDate(value);
        }

        datetime(value) {
            return formatDateTime(value);
        }

        id(length = 16) {
            return generateID(length);
        }

        delay(ms = 0, options = {}) {
            return delay(ms, options);
        }

        element(id) {
            return element(id);
        }

        query(selector, parent) {
            return query(selector, parent);
        }

        queryAll(selector, parent) {
            return queryAll(selector, parent);
        }

        health() {
            return health();
        }

    }

    // ================================================
    // INSTANCE AND API
    // ================================================

    const instance = new GovernanceHelpers();

    const API = Object.freeze({

        VERSION,

        clone: deepClone,

        merge: safeMerge,

        deepMerge,

        formatBX,

        formatUSDC,

        formatPercent,

        formatDate,

        formatDateTime,

        generateID,

        delay,

        element,

        query,

        queryAll,

        health

    });

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {

        root.GovernanceHelpers = instance;

        root.GovernanceHelpersClass = GovernanceHelpers;

        root.GovernanceHelpersAPI = API;

    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {

        module.exports = instance;

        module.exports.Helpers = instance;

        module.exports.GovernanceHelpers = GovernanceHelpers;

        module.exports.API = API;

    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
