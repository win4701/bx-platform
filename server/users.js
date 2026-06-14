"use strict";

/*
=====================================================
BXS NETWORK
USER MANAGEMENT ENGINE
Version: 3.0.0
=====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class BXUsers extends EventEmitter {

    constructor(deps = {}) {

        super();

        this.db = deps.db;
        this.audit = deps.audit;

    }

    /* ==========================================
       CREATE USER
    ========================================== */

    async create(userData = {}) {

        const user = {

            id:
                crypto.randomUUID(),

            username:
                userData.username,

            email:
                userData.email,

            phone:
                userData.phone || null,

            role:
                userData.role || "USER",

            status:
                "ACTIVE",

            kycStatus:
                "PENDING",

            riskScore:
                0,

            wallets: [],

            metadata: {},

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        await this.db.users.insert(user);

        await this.auditLog(
            "USER_CREATED",
            user.id
        );

        return user;

    }

    /* ==========================================
       GET USER
    ========================================== */

    async get(userId) {

        return this.db.users.findOne({
            id: userId
        });

    }

    /* ==========================================
       UPDATE USER
    ========================================== */

    async update(userId, data = {}) {

        data.updatedAt =
            Date.now();

        await this.db.users.update(
            { id: userId },
            data
        );

        await this.auditLog(
            "USER_UPDATED",
            userId
        );

        return this.get(userId);

    }

    /* ==========================================
       DELETE USER
    ========================================== */

    async delete(userId) {

        await this.db.users.delete({
            id: userId
        });

        await this.auditLog(
            "USER_DELETED",
            userId
        );

        return true;

    }

    /* ==========================================
       FREEZE USER
    ========================================== */

    async freeze(userId) {

        return this.update(
            userId,
            {
                status:
                    "FROZEN"
            }
        );

    }

    async unfreeze(userId) {

        return this.update(
            userId,
            {
                status:
                    "ACTIVE"
            }
        );

    }

    /* ==========================================
       BAN USER
    ========================================== */

    async ban(userId, reason = "") {

        return this.update(
            userId,
            {
                status:
                    "BANNED",

                banReason:
                    reason
            }
        );

    }

    async unban(userId) {

        return this.update(
            userId,
            {
                status:
                    "ACTIVE",

                banReason:
                    null
            }
        );

    }

    /* ==========================================
       KYC
    ========================================== */

    async approveKYC(userId) {

        return this.update(
            userId,
            {
                kycStatus:
                    "APPROVED"
            }
        );

    }

    async rejectKYC(
        userId,
        reason = ""
    ) {

        return this.update(
            userId,
            {
                kycStatus:
                    "REJECTED",

                kycReason:
                    reason
            }
        );

    }

    /* ==========================================
       WALLETS
    ========================================== */

    async addWallet(
        userId,
        wallet
    ) {

        const user =
            await this.get(
                userId
            );

        user.wallets.push(
            wallet
        );

        return this.update(
            userId,
            {
                wallets:
                    user.wallets
            }
        );

    }

    async removeWallet(
        userId,
        address
    ) {

        const user =
            await this.get(
                userId
            );

        const wallets =

            user.wallets.filter(

                w =>
                    w.address !==
                    address

            );

        return this.update(
            userId,
            { wallets }
        );

    }

    /* ==========================================
       ROLES
    ========================================== */

    async assignRole(
        userId,
        role
    ) {

        return this.update(
            userId,
            { role }
        );

    }

    /* ==========================================
       SECURITY
    ========================================== */

    async setRiskScore(
        userId,
        score
    ) {

        return this.update(
            userId,
            {
                riskScore:
                    score
            }
        );

    }

    async addSecurityFlag(
        userId,
        flag
    ) {

        const user =
            await this.get(
                userId
            );

        const flags =

            user.securityFlags || [];

        flags.push(flag);

        return this.update(
            userId,
            {
                securityFlags:
                    flags
            }
        );

    }

    /* ==========================================
       SEARCH
    ========================================== */

    async search(filters = {}) {

        return this.db.users.find(
            filters
        );

    }

    /* ==========================================
       STATS
    ========================================== */

    async statistics() {

        const users =
            await this.db.users.find(
                {}
            );

        return {

            total:
                users.length,

            active:
                users.filter(

                    u =>
                        u.status ===
                        "ACTIVE"

                ).length,

            frozen:
                users.filter(

                    u =>
                        u.status ===
                        "FROZEN"

                ).length,

            banned:
                users.filter(

                    u =>
                        u.status ===
                        "BANNED"

                ).length

        };

    }

    /* ==========================================
       AUDIT
    ========================================== */

    async auditLog(
        action,
        userId
    ) {

        if (!this.audit)
            return;

        await this.audit.log({

            action,
            userId,
            timestamp:
                Date.now()

        });

    }

}

module.exports = BXUsers;
