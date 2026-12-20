import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
WALLET ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    walletController,
    authMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "walletController", false);

    const router = express.Router();

    /* ==========================================
       SECURITY
    ========================================== */

    router.use(authMiddleware);

    router.use(rateLimiter);

    /* ==========================================
       WALLET
    ========================================== */

    router.post(
        "/create",
        walletController.create
    );

    router.post(
        "/import",
        walletController.import
    );

    router.post(
        "/export",
        walletController.export
    );

    router.get(
        "/:address",
        walletController.details
    );

    router.delete(
        "/:address",
        walletController.remove
    );

    /* ==========================================
       BALANCES
    ========================================== */

    router.get(
        "/:address/balance",
        walletController.balance
    );

    router.get(
        "/:address/assets",
        walletController.assets
    );

    /* ==========================================
       TRANSACTIONS
    ========================================== */

    router.get(
        "/:address/transactions",
        walletController.transactions
    );

    router.get(
        "/:address/pending",
        walletController.pending
    );

    /* ==========================================
       TRANSFERS
    ========================================== */

    router.post(
        "/transfer",
        walletController.transfer
    );

    router.post(
        "/transfer/internal",
        walletController.internalTransfer
    );

    router.post(
        "/transfer/external",
        walletController.externalTransfer
    );

    /* ==========================================
       DEPOSITS
    ========================================== */

    router.get(
        "/:address/deposits",
        walletController.deposits
    );

    router.get(
        "/:address/deposit-address",
        walletController.depositAddress
    );

    /* ==========================================
       WITHDRAWALS
    ========================================== */

    router.post(
        "/withdraw",
        walletController.withdraw
    );

    router.get(
        "/:address/withdrawals",
        walletController.withdrawals
    );

    /* ==========================================
       STAKING
    ========================================== */

    router.post(
        "/stake",
        walletController.stake
    );

    router.post(
        "/unstake",
        walletController.unstake
    );

    router.get(
        "/:address/staking",
        walletController.staking
    );

    router.get(
        "/:address/rewards",
        walletController.rewards
    );

    /* ==========================================
       SWAP
    ========================================== */

    router.post(
        "/swap",
        walletController.swap
    );

    router.get(
        "/swap/rates",
        walletController.swapRates
    );

    /* ==========================================
       SECURITY
    ========================================== */

    router.post(
        "/security/lock",
        walletController.lock
    );

    router.post(
        "/security/unlock",
        walletController.unlock
    );

    router.post(
        "/security/change-pin",
        walletController.changePin
    );

    router.post(
        "/security/change-password",
        walletController.changePassword
    );

    router.post(
        "/security/2fa/enable",
        walletController.enable2FA
    );

    router.post(
        "/security/2fa/disable",
        walletController.disable2FA
    );

    /* ==========================================
       VALIDATION
    ========================================== */

    router.post(
        "/validate-address",
        walletController.validateAddress
    );

    /* ==========================================
       QR
    ========================================== */

    router.get(
        "/:address/qrcode",
        walletController.qrcode
    );

    /* ==========================================
       HEALTH
    ========================================== */

    router.get(
        "/system/status",
        walletController.status
    );

    return router;

};
