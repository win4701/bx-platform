"use strict";

/*
=====================================================
BXS NETWORK
NONCE MANAGER
Version: 3.0.0
=====================================================

Features:
- Confirmed nonce management
- Pending nonce tracking
- Nonce validation
- Duplicate protection
- Maximum nonce gap
- Transaction confirmation
- Reorg rollback support
- Address cleanup
- Statistics and health reporting
=====================================================
*/

class BXNonceManager {

    constructor(options = {}) {

        this.config = {
            maxGap: 100,
            maxPendingPerAddress: 1000,
            ...options
        };

        this.validateConfig();

        this.confirmedNonces = new Map();
        this.pendingNonces = new Map();

        this.stats = {
            validations: 0,
            accepted: 0,
            rejected: 0,
            confirmed: 0,
            rolledBack: 0,
            pendingAdded: 0,
            pendingRemoved: 0
        };

    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    validateConfig() {

        if (
            !Number.isSafeInteger(this.config.maxGap) ||
            this.config.maxGap < 1
        ) {
            throw new Error("INVALID_MAX_GAP");
        }

        if (
            !Number.isSafeInteger(
                this.config.maxPendingPerAddress
            ) ||
            this.config.maxPendingPerAddress < 1
        ) {
            throw new Error("INVALID_MAX_PENDING");
        }

    }

    /* =====================================================
       VALIDATION HELPERS
    ===================================================== */

    isValidAddress(address) {

        return (
            typeof address === "string" &&
            address.trim().length > 0
        );

    }

    normalizeNonce(nonce) {

        const value = Number(nonce);

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            return null;
        }

        return value;

    }

    validateInput(address, nonce) {

        if (!this.isValidAddress(address)) {
            return {
                valid: false,
                code: "INVALID_ADDRESS"
            };
        }

        const normalized = this.normalizeNonce(nonce);

        if (normalized === null) {
            return {
                valid: false,
                code: "INVALID_NONCE"
            };
        }

        return {
            valid: true,
            nonce: normalized
        };

    }

    /* =====================================================
       GET CONFIRMED NONCE
    ===================================================== */

    getConfirmedNonce(address) {

        if (!this.isValidAddress(address)) {
            return 0;
        }

        return this.confirmedNonces.get(address) ?? 0;

    }

    /* =====================================================
       SET CONFIRMED NONCE
    ===================================================== */

    setConfirmedNonce(address, nonce) {

        const result = this.validateInput(address, nonce);

        if (!result.valid) {
            return false;
        }

        this.confirmedNonces.set(
            address,
            result.nonce
        );

        const pending = this.pendingNonces.get(address);

        if (pending) {

            for (const value of pending) {

                if (value <= result.nonce) {
                    pending.delete(value);
                }

            }

            if (pending.size === 0) {
                this.pendingNonces.delete(address);
            }

        }

        return true;

    }

    /* =====================================================
       GET NEXT NONCE
    ===================================================== */

    getNextNonce(address) {

        if (!this.isValidAddress(address)) {
            throw new Error("INVALID_ADDRESS");
        }

        const confirmed = this.getConfirmedNonce(address);

        const pending = this.getPendingNonces(address);

        let highest = confirmed;

        for (const nonce of pending) {

            if (nonce > highest) {
                highest = nonce;
            }

        }

        return highest + 1;

    }

    /* =====================================================
       VALIDATE NONCE
    ===================================================== */

    validateNonce(address, nonce) {

        this.stats.validations++;

        const input = this.validateInput(address, nonce);

        if (!input.valid) {

            this.stats.rejected++;

            return input;

        }

        nonce = input.nonce;

        const confirmed = this.getConfirmedNonce(address);

        if (nonce <= confirmed) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "NONCE_ALREADY_USED"
            };

        }

        const gap = nonce - confirmed;

        if (gap > this.config.maxGap) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "NONCE_TOO_HIGH"
            };

        }

        const pending = this.pendingNonces.get(address);

        if (pending && pending.has(nonce)) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "NONCE_DUPLICATE"
            };

        }

        if (
            pending &&
            pending.size >= this.config.maxPendingPerAddress
        ) {

            this.stats.rejected++;

            return {
                valid: false,
                code: "TOO_MANY_PENDING_NONCES"
            };

        }

        this.stats.accepted++;

        return {
            valid: true,
            code: "VALID"
        };

    }

    /* =====================================================
       ADD PENDING NONCE
    ===================================================== */

    addPendingNonce(address, nonce) {

        const validation = this.validateNonce(address, nonce);

        if (!validation.valid) {
            return false;
        }

        nonce = Number(nonce);

        if (!this.pendingNonces.has(address)) {

            this.pendingNonces.set(
                address,
                new Set()
            );

        }

        this.pendingNonces
            .get(address)
            .add(nonce);

        this.stats.pendingAdded++;

        return true;

    }

    /* =====================================================
       REMOVE PENDING NONCE
    ===================================================== */

    removePendingNonce(address, nonce) {

        if (!this.isValidAddress(address)) {
            return false;
        }

        const normalized = this.normalizeNonce(nonce);

        if (normalized === null) {
            return false;
        }

        const pending = this.pendingNonces.get(address);

        if (!pending || !pending.has(normalized)) {
            return false;
        }

        pending.delete(normalized);

        if (pending.size === 0) {
            this.pendingNonces.delete(address);
        }

        this.stats.pendingRemoved++;

        return true;

    }

    /* =====================================================
       CONFIRM NONCE
    ===================================================== */

    confirmNonce(address, nonce) {

        const input = this.validateInput(address, nonce);

        if (!input.valid) {
            return false;
        }

        nonce = input.nonce;

        const current = this.getConfirmedNonce(address);

        if (nonce <= current) {
            return false;
        }

        this.confirmedNonces.set(address, nonce);

        const pending = this.pendingNonces.get(address);

        if (pending) {

            for (const value of pending) {

                if (value <= nonce) {
                    pending.delete(value);
                    this.stats.pendingRemoved++;
                }

            }

            if (pending.size === 0) {
                this.pendingNonces.delete(address);
            }

        }

        this.stats.confirmed++;

        return true;

    }

    /* =====================================================
       HAS PENDING NONCE
    ===================================================== */

    hasPendingNonce(address, nonce) {

        if (!this.isValidAddress(address)) {
            return false;
        }

        const normalized = this.normalizeNonce(nonce);

        if (normalized === null) {
            return false;
        }

        const pending = this.pendingNonces.get(address);

        return !!(
            pending &&
            pending.has(normalized)
        );

    }

    /* =====================================================
       GET PENDING NONCES
    ===================================================== */

    getPendingNonces(address) {

        if (!this.isValidAddress(address)) {
            return [];
        }

        return [
            ...(this.pendingNonces.get(address) || [])
        ].sort((a, b) => a - b);

    }

    /* =====================================================
       CLEAR ADDRESS
    ===================================================== */

    clearAddress(address) {

        if (!this.isValidAddress(address)) {
            return false;
        }

        this.pendingNonces.delete(address);

        return true;

    }

    /* =====================================================
       RESET
    ===================================================== */

    reset() {

        this.confirmedNonces.clear();
        this.pendingNonces.clear();

        for (const key of Object.keys(this.stats)) {
            this.stats[key] = 0;
        }

        return true;

    }

    /* =====================================================
       REORG SUPPORT
    ===================================================== */

    rollbackNonce(address, nonce) {

        const input = this.validateInput(address, nonce);

        if (!input.valid) {
            return false;
        }

        nonce = input.nonce;

        const current = this.getConfirmedNonce(address);

        if (current !== nonce) {
            return false;
        }

        const previous = Math.max(0, nonce - 1);

        if (previous === 0) {
            this.confirmedNonces.delete(address);
        } else {
            this.confirmedNonces.set(address, previous);
        }

        this.stats.rolledBack++;

        return true;

    }

    /* =====================================================
       GET ADDRESS STATE
    ===================================================== */

    getAddressState(address) {

        if (!this.isValidAddress(address)) {
            return null;
        }

        return {
            address,
            confirmedNonce: this.getConfirmedNonce(address),
            pendingNonces: this.getPendingNonces(address),
            nextNonce: this.getNextNonce(address)
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    getStats() {

        let pendingCount = 0;

        for (const pending of this.pendingNonces.values()) {
            pendingCount += pending.size;
        }

        return {
            ...this.stats,
            addresses: this.confirmedNonces.size +
                this.pendingNonces.size,
            pendingCount,
            confirmedAddresses: this.confirmedNonces.size
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const stats = this.getStats();

        return {
            status: "healthy",
            confirmedAddresses: stats.confirmedAddresses,
            pendingCount: stats.pendingCount,
            maxGap: this.config.maxGap,
            maxPendingPerAddress:
                this.config.maxPendingPerAddress
        };

    }

    /* =====================================================
       GET CONFIG
    ===================================================== */

    getConfig() {

        return {
            ...this.config
        };

    }

}

/* =====================================================
   SINGLETON
===================================================== */

const nonceManager = new BXNonceManager();

/* =====================================================
   EXPORTS
===================================================== */

if (typeof module !== "undefined" && module.exports) {

    module.exports = nonceManager;

    module.exports.BXNonceManager = BXNonceManager;

}
