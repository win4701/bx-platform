"use strict";

/*
=====================================================
BXS NETWORK
NONCE MANAGER
Version: 2.0.0
=====================================================
*/

class BXNonceManager {

    constructor(options = {}) {

        this.confirmedNonces = new Map();

        this.pendingNonces = new Map();

        this.maxGap =
            options.maxGap || 100;

    }

    /* =====================================================
       GET CONFIRMED NONCE
    ===================================================== */

    getConfirmedNonce(address) {

        return this.confirmedNonces.get(address) || 0;

    }

    /* =====================================================
       SET CONFIRMED NONCE
    ===================================================== */

    setConfirmedNonce(address, nonce) {

        this.confirmedNonces.set(
            address,
            Number(nonce)
        );

        return true;

    }

    /* =====================================================
       GET NEXT NONCE
    ===================================================== */

    getNextNonce(address) {

        const confirmed =
            this.getConfirmedNonce(address);

        const pending =
            this.pendingNonces.get(address);

        if (!pending || pending.size === 0) {

            return confirmed + 1;

        }

        return Math.max(
            confirmed,
            ...pending
        ) + 1;

    }

    /* =====================================================
       VALIDATE NONCE
    ===================================================== */

    validateNonce(address, nonce) {

        nonce = Number(nonce);

        const confirmed =
            this.getConfirmedNonce(address);

        if (nonce <= confirmed) {

            return {

                valid: false,
                code: "NONCE_ALREADY_USED"

            };

        }

        const gap =
            nonce - confirmed;

        if (gap > this.maxGap) {

            return {

                valid: false,
                code: "NONCE_TOO_HIGH"

            };

        }

        const pending =
            this.pendingNonces.get(address);

        if (

            pending &&
            pending.has(nonce)

        ) {

            return {

                valid: false,
                code: "NONCE_DUPLICATE"

            };

        }

        return {

            valid: true,
            code: "VALID"

        };

    }

    /* =====================================================
       ADD PENDING NONCE
    ===================================================== */

    addPendingNonce(address, nonce) {

        nonce = Number(nonce);

        if (

            !this.pendingNonces.has(address)

        ) {

            this.pendingNonces.set(

                address,

                new Set()

            );

        }

        this.pendingNonces
            .get(address)
            .add(nonce);

        return true;

    }

    /* =====================================================
       REMOVE PENDING NONCE
    ===================================================== */

    removePendingNonce(address, nonce) {

        const pending =
            this.pendingNonces.get(address);

        if (!pending)
            return false;

        pending.delete(
            Number(nonce)
        );

        if (pending.size === 0) {

            this.pendingNonces.delete(
                address
            );

        }

        return true;

    }

    /* =====================================================
       CONFIRM NONCE
    ===================================================== */

    confirmNonce(address, nonce) {

        nonce = Number(nonce);

        this.removePendingNonce(
            address,
            nonce
        );

        const current =
            this.getConfirmedNonce(
                address
            );

        if (nonce > current) {

            this.confirmedNonces.set(
                address,
                nonce
            );

        }

        return true;

    }

    /* =====================================================
       HAS PENDING NONCE
    ===================================================== */

    hasPendingNonce(address, nonce) {

        const pending =
            this.pendingNonces.get(
                address
            );

        return !!(

            pending &&
            pending.has(
                Number(nonce)
            )

        );

    }

    /* =====================================================
       GET PENDING NONCES
    ===================================================== */

    getPendingNonces(address) {

        return [

            ...(this.pendingNonces.get(address) || [])

        ];

    }

    /* =====================================================
       CLEAR ADDRESS
    ===================================================== */

    clearAddress(address) {

        this.pendingNonces.delete(
            address
        );

        return true;

    }

    /* =====================================================
       RESET
    ===================================================== */

    reset() {

        this.confirmedNonces.clear();

        this.pendingNonces.clear();

    }

    /* =====================================================
       REORG SUPPORT
    ===================================================== */

    rollbackNonce(address, nonce) {

        const current =
            this.getConfirmedNonce(
                address
            );

        if (

            current === Number(nonce)

        ) {

            this.confirmedNonces.set(
