"use strict";

/*
=====================================================
BXS NETWORK
ROOT ADMIN AUTHORITY ENGINE
Version: 3.0.0
=====================================================
*/

const EventEmitter = require("events");

class BXAdmin extends EventEmitter {

    constructor(deps = {}) {

        super();

        this.audit = deps.audit;
        this.permissions = deps.permissions;

        this.modules = {

            treasury: deps.treasury,
            bridge: deps.bridge,
            assets: deps.assets,
            validators: deps.validators,
            governance: deps.governance,
            monitoring: deps.monitoring,
            users: deps.users,
            emergency: deps.emergency,
            wallets: deps.wallets

        };

        this.activeSessions = new Map();

    }

    /* ==========================================
       ROOT AUTH
    ========================================== */

    async authorize(admin, permission) {

        if (!admin)
            throw new Error("Admin required");

        if (admin.role === "ROOT_ADMIN")
            return true;

        const allowed =
            await this.permissions.has(
                admin.id,
                permission
            );

        if (!allowed)
            throw new Error(
                "Permission denied"
            );

        return true;

    }

    /* ==========================================
       TREASURY
    ========================================== */

    async treasuryTransfer(
        admin,
        payload
    ) {

        await this.authorize(
            admin,
            "TREASURY_TRANSFER"
        );

        const result =
            await this.modules
                .treasury
                .transfer(payload);

        await this.log(
            admin,
            "TREASURY_TRANSFER",
            payload
        );

        return result;

    }

    /* ==========================================
       ASSETS
    ========================================== */

    async mintAsset(
        admin,
        payload
    ) {

        await this.authorize(
            admin,
            "ASSET_MINT"
        );

        const result =
            await this.modules
                .assets
                .mint(payload);

        await this.log(
            admin,
            "ASSET_MINT",
            payload
        );

        return result;

    }

    async burnAsset(
        admin,
        payload
    ) {

        await this.authorize(
            admin,
            "ASSET_BURN"
        );

        const result =
            await this.modules
                .assets
                .burn(payload);

        await this.log(
            admin,
            "ASSET_BURN",
            payload
        );

        return result;

    }

    async freezeAsset(
        admin,
        payload
    ) {

        await this.authorize(
            admin,
            "ASSET_FREEZE"
        );

        return this.modules
            .assets
            .freeze(payload);

    }

    /* ==========================================
       WALLETS
    ========================================== */

    async freezeWallet(
        admin,
        address
    ) {

        await this.authorize(
            admin,
            "WALLET_FREEZE"
        );

        return this.modules
            .wallets
            .freeze(address);

    }

    async unfreezeWallet(
        admin,
        address
    ) {

        await this.authorize(
            admin,
            "WALLET_UNFREEZE"
        );

        return this.modules
            .wallets
            .unfreeze(address);

    }

    /* ==========================================
       BRIDGE
    ========================================== */

    async bridgeTransfer(
        admin,
        payload
    ) {

        await this.authorize(
            admin,
            "BRIDGE_TRANSFER"
        );

        return this.modules
            .bridge
            .transfer(payload);

    }

    async pauseBridge(admin) {

        await this.authorize(
            admin,
            "BRIDGE_PAUSE"
        );

        return this.modules
            .bridge
            .pause();

    }

    async resumeBridge(admin) {

        await this.authorize(
            admin,
            "BRIDGE_RESUME"
        );

        return this.modules
            .bridge
            .resume();

    }

    /* ==========================================
       VALIDATORS
    ========================================== */

    async addValidator(
        admin,
        validator
    ) {

        await this.authorize(
            admin,
            "VALIDATOR_ADD"
        );

        return this.modules
            .validators
            .add(validator);

    }

    async removeValidator(
        admin,
        validatorId
    ) {

        await this.authorize(
            admin,
            "VALIDATOR_REMOVE"
        );

        return this.modules
            .validators
            .remove(validatorId);

    }

    async slashValidator(
        admin,
        validatorId
    ) {

        await this.authorize(
            admin,
            "VALIDATOR_SLASH"
        );

        return this.modules
            .validators
            .slash(validatorId);

    }

    /* ==========================================
       USERS
    ========================================== */

    async freezeUser(
        admin,
        userId
    ) {

        await this.authorize(
            admin,
            "USER_FREEZE"
        );

        return this.modules
            .users
            .freeze(userId);

    }

    async deleteUser(
        admin,
        userId
    ) {

        await this.authorize(
            admin,
            "USER_DELETE"
        );

        return this.modules
            .users
            .delete(userId);

    }

    /* ==========================================
       GOVERNANCE
    ========================================== */

    async createProposal(
        admin,
        proposal
    ) {

        await this.authorize(
            admin,
            "GOVERNANCE_CREATE"
        );

        return this.modules
            .governance
            .createProposal(
                proposal
            );

    }

    async executeProposal(
        admin,
        proposalId
    ) {

        await this.authorize(
            admin,
            "GOVERNANCE_EXECUTE"
        );

        return this.modules
            .governance
            .executeProposal(
                proposalId
            );

    }

    /* ==========================================
       NETWORK
    ========================================== */

    async pauseNetwork(admin) {

        await this.authorize(
            admin,
            "NETWORK_PAUSE"
        );

        return this.modules
            .emergency
            .pauseNetwork();

    }

    async resumeNetwork(admin) {

        await this.authorize(
            admin,
            "NETWORK_RESUME"
        );

        return this.modules
            .emergency
            .resumeNetwork();

    }

    /* ==========================================
       MONITORING
    ========================================== */

    async dashboard() {

        return {

            network:
                await this.modules
                    .monitoring
                    .networkStatus(),

            validators:
                await this.modules
                    .validators
                    .statistics(),

            treasury:
                await this.modules
                    .treasury
                    .statistics(),

            bridge:
                await this.modules
                    .bridge
                    .statistics()

        };

    }

    /* ==========================================
       PERMISSIONS
    ========================================== */

    async assignRole(
        admin,
        userId,
        role
    ) {

        await this.authorize(
            admin,
            "ROLE_ASSIGN"
        );

        return this.permissions
            .assignRole(
                userId,
                role
            );

    }

    async revokeRole(
        admin,
        userId
    ) {

        await this.authorize(
            admin,
            "ROLE_REVOKE"
        );

        return this.permissions
            .revokeRole(
                userId
            );

    }

    /* ==========================================
       AUDIT
    ========================================== */

    async log(
        admin,
        action,
        payload
    ) {

        if (!this.audit)
            return;

        await this.audit.log({

            actor:
                admin.id,

            role:
                admin.role,

            action,

            payload,

            timestamp:
                Date.now()

        });

    }

    /* ==========================================
       SYSTEM
    ========================================== */

    health() {

        return {

            online: true,

            modules:
                Object.keys(
                    this.modules
                ),

            sessions:
                this.activeSessions.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = BXAdmin;
