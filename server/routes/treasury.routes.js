import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
TREASURY ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    treasuryController,
    authMiddleware,
    permissionMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "treasuryController", true);

    const router = express.Router();

    /* ==========================================
       SECURITY
    ========================================== */

    router.use(authMiddleware);
    router.use(rateLimiter);

    /* ==========================================
       OVERVIEW
    ========================================== */

    router.get(
        "/dashboard",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.dashboard
    );

    router.get(
        "/status",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.status
    );

    router.get(
        "/health",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.health
    );

    /* ==========================================
       BALANCES
    ========================================== */

    router.get(
        "/balances",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.balances
    );

    router.get(
        "/assets",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.assets
    );

    router.get(
        "/reserves",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.reserves
    );

    /* ==========================================
       TRANSFERS
    ========================================== */

    router.post(
        "/transfer",
        permissionMiddleware("TREASURY_TRANSFER"),
        treasuryController.transfer
    );

    router.post(
        "/internal-transfer",
        permissionMiddleware("TREASURY_TRANSFER"),
        treasuryController.internalTransfer
    );

    router.post(
        "/external-transfer",
        permissionMiddleware("TREASURY_TRANSFER"),
        treasuryController.externalTransfer
    );

    /* ==========================================
       APPROVALS
    ========================================== */

    router.post(
        "/approvals/create",
        permissionMiddleware("TREASURY_APPROVAL"),
        treasuryController.createApproval
    );

    router.post(
        "/approvals/:id/approve",
        permissionMiddleware("TREASURY_APPROVAL"),
        treasuryController.approve
    );

    router.post(
        "/approvals/:id/reject",
        permissionMiddleware("TREASURY_APPROVAL"),
        treasuryController.reject
    );

    router.get(
        "/approvals",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.approvals
    );

    /* ==========================================
       REWARDS
    ========================================== */

    router.get(
        "/rewards",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.rewards
    );

    router.post(
        "/rewards/distribute",
        permissionMiddleware("TREASURY_DISTRIBUTE"),
        treasuryController.distributeRewards
    );

    /* ==========================================
       LIQUIDITY
    ========================================== */

    router.get(
        "/liquidity",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.liquidity
    );

    router.post(
        "/liquidity/add",
        permissionMiddleware("TREASURY_LIQUIDITY"),
        treasuryController.addLiquidity
    );

    router.post(
        "/liquidity/remove",
        permissionMiddleware("TREASURY_LIQUIDITY"),
        treasuryController.removeLiquidity
    );

    /* ==========================================
       ALLOCATIONS
    ========================================== */

    router.get(
        "/allocations",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.allocations
    );

    router.post(
        "/allocations/create",
        permissionMiddleware("TREASURY_ALLOCATE"),
        treasuryController.createAllocation
    );

    router.put(
        "/allocations/:id",
        permissionMiddleware("TREASURY_ALLOCATE"),
        treasuryController.updateAllocation
    );

    /* ==========================================
       EMERGENCY FUND
    ========================================== */

    router.get(
        "/emergency-fund",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.emergencyFund
    );

    router.post(
        "/emergency-fund/use",
        permissionMiddleware("TREASURY_EMERGENCY"),
        treasuryController.useEmergencyFund
    );

    /* ==========================================
       AUDIT
    ========================================== */

    router.get(
        "/audit",
        permissionMiddleware("TREASURY_AUDIT"),
        treasuryController.audit
    );

    router.get(
        "/transactions",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.transactions
    );

    router.get(
        "/transactions/:id",
        permissionMiddleware("TREASURY_VIEW"),
        treasuryController.transaction
    );

    /* ==========================================
       REPORTS
    ========================================== */

    router.get(
        "/reports/daily",
        permissionMiddleware("TREASURY_REPORTS"),
        treasuryController.dailyReport
    );

    router.get(
        "/reports/monthly",
        permissionMiddleware("TREASURY_REPORTS"),
        treasuryController.monthlyReport
    );

    router.get(
        "/reports/yearly",
        permissionMiddleware("TREASURY_REPORTS"),
        treasuryController.yearlyReport
    );

    /* ==========================================
       TREASURY LOCKS
    ========================================== */

    router.post(
        "/lock",
        permissionMiddleware("TREASURY_LOCK"),
        treasuryController.lock
    );

    router.post(
        "/unlock",
        permissionMiddleware("TREASURY_UNLOCK"),
        treasuryController.unlock
    );

    return router;

};
