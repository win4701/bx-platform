import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
GOVERNANCE ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    governanceController,
    authMiddleware,
    permissionMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "governanceController", true);

    const router = express.Router();

    /* ==========================================
       SECURITY
    ========================================== */

    router.use(authMiddleware);
    router.use(rateLimiter);

    /* ==========================================
       DASHBOARD
    ========================================== */

    router.get(
        "/dashboard",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.dashboard
    );

    router.get(
        "/status",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.status
    );

    router.get(
        "/health",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.health
    );

    /* ==========================================
       PROPOSALS
    ========================================== */

    router.get(
        "/proposals",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.listProposals
    );

    router.get(
        "/proposals/:id",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.getProposal
    );

    router.post(
        "/proposals",
        permissionMiddleware("GOVERNANCE_CREATE"),
        governanceController.createProposal
    );

    router.put(
        "/proposals/:id",
        permissionMiddleware("GOVERNANCE_UPDATE"),
        governanceController.updateProposal
    );

    router.delete(
        "/proposals/:id",
        permissionMiddleware("GOVERNANCE_DELETE"),
        governanceController.deleteProposal
    );

    /* ==========================================
       VOTING
    ========================================== */

    router.post(
        "/proposals/:id/vote",
        permissionMiddleware("GOVERNANCE_VOTE"),
        governanceController.vote
    );

    router.get(
        "/proposals/:id/votes",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.votes
    );

    router.get(
        "/proposals/:id/results",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.results
    );

    /* ==========================================
       EXECUTION
    ========================================== */

    router.post(
        "/proposals/:id/execute",
        permissionMiddleware("GOVERNANCE_EXECUTE"),
        governanceController.executeProposal
    );

    router.post(
        "/proposals/:id/cancel",
        permissionMiddleware("GOVERNANCE_CANCEL"),
        governanceController.cancelProposal
    );

    /* ==========================================
       CATEGORIES
    ========================================== */

    router.get(
        "/categories",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.categories
    );

    /* ==========================================
       TREASURY GOVERNANCE
    ========================================== */

    router.get(
        "/treasury",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.treasuryProposals
    );

    router.post(
        "/treasury",
        permissionMiddleware("GOVERNANCE_TREASURY"),
        governanceController.createTreasuryProposal
    );

    /* ==========================================
       PROTOCOL GOVERNANCE
    ========================================== */

    router.get(
        "/protocol",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.protocolChanges
    );

    router.post(
        "/protocol",
        permissionMiddleware("GOVERNANCE_PROTOCOL"),
        governanceController.createProtocolProposal
    );

    /* ==========================================
       VALIDATOR GOVERNANCE
    ========================================== */

    router.get(
        "/validators",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.validatorProposals
    );

    router.post(
        "/validators",
        permissionMiddleware("GOVERNANCE_VALIDATOR"),
        governanceController.createValidatorProposal
    );

    /* ==========================================
       PARAMETERS
    ========================================== */

    router.get(
        "/parameters",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.parameters
    );

    router.put(
        "/parameters",
        permissionMiddleware("GOVERNANCE_PARAMETERS"),
        governanceController.updateParameters
    );

    /* ==========================================
       REPORTS
    ========================================== */

    router.get(
        "/reports/daily",
        permissionMiddleware("GOVERNANCE_REPORTS"),
        governanceController.dailyReport
    );

    router.get(
        "/reports/monthly",
        permissionMiddleware("GOVERNANCE_REPORTS"),
        governanceController.monthlyReport
    );

    router.get(
        "/reports/yearly",
        permissionMiddleware("GOVERNANCE_REPORTS"),
        governanceController.yearlyReport
    );

    /* ==========================================
       ANALYTICS
    ========================================== */

    router.get(
        "/analytics",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.analytics
    );

    router.get(
        "/statistics",
        permissionMiddleware("GOVERNANCE_VIEW"),
        governanceController.statistics
    );

    /* ==========================================
       EMERGENCY GOVERNANCE
    ========================================== */

    router.post(
        "/emergency/proposal",
        permissionMiddleware("GOVERNANCE_EMERGENCY"),
        governanceController.emergencyProposal
    );

    router.post(
        "/emergency/execute",
        permissionMiddleware("GOVERNANCE_EMERGENCY"),
        governanceController.emergencyExecute
    );

    return router;

};
