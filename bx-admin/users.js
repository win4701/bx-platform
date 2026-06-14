"use strict";

/* =====================================================
   BXS NETWORK
   USER ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXUserManager {

    constructor() {

        this.users = [];
        this.roles = [];
        this.sessions = [];

    }

    /* =====================================================
       USERS
    ===================================================== */

    async getUsers(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(
            `/api/admin/users?${query}`
        );

        return await response.json();

    }

    async getUser(userId) {

        const response =
        await fetch(
            `/api/admin/users/${userId}`
        );

        return await response.json();

    }

    async createUser(data) {

        return this.request(

            "/api/admin/users/create",

            data

        );

    }

    async updateUser(data) {

        return this.request(

            "/api/admin/users/update",

            data

        );

    }

    async deleteUser(userId) {

        return this.request(

            "/api/admin/users/delete",

            {
                userId
            }

        );

    }

    /* =====================================================
       ACCOUNT STATUS
    ===================================================== */

    async suspendUser({

        userId,
        reason

    }) {

        return this.request(

            "/api/admin/users/suspend",

            {
                userId,
                reason
            }

        );

    }

    async activateUser(userId) {

        return this.request(

            "/api/admin/users/activate",

            {
                userId
            }

        );

    }

    async freezeUser({

        userId,
        reason

    }) {

        return this.request(

            "/api/admin/users/freeze",

            {
                userId,
                reason
            }

        );

    }

    async unfreezeUser(userId) {

        return this.request(

            "/api/admin/users/unfreeze",

            {
                userId
            }

        );

    }

    /* =====================================================
       KYC
    ===================================================== */

    async verifyKYC(userId) {

        return this.request(

            "/api/admin/users/kyc/approve",

            {
                userId
            }

        );

    }

    async rejectKYC({

        userId,
        reason

    }) {

        return this.request(

            "/api/admin/users/kyc/reject",

            {
                userId,
                reason
            }

        );

    }

    async getKYC(userId) {

        const response =
        await fetch(

            `/api/admin/users/${userId}/kyc`

        );

        return await response.json();

    }

    /* =====================================================
       ROLES
    ===================================================== */

    async getRoles() {

        const response =
        await fetch(

            "/api/admin/users/roles"

        );

        return await response.json();

    }

    async assignRole({

        userId,
        role

    }) {

        return this.request(

            "/api/admin/users/roles/assign",

            {
                userId,
                role
            }

        );

    }

    async removeRole({

        userId,
        role

    }) {

        return this.request(

            "/api/admin/users/roles/remove",

            {
                userId,
                role
            }

        );

    }

    /* =====================================================
       PERMISSIONS
    ===================================================== */

    async grantPermission({

        userId,
        permission

    }) {

        return this.request(

            "/api/admin/users/permissions/grant",

            {
                userId,
                permission
            }

        );

    }

    async revokePermission({

        userId,
        permission

    }) {

        return this.request(

            "/api/admin/users/permissions/revoke",

            {
                userId,
                permission
            }

        );

    }

    /* =====================================================
       SESSIONS
    ===================================================== */

    async getSessions(userId) {

        const response =
        await fetch(

            `/api/admin/users/${userId}/sessions`

        );

        return await response.json();

    }

    async revokeSession(sessionId) {

        return this.request(

            "/api/admin/users/sessions/revoke",

            {
                sessionId
            }

        );

    }

    async revokeAllSessions(userId) {

        return this.request(

            "/api/admin/users/sessions/revoke-all",

            {
                userId
            }

        );

    }

    /* =====================================================
       WALLETS
    ===================================================== */

    async getWallets(userId) {

        const response =
        await fetch(

            `/api/admin/users/${userId}/wallets`

        );

        return await response.json();

    }

    async linkWallet({

        userId,
        wallet

    }) {

        return this.request(

            "/api/admin/users/wallets/link",

            {
                userId,
                wallet
            }

        );

    }

    async unlinkWallet({

        userId,
        wallet

    }) {

        return this.request(

            "/api/admin/users/wallets/unlink",

            {
                userId,
                wallet
            }

        );

    }

    /* =====================================================
       SECURITY
    ===================================================== */

    async flagUser({

        userId,
        reason

    }) {

        return this.request(

            "/api/admin/users/security/flag",

            {
                userId,
                reason
            }

        );

    }

    async removeFlag(userId) {

        return this.request(

            "/api/admin/users/security/unflag",

            {
                userId
            }

        );

    }

    async investigateUser(userId) {

        const response =
        await fetch(

            `/api/admin/users/security/${userId}`

        );

        return await response.json();

    }

    /* =====================================================
       ADMIN USERS
    ===================================================== */

    async promoteToAdmin({

        userId,
        role

    }) {

        return this.request(

            "/api/admin/users/admin/promote",

            {
                userId,
                role
            }

        );

    }

    async demoteAdmin(userId) {

        return this.request(

            "/api/admin/users/admin/demote",

            {
                userId
            }

        );

    }

    /* =====================================================
       ANALYTICS
    ===================================================== */

    async statistics() {

        const response =
        await fetch(

            "/api/admin/users/statistics"

        );

        return await response.json();

    }

    async activity(userId) {

        const response =
        await fetch(

            `/api/admin/users/${userId}/activity`

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/users/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/users/search?q=${encodeURIComponent(keyword)}`

        );

        return await response.json();

    }

    /* =====================================================
       CORE REQUEST
    ===================================================== */

    async request(url, payload = {}) {

        const response =
        await fetch(url, {

            method: "POST",

            headers: {
                "Content-Type":
                "application/json"
            },

            body:
            JSON.stringify(payload)

        });

        return await response.json();

    }

}

/* =====================================================
   INSTANCE
===================================================== */

window.BXUserManager =
new BXUserManager();

console.log(
    "BXS User Manager Ready"
);
