import { createRequire } from "module";
const require = createRequire(import.meta.url);
"use strict";

/*
=====================================================
BXS NETWORK
ADMIN ROUTES
Version: 4.2.0
=====================================================
*/

const express = require("express");
const { assertRouteDependencies } = require("./route-utils");

module.exports = ({
    adminController,
    authMiddleware,
    permissionMiddleware,
    rateLimiter
}) => {

    assertRouteDependencies(arguments[0], "adminController", true);

    const router = express.Router();

    /* ==========================================
       AUTH
    ========================================== */

    router.use(authMiddleware);

    router.use(rateLimiter);

    /* ==========================================
       DASHBOARD
    ========================================== */

    router.get(
        "/dashboard",

        permissionMiddleware(
            "ADMIN_DASHBOARD"
        ),

        adminController.dashboard
    );

    /* ==========================================
       USERS
    ========================================== */

    router.get(
        "/users",

        permissionMiddleware(
            "USER_VIEW"
        ),

        adminController.users.list
    );

    router.get(
        "/users/:id",

        permissionMiddleware(
            "USER_VIEW"
        ),

        adminController.users.get
    );

    router.post(
        "/users/:id/freeze",

        permissionMiddleware(
            "USER_FREEZE"
        ),

        adminController.users.freeze
    );

    router.post(
        "/users/:id/unfreeze",

        permissionMiddleware(
            "USER_UNFREEZE"
        ),

        adminController.users.unfreeze
    );

    router.post(
        "/users/:id/ban",

        permissionMiddleware(
            "USER_BAN"
        ),

        adminController.users.ban
    );

    router.delete(
        "/users/:id",

        permissionMiddleware(
            "USER_DELETE"
        ),

        adminController.users.delete
    );

    /* ==========================================
       WALLETS
    ========================================== */

    router.get(
        "/wallets",

        permissionMiddleware(
            "WALLET_VIEW"
        ),

        adminController.wallets.list
    );

    router.post(
        "/wallets/:address/freeze",

        permissionMiddleware(
            "WALLET_FREEZE"
        ),

        adminController.wallets.freeze
    );

    router.post(
        "/wallets/:address/unfreeze",

        permissionMiddleware(
            "WALLET_UNFREEZE"
        ),

        adminController.wallets.unfreeze
    );

    /* ==========================================
       TREASURY
    ========================================== */

    router.post(
        "/treasury/transfer",

        permissionMiddleware(
            "TREASURY_TRANSFER"
        ),

        adminController.treasury.transfer
    );

    router.get(
        "/treasury/stats",

        permissionMiddleware(
            "TREASURY_VIEW"
        ),

        adminController.treasury.stats
    );

    /* ==========================================
       ASSETS
    ========================================== */

    router.post(
        "/assets/mint",

        permissionMiddleware(
            "ASSET_MINT"
        ),

        adminController.assets.mint
    );

    router.post(
        "/assets/burn",

        permissionMiddleware(
            "ASSET_BURN"
        ),

        adminController.assets.burn
    );

    router.post(
        "/assets/freeze",

        permissionMiddleware(
            "ASSET_FREEZE"
        ),

        adminController.assets.freeze
    );

    /* ==========================================
       BRIDGE
    ========================================== */

    router.post(
        "/bridge/transfer",

        permissionMiddleware(
            "BRIDGE_TRANSFER"
        ),

        adminController.bridge.transfer
    );

    router.post(
        "/bridge/pause",

        permissionMiddleware(
            "BRIDGE_PAUSE"
        ),

        adminController.bridge.pause
    );

    router.post(
        "/bridge/resume",

        permissionMiddleware(
            "BRIDGE_RESUME"
        ),

        adminController.bridge.resume
    );

    /* ==========================================
       VALIDATORS
    ========================================== */

    router.get(
        "/validators",

        permissionMiddleware(
            "VALIDATOR_VIEW"
        ),

        adminController.validators.list
    );

    router.post(
        "/validators/add",

        permissionMiddleware(
            "VALIDATOR_ADD"
        ),

        adminController.validators.add
    );

    router.delete(
        "/validators/:id",

        permissionMiddleware(
            "VALIDATOR_REMOVE"
        ),

        adminController.validators.remove
    );

    router.post(
        "/validators/:id/slash",

        permissionMiddleware(
            "VALIDATOR_SLASH"
        ),

        adminController.validators.slash
    );

    /* ==========================================
       GOVERNANCE
    ========================================== */

    router.post(
        "/governance/proposals",

        permissionMiddleware(
            "GOVERNANCE_CREATE"
        ),

        adminController.governance.createProposal
    );

    router.post(
        "/governance/proposals/:id/execute",

        permissionMiddleware(
            "GOVERNANCE_EXECUTE"
        ),

        adminController.governance.executeProposal
    );

    /* ==========================================
       DEPOSITS
    ========================================== */

    router.get(
        "/deposits",

        permissionMiddleware(
            "DEPOSIT_VIEW"
        ),

        adminController.deposits.list
    );

    router.post(
        "/deposits/:id/approve",

        permissionMiddleware(
            "DEPOSIT_APPROVE"
        ),

        adminController.deposits.approve
    );

    /* ==========================================
       WITHDRAWALS
    ========================================== */

    router.get(
        "/withdrawals",

        permissionMiddleware(
            "WITHDRAWAL_VIEW"
        ),

        adminController.withdrawals.list
    );

    router.post(
        "/withdrawals/:id/approve",

        permissionMiddleware(
            "WITHDRAWAL_APPROVE"
        ),

        adminController.withdrawals.approve
    );

    router.post(
        "/withdrawals/:id/reject",

        permissionMiddleware(
            "WITHDRAWAL_REJECT"
        ),

        adminController.withdrawals.reject
    );

    /* ==========================================
       TRANSFERS
    ========================================== */

    router.get(
        "/transfers",

        permissionMiddleware(
            "TRANSFER_VIEW"
        ),

        adminController.transfers.list
    );

    /* ==========================================
       AUDIT
    ========================================== */

    router.get(
        "/audit",

        permissionMiddleware(
            "AUDIT_VIEW"
        ),

        adminController.audit.search
    );

    /* ==========================================
       MONITORING
    ========================================== */

    router.get(
        "/monitoring",

        permissionMiddleware(
            "MONITORING_VIEW"
        ),

        adminController.monitoring.dashboard
    );

    router.get(
        "/monitoring/health",

        permissionMiddleware(
            "MONITORING_VIEW"
        ),

        adminController.monitoring.health
    );

    /* ==========================================
       EMERGENCY
    ========================================== */

    router.post(
        "/emergency/pause",

        permissionMiddleware(
            "NETWORK_PAUSE"
        ),

        adminController.emergency.pause
    );

    router.post(
        "/emergency/resume",

        permissionMiddleware(
            "NETWORK_RESUME"
        ),

        adminController.emergency.resume
    );

    /* ==========================================
       PERMISSIONS
    ========================================== */

    router.post(
        "/permissions/assign",

        permissionMiddleware(
            "ROLE_ASSIGN"
        ),

        adminController.permissions.assign
    );

    router.post(
        "/permissions/revoke",

        permissionMiddleware(
            "ROLE_REVOKE"
        ),

        adminController.permissions.revoke
    );

    return router;

};
