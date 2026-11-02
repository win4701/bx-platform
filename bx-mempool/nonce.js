
'use strict';

/*
=====================================================
BXS NETWORK
NONCE MANAGER
Version: 4.2.0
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

Compatibility:
- Preserves public method names
- Preserves singleton CommonJS export
=====================================================
*/

class BXNonceManager {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== 'object' ||
            Array.isArray(options)
        ) {
            throw new TypeError('INVALID_NONCE_OPTIONS');
        }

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
            throw new Error('INVALID_MAX_GAP');
        }

        if (
            !Number.isSafeInteger(
                this.config.maxPendingPerAddress
            ) ||
            this.config.maxPendingPerAddress < 1
        ) {
            throw new Error('INVALID_MAX_PENDING');
        }

        return true;
    }

    /* =====================================================
       SAFE COUNTERS
    ===================================================== */

    incrementStat(name, amount = 1) {

        if (
            !Object.prototype.hasOwnProperty.call(
                this.stats,
                name
            )
        ) {
            throw new Error('UNKNOWN_NONCE_STAT');
        }

        if (
            !Number.isSafeInteger(amount) ||
            amount < 0
        ) {
            throw new RangeError('INVALID_STAT_INCREMENT');
        }

        const next = this.stats[name] + amount;

        if (!Number.isSafeInteger(next)) {
            throw new RangeError('NONCE_STAT_OVERFLOW');
        }

        this.stats[name] = next;

        return next;
    }

    /* =====================================================
       VALIDATION HELPERS
    ===================================================== */

    isValidAddress(address) {

        return (
            typeof address === 'string' &&
            address.trim().length > 0
        );

    }

    normalizeNonce(nonce) {

        if (
            typeof nonce !== 'number' &&
            typeof nonce !== 'string'
        ) {
            return null;
        }

        if (
            typeof nonce === 'string' &&
            nonce.trim() === ''
        ) {
            return null;
        }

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
                code: 'INVALID_ADDRESS'
            };

        }

        const normalized = this.normalizeNonce(nonce);

        if (normalized === null) {

            return {
                valid: false,
                code: 'INVALID_NONCE'
            };

        }

        return {
            valid: true,
            address,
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
       REMOVE CONFIRMED PENDING NONCES
    ===================================================== */

    removeConfirmedPending(address, confirmedNonce) {

        const pending = this.pendingNonces.get(address);

        if (!pending) {
            return 0;
        }

        let removed = 0;

        for (const value of pending) {

            if (value <= confirmedNonce) {

                pending.delete(value);
                removed++;

            }

        }

        if (pending.size === 0) {
            this.pendingNonces.delete(address);
        }

        if (removed > 0) {
            this.incrementStat('pendingRemoved', removed);
        }

        return removed;

    }

    /* =====================================================
       SET CONFIRMED NONCE
    ===================================================== */

    setConfirmedNonce(address, nonce) {

        const result = this.validateInput(
            address,
            nonce
        );

        if (!result.valid) {
            return false;
        }

        const current = this.getConfirmedNonce(address);

        if (result.nonce < current) {
            return false;
        }

        this.confirmedNonces.set(
            result.address,
            result.nonce
        );

        this.removeConfirmedPending(
            result.address,
            result.nonce
        );

        return true;

    }

    /* =====================================================
       GET NEXT NONCE
    ===================================================== */

    getNextNonce(address) {

        if (!this.isValidAddress(address)) {
            throw new Error('INVALID_ADDRESS');
        }

        const confirmed =
            this.getConfirmedNonce(address);

        const pending =
            this.getPendingNonces(address);

        let highest = confirmed;

        for (const nonce of pending) {

            if (nonce > highest) {
                highest = nonce;
            }

        }

        if (highest >= Number.MAX_SAFE_INTEGER) {
            throw new RangeError('NONCE_OVERFLOW');
        }

        return highest + 1;

    }

    /* =====================================================
       VALIDATE NONCE
    ===================================================== */

    validateNonce(address, nonce) {

        this.incrementStat('validations');

        const input = this.validateInput(
            address,
            nonce
        );

        if (!input.valid) {

            this.incrementStat('rejected');

            return input;

        }

        nonce = input.nonce;

        const confirmed =
            this.getConfirmedNonce(address);

        if (nonce <= confirmed) {

            this.incrementStat('rejected');

            return {
                valid: false,
                code: 'NONCE_ALREADY_USED'
            };

        }

        const gap = nonce - confirmed;

        if (gap > this.config.maxGap) {

            this.incrementStat('rejected');

            return {
                valid: false,
                code: 'NONCE_TOO_HIGH'
            };

        }

        const pending =
            this.pendingNonces.get(address);

        if (pending && pending.has(nonce)) {

            this.incrementStat('rejected');

            return {
                valid: false,
                code: 'NONCE_DUPLICATE'
            };

        }

        if (
            pending &&
            pending.size >= this.config.maxPendingPerAddress
        ) {

            this.incrementStat('rejected');

            return {
                valid: false,
                code: 'TOO_MANY_PENDING_NONCES'
            };

        }

        this.incrementStat('accepted');

        return {
            valid: true,
            code: 'VALID',
            nonce
        };

    }

    /* =====================================================
       ADD PENDING NONCE
    ===================================================== */

    addPendingNonce(address, nonce) {

        const validation = this.validateNonce(
            address,
            nonce
        );

        if (!validation.valid) {
            return false;
        }

        nonce = validation.nonce;

        if (!this.pendingNonces.has(address)) {

            this.pendingNonces.set(
                address,
                new Set()
            );

        }

        this.pendingNonces
            .get(address)
            .add(nonce);

        this.incrementStat('pendingAdded');

        return true;

    }

    /* =====================================================
       REMOVE PENDING NONCE
    ===================================================== */

    removePendingNonce(address, nonce) {

        if (!this.isValidAddress(address)) {
            return false;
        }

        const normalized =
            this.normalizeNonce(nonce);

        if (normalized === null) {
            return false;
        }

        const pending =
            this.pendingNonces.get(address);

        if (!pending || !pending.has(normalized)) {
            return false;
        }

        pending.delete(normalized);

        if (pending.size === 0) {
            this.pendingNonces.delete(address);
        }

        this.incrementStat('pendingRemoved');

        return true;

    }

    /* =====================================================
       CONFIRM NONCE
    ===================================================== */

    confirmNonce(address, nonce) {

        const input = this.validateInput(
            address,
            nonce
        );

        if (!input.valid) {
            return false;
        }

        nonce = input.nonce;

        const current =
            this.getConfirmedNonce(address);

        if (nonce <= current) {
            return false;
        }

        this.confirmedNonces.set(
            address,
            nonce
        );

        this.removeConfirmedPending(
            address,
            nonce
        );

        this.incrementStat('confirmed');

        return true;

    }

    /* =====================================================
       HAS PENDING NONCE
    ===================================================== */

    hasPendingNonce(address, nonce) {

        if (!this.isValidAddress(address)) {
            return false;
        }

        const normalized =
            this.normalizeNonce(nonce);

        if (normalized === null) {
            return false;
        }

        const pending =
            this.pendingNonces.get(address);

        return Boolean(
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

        const pending =
            this.pendingNonces.get(address);

        if (pending && pending.size > 0) {

            const removed = pending.size;

            this.pendingNonces.delete(address);

            this.incrementStat(
                'pendingRemoved',
                removed
            );

        }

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

        const input = this.validateInput(
            address,
            nonce
        );

        if (!input.valid) {
            return false;
        }

        nonce = input.nonce;

        const current =
            this.getConfirmedNonce(address);

        if (current !== nonce) {
            return false;
        }

        const previous = Math.max(
            0,
            nonce - 1
        );

        if (previous === 0) {

            this.confirmedNonces.delete(address);

        } else {

            this.confirmedNonces.set(
                address,
                previous
            );

        }

        this.incrementStat('rolledBack');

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

            confirmedNonce:
                this.getConfirmedNonce(address),

            pendingNonces:
                this.getPendingNonces(address),

            nextNonce:
                this.getNextNonce(address)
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

        let addresses = new Set([
            ...this.confirmedNonces.keys(),
            ...this.pendingNonces.keys()
        ]).size;

        return {
            ...this.stats,

            addresses,

            pendingCount,

            confirmedAddresses:
                this.confirmedNonces.size,

            pendingAddresses:
                this.pendingNonces.size
        };

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const stats = this.getStats();

        return {
            version: '4.2.0',

            status: 'healthy',

            confirmedAddresses:
                stats.confirmedAddresses,

            pendingAddresses:
                stats.pendingAddresses,

            pendingCount:
                stats.pendingCount,

            maxGap:
                this.config.maxGap,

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

if (
    typeof module !== 'undefined' &&
    module.exports
) {

    module.exports = nonceManager;

    module.exports.BXNonceManager =
        BXNonceManager;

}
