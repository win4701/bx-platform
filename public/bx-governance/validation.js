
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE VALIDATION
Version: 4.2.0
====================================================

Features:
- Backward-compatible validation methods
- Node.js and browser support
- Finite number validation
- Precision-aware amount validation
- Wallet and contract address separation
- URL protocol validation
- Safe object validation
- Proposal ID validation
- Structured validation results
- Configurable validation rules

====================================================
*/

(function initializeGovernanceValidation(root) {

    const VERSION = "4.2.0";

    const FORBIDDEN_KEYS = new Set([
        "__proto__",
        "prototype",
        "constructor"
    ]);

    class GovernanceValidation {

        constructor(options = {}) {
            this.version = VERSION;

            this.options = Object.freeze({
                allowNegativeAmounts:
                    options.allowNegativeAmounts === true,

                allowScientificAmounts:
                    options.allowScientificAmounts === true,

                allowedUrlProtocols:
                    Array.isArray(options.allowedUrlProtocols)
                        ? [...options.allowedUrlProtocols]
                        : ["http:", "https:"]
            });
        }

        // ============================================
        // REQUIRED
        // ============================================

        required(value) {
            return (
                value !== undefined &&
                value !== null &&
                value !== ""
            );
        }

        // ============================================
        // STRING
        // ============================================

        string(value, options = {}) {
            if (typeof value !== "string") {
                return false;
            }

            if (options.trimmed === true && !value.trim()) {
                return false;
            }

            if (
                Number.isInteger(options.minLength) &&
                value.length < options.minLength
            ) {
                return false;
            }

            if (
                Number.isInteger(options.maxLength) &&
                value.length > options.maxLength
            ) {
                return false;
            }

            return true;
        }

        // ============================================
        // NUMBER
        // ============================================

        number(value, options = {}) {
            if (
                typeof value !== "number" ||
                !Number.isFinite(value)
            ) {
                return false;
            }

            if (
                options.integer === true &&
                !Number.isSafeInteger(value)
            ) {
                return false;
            }

            if (
                typeof options.min === "number" &&
                value < options.min
            ) {
                return false;
            }

            if (
                typeof options.max === "number" &&
                value > options.max
            ) {
                return false;
            }

            return true;
        }

        // ============================================
        // BOOLEAN
        // ============================================

        boolean(value) {
            return typeof value === "boolean";
        }

        // ============================================
        // ARRAY
        // ============================================

        array(value, options = {}) {
            if (!Array.isArray(value)) {
                return false;
            }

            if (
                Number.isInteger(options.minLength) &&
                value.length < options.minLength
            ) {
                return false;
            }

            if (
                Number.isInteger(options.maxLength) &&
                value.length > options.maxLength
            ) {
                return false;
            }

            return true;
        }

        // ============================================
        // OBJECT
        // ============================================

        object(value) {
            if (
                value === null ||
                typeof value !== "object" ||
                Array.isArray(value)
            ) {
                return false;
            }

            const prototype = Object.getPrototypeOf(value);

            return (
                prototype === Object.prototype ||
                prototype === null
            );
        }

        // ============================================
        // SAFE OBJECT KEYS
        // ============================================

        safeObject(value) {
            if (!this.object(value)) {
                return false;
            }

            return !Object.keys(value).some(
                key => FORBIDDEN_KEYS.has(key)
            );
        }

        // ============================================
        // WALLET ADDRESS
        // ============================================

        walletAddress(value) {
            /*
             * Legacy format from the original V3 file:
             * bx + 32 to 64 alphanumeric characters.
             *
             * This preserves the previous check.
             * It is NOT proof of checksum or protocol validity.
             */
            return (
                typeof value === "string" &&
                /^bx[a-zA-Z0-9]{32,64}$/.test(value)
            );
        }

        // ============================================
        // CONTRACT ADDRESS
        // ============================================

        contractAddress(value) {
            /*
             * The known contract prefix is xb.
             * The full contract address specification,
             * length and checksum have not been supplied.
             *
             * This is prefix screening only.
             */
            return (
                typeof value === "string" &&
                /^xb[a-zA-Z0-9]+$/.test(value)
            );
        }

        // ============================================
        // LEGACY ADDRESS
        // ============================================

        address(value) {
            return this.walletAddress(value);
        }

        // ============================================
        // PROPOSAL ID
        // ============================================

        proposal(value) {
            return (
                typeof value === "string" &&
                /^[a-zA-Z0-9_-]{4,64}$/.test(value)
            );
        }

        // ============================================
        // AMOUNT
        // ============================================

        amount(value, options = {}) {
            const allowNegative =
                options.allowNegative === true ||
                this.options.allowNegativeAmounts;

            if (typeof value === "bigint") {
                return allowNegative || value >= 0n;
            }

            if (typeof value === "number") {
                if (!Number.isFinite(value)) {
                    return false;
                }

                /*
                 * Reject unsafe integer values.
                 * Their precision may already be lost.
                 */
                if (
                    Number.isInteger(value) &&
                    !Number.isSafeInteger(value)
                ) {
                    return false;
                }

                return allowNegative || value >= 0;
            }

            if (typeof value !== "string") {
                return false;
            }

            const normalized = value.trim();

            if (!normalized) {
                return false;
            }

            const pattern = this.options.allowScientificAmounts
                ? /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
                : /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

            if (!pattern.test(normalized)) {
                return false;
            }

            if (!allowNegative && normalized.startsWith("-")) {
                return false;
            }

            return true;
        }

        // ============================================
        // PERCENTAGE
        // ============================================

        percentage(value) {
            return (
                this.number(value) &&
                value >= 0 &&
                value <= 100
            );
        }

        // ============================================
        // URL
        // ============================================

        url(value, options = {}) {
            if (
                typeof value !== "string" ||
                !value.trim()
            ) {
                return false;
            }

            try {
                const parsed = new URL(value);

                const protocols =
                    Array.isArray(options.allowedProtocols)
                        ? options.allowedProtocols
                        : this.options.allowedUrlProtocols;

                if (!protocols.includes(parsed.protocol)) {
                    return false;
                }

                if (!parsed.hostname) {
                    return false;
                }

                if (
                    options.requireHttps === true &&
                    parsed.protocol !== "https:"
                ) {
                    return false;
                }

                return true;
            } catch {
                return false;
            }
        }

        // ============================================
        // EMAIL
        // ============================================

        email(value) {
            return (
                typeof value === "string" &&
                value.length <= 254 &&
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
            );
        }

        // ============================================
        // ENUM
        // ============================================

        oneOf(value, allowedValues) {
            return (
                Array.isArray(allowedValues) &&
                allowedValues.includes(value)
            );
        }

        // ============================================
        // HASH
        // ============================================

        hash(value, options = {}) {
            if (typeof value !== "string") {
                return false;
            }

            const minLength = options.minLength ?? 1;
            const maxLength = options.maxLength ?? 256;

            if (
                value.length < minLength ||
                value.length > maxLength
            ) {
                return false;
            }

            if (options.hex === true) {
                return /^[a-fA-F0-9]+$/.test(value);
            }

            return /^[a-zA-Z0-9_-]+$/.test(value);
        }

        // ============================================
        // VALIDATION RESULT
        // ============================================

        result(valid, field, message = null) {
            return {
                valid: Boolean(valid),
                field: field || null,
                message: valid ? null : message
            };
        }

        // ============================================
        // MULTI-FIELD VALIDATION
        // ============================================

        validate(data, schema) {
            if (!this.object(data)) {
                throw new TypeError(
                    "Validation data must be a plain object"
                );
            }

            if (!this.object(schema)) {
                throw new TypeError(
                    "Validation schema must be a plain object"
                );
            }

            const errors = [];

            for (const [field, rules] of Object.entries(schema)) {
                if (!this.object(rules)) {
                    throw new TypeError(
                        `Invalid validation rules for ${field}`
                    );
                }

                const value = data[field];

                if (
                    rules.required === true &&
                    !this.required(value)
                ) {
                    errors.push({
                        field,
                        rule: "required",
                        message: `${field} is required`
                    });

                    continue;
                }

                if (!this.required(value)) {
                    continue;
                }

                let valid = true;

                switch (rules.type) {
                    case "string":
                        valid = this.string(value, rules);
                        break;

                    case "number":
                        valid = this.number(value, rules);
                        break;

                    case "boolean":
                        valid = this.boolean(value);
                        break;

                    case "array":
                        valid = this.array(value, rules);
                        break;

                    case "object":
                        valid = this.object(value);
                        break;

                    case "walletAddress":
                        valid = this.walletAddress(value);
                        break;

                    case "contractAddress":
                        valid = this.contractAddress(value);
                        break;

                    case "address":
                        valid = this.address(value);
                        break;

                    case "proposal":
                        valid = this.proposal(value);
                        break;

                    case "amount":
                        valid = this.amount(value, rules);
                        break;

                    case "percentage":
                        valid = this.percentage(value);
                        break;

                    case "url":
                        valid = this.url(value, rules);
                        break;

                    case "email":
                        valid = this.email(value);
                        break;

                    case "hash":
                        valid = this.hash(value, rules);
                        break;

                    default:
                        throw new Error(
                            `Unsupported validation type: ${rules.type}`
                        );
                }

                if (
                    valid &&
                    Array.isArray(rules.oneOf)
                ) {
                    valid = this.oneOf(
                        value,
                        rules.oneOf
                    );
                }

                if (!valid) {
                    errors.push({
                        field,
                        rule: rules.type || "unknown",
                        message:
                            rules.message ||
                            `${field} is invalid`
                    });
                }
            }

            return {
                valid: errors.length === 0,
                errors,
                errorCount: errors.length
            };
        }

        // ============================================
        // HEALTH
        // ============================================

        health() {
            return {
                module: "validation",
                version: VERSION,
                status: "ready",
                capabilities: [
                    "string",
                    "number",
                    "boolean",
                    "array",
                    "object",
                    "wallet-address",
                    "contract-address",
                    "proposal-id",
                    "amount",
                    "percentage",
                    "url",
                    "email",
                    "hash",
                    "schema-validation"
                ],
                timestamp: Date.now()
            };
        }
    }

    // ================================================
    // INSTANCE
    // ================================================

    const instance = new GovernanceValidation();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceValidation = instance;
        root.GovernanceValidationClass = GovernanceValidation;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;
        module.exports.GovernanceValidation = GovernanceValidation;
        module.exports.Validation = instance;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
