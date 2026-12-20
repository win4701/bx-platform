import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
MONITORING ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    monitoringController,
    authMiddleware,
    permissionMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "monitoringController", true);

    const router = express.Router();

    /*
    =========================================
    SECURITY
    =========================================
    */

    router.use(authMiddleware);
    router.use(rateLimiter);

    /*
    =========================================
    DASHBOARD
    =========================================
    */

    router.get(
        "/dashboard",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.dashboard
    );

    router.get(
        "/overview",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.overview
    );

    /*
    =========================================
    NETWORK
    =========================================
    */

    router.get(
        "/network/status",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.networkStatus
    );

    router.get(
        "/network/health",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.networkHealth
    );

    router.get(
        "/network/statistics",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.networkStatistics
    );

    /*
    =========================================
    BLOCKCHAIN
    =========================================
    */

    router.get(
        "/chain",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.chain
    );

    router.get(
        "/chain/latest-block",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.latestBlock
    );

    router.get(
        "/chain/finality",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.finality
    );

    /*
    =========================================
    MEMPOOL
    =========================================
    */

    router.get(
        "/mempool",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.mempool
    );

    router.get(
        "/mempool/metrics",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.mempoolMetrics
    );

    /*
    =========================================
    CONSENSUS
    =========================================
    */

    router.get(
        "/consensus",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.consensus
    );

    router.get(
        "/consensus/rounds",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.consensusRounds
    );

    router.get(
        "/consensus/votes",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.consensusVotes
    );

    /*
    =========================================
    VALIDATORS
    =========================================
    */

    router.get(
        "/validators",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.validators
    );

    router.get(
        "/validators/performance",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.validatorPerformance
    );

    router.get(
        "/validators/rewards",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.validatorRewards
    );

    /*
    =========================================
    TREASURY
    =========================================
    */

    router.get(
        "/treasury",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.treasury
    );

    router.get(
        "/treasury/reserves",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.reserves
    );

    /*
    =========================================
    BRIDGE
    =========================================
    */

    router.get(
        "/bridge",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.bridge
    );

    router.get(
        "/bridge/liquidity",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.bridgeLiquidity
    );

    router.get(
        "/bridge/transfers",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.bridgeTransfers
    );

    /*
    =========================================
    WALLETS
    =========================================
    */

    router.get(
        "/wallets",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.wallets
    );

    router.get(
        "/wallets/statistics",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.walletStatistics
    );

    /*
    =========================================
    USERS
    =========================================
    */

    router.get(
        "/users",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.users
    );

    router.get(
        "/users/activity",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.userActivity
    );

    /*
    =========================================
    SYSTEM
    =========================================
    */

    router.get(
        "/system",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.system
    );

    router.get(
        "/system/cpu",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.cpu
    );

    router.get(
        "/system/memory",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.memory
    );

    router.get(
        "/system/storage",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.storage
    );

    router.get(
        "/system/processes",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.processes
    );

    /*
    =========================================
    DATABASE
    =========================================
    */

    router.get(
        "/database",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.database
    );

    router.get(
        "/database/connections",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.databaseConnections
    );

    /*
    =========================================
    SECURITY
    =========================================
    */

    router.get(
        "/security",
        permissionMiddleware("SECURITY_VIEW"),
        monitoringController.security
    );

    router.get(
        "/security/threats",
        permissionMiddleware("SECURITY_VIEW"),
        monitoringController.threats
    );

    router.get(
        "/security/attacks",
        permissionMiddleware("SECURITY_VIEW"),
        monitoringController.attacks
    );

    /*
    =========================================
    ALERTS
    =========================================
    */

    router.get(
        "/alerts",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.alerts
    );

    router.get(
        "/alerts/critical",
        permissionMiddleware("MONITORING_VIEW"),
        monitoringController.criticalAlerts
    );

    /*
    =========================================
    AUDIT
    =========================================
    */

    router.get(
        "/audit",
        permissionMiddleware("AUDIT_VIEW"),
        monitoringController.audit
    );

    /*
    =========================================
    REPORTS
    =========================================
    */

    router.get(
        "/reports/daily",
        permissionMiddleware("MONITORING_REPORTS"),
        monitoringController.dailyReport
    );

    router.get(
        "/reports/monthly",
        permissionMiddleware("MONITORING_REPORTS"),
        monitoringController.monthlyReport
    );

    router.get(
        "/reports/yearly",
        permissionMiddleware("MONITORING_REPORTS"),
        monitoringController.yearlyReport
    );

    return router;

};
