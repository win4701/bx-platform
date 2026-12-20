import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
VALIDATOR ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    validatorController,
    authMiddleware,
    permissionMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "validatorController", true);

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
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.dashboard
    );

    router.get(
        "/status",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.status
    );

    router.get(
        "/health",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.health
    );

    /* ==========================================
       VALIDATORS
    ========================================== */

    router.get(
        "/",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.list
    );

    router.get(
        "/:id",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.details
    );

    router.post(
        "/register",
        permissionMiddleware("VALIDATOR_REGISTER"),
        validatorController.register
    );

    router.post(
        "/activate/:id",
        permissionMiddleware("VALIDATOR_ACTIVATE"),
        validatorController.activate
    );

    router.post(
        "/deactivate/:id",
        permissionMiddleware("VALIDATOR_DEACTIVATE"),
        validatorController.deactivate
    );

    router.delete(
        "/remove/:id",
        permissionMiddleware("VALIDATOR_REMOVE"),
        validatorController.remove
    );

    /* ==========================================
       STAKING
    ========================================== */

    router.post(
        "/stake",
        permissionMiddleware("VALIDATOR_STAKE"),
        validatorController.stake
    );

    router.post(
        "/unstake",
        permissionMiddleware("VALIDATOR_UNSTAKE"),
        validatorController.unstake
    );

    router.get(
        "/staking/pools",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.stakingPools
    );

    /* ==========================================
       REWARDS
    ========================================== */

    router.get(
        "/rewards",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.rewards
    );

    router.post(
        "/rewards/distribute",
        permissionMiddleware("VALIDATOR_REWARD"),
        validatorController.distributeRewards
    );

    /* ==========================================
       PERFORMANCE
    ========================================== */

    router.get(
        "/performance",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.performance
    );

    router.get(
        "/uptime",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.uptime
    );

    router.get(
        "/statistics",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.statistics
    );

    /* ==========================================
       CONSENSUS
    ========================================== */

    router.get(
        "/consensus/rounds",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.rounds
    );

    router.get(
        "/consensus/votes",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.votes
    );

    router.get(
        "/consensus/proposals",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.proposals
    );

    /* ==========================================
       SLASHING
    ========================================== */

    router.post(
        "/slash/:id",
        permissionMiddleware("VALIDATOR_SLASH"),
        validatorController.slash
    );

    router.get(
        "/slash/history",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.slashHistory
    );

    /* ==========================================
       NODE MANAGEMENT
    ========================================== */

    router.get(
        "/nodes",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.nodes
    );

    router.post(
        "/nodes/add",
        permissionMiddleware("VALIDATOR_NODE"),
        validatorController.addNode
    );

    router.delete(
        "/nodes/:id",
        permissionMiddleware("VALIDATOR_NODE"),
        validatorController.removeNode
    );

    /* ==========================================
       MONITORING
    ========================================== */

    router.get(
        "/monitoring",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.monitoring
    );

    router.get(
        "/alerts",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.alerts
    );

    /* ==========================================
       GOVERNANCE
    ========================================== */

    router.get(
        "/governance/votes",
        permissionMiddleware("VALIDATOR_VIEW"),
        validatorController.governanceVotes
    );

    router.post(
        "/governance/vote",
        permissionMiddleware("VALIDATOR_GOVERNANCE"),
        validatorController.voteGovernance
    );

    /* ==========================================
       REPORTS
    ========================================== */

    router.get(
        "/reports/daily",
        permissionMiddleware("VALIDATOR_REPORTS"),
        validatorController.dailyReport
    );

    router.get(
        "/reports/monthly",
        permissionMiddleware("VALIDATOR_REPORTS"),
        validatorController.monthlyReport
    );

    router.get(
        "/reports/yearly",
        permissionMiddleware("VALIDATOR_REPORTS"),
        validatorController.yearlyReport
    );

    return router;

};
