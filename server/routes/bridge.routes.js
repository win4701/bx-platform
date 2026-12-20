import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
BRIDGE ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    bridgeController,
    authMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "bridgeController", true);

    const router = express.Router();

    /* ==========================================
       SECURITY
    ========================================== */

    router.use(authMiddleware);

    router.use(rateLimiter);

    /* ==========================================
       BRIDGE STATUS
    ========================================== */

    router.get(
        "/status",
        bridgeController.status
    );

    router.get(
        "/health",
        bridgeController.health
    );

    router.get(
        "/chains",
        bridgeController.supportedChains
    );

    /* ==========================================
       TRANSFER
    ========================================== */

    router.post(
        "/transfer",
        bridgeController.transfer
    );

    router.post(
        "/deposit",
        bridgeController.deposit
    );

    router.post(
        "/withdraw",
        bridgeController.withdraw
    );

    /* ==========================================
       SWAP
    ========================================== */

    router.post(
        "/swap",
        bridgeController.swap
    );

    router.get(
        "/swap/rates",
        bridgeController.swapRates
    );

    router.get(
        "/swap/estimate",
        bridgeController.estimateSwap
    );

    /* ==========================================
       FEES
    ========================================== */

    router.get(
        "/fees",
        bridgeController.fees
    );

    router.get(
        "/estimate",
        bridgeController.estimate
    );

    /* ==========================================
       TRANSACTIONS
    ========================================== */

    router.get(
        "/transactions",
        bridgeController.transactions
    );

    router.get(
        "/transactions/:id",
        bridgeController.transaction
    );

    router.get(
        "/pending",
        bridgeController.pending
    );

    router.get(
        "/completed",
        bridgeController.completed
    );

    router.get(
        "/failed",
        bridgeController.failed
    );

    /* ==========================================
       LIQUIDITY
    ========================================== */

    router.get(
        "/liquidity",
        bridgeController.liquidity
    );

    router.get(
        "/liquidity/pools",
        bridgeController.pools
    );

    /* ==========================================
       VALIDATION
    ========================================== */

    router.post(
        "/validate-address",
        bridgeController.validateAddress
    );

    router.post(
        "/validate-asset",
        bridgeController.validateAsset
    );

    /* ==========================================
       USER HISTORY
    ========================================== */

    router.get(
        "/history/:address",
        bridgeController.history
    );

    /* ==========================================
       RECOVERY
    ========================================== */

    router.post(
        "/recovery",
        bridgeController.recovery
    );

    router.post(
        "/retry/:id",
        bridgeController.retry
    );

    /* ==========================================
       MONITORING
    ========================================== */

    router.get(
        "/metrics",
        bridgeController.metrics
    );

    router.get(
        "/statistics",
        bridgeController.statistics
    );

    /* ==========================================
       EMERGENCY
    ========================================== */

    router.post(
        "/pause",
        bridgeController.pause
    );

    router.post(
        "/resume",
        bridgeController.resume
    );

    router.get(
        "/emergency/status",
        bridgeController.emergencyStatus
    );

    return router;

};
