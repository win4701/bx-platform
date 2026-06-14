"use strict";

/* =====================================================
   BXS NETWORK
   PERMISSION ADMIN MANAGER
   Version: 1.0.0
===================================================== */

class BXPermissionManager {

    constructor() {

        this.roles = [];
        this.permissions = [];
        this.policies = [];

    }

    /* =====================================================
       ROLES
    ===================================================== */

    async getRoles() {

        const response =
        await fetch(
            "/api/admin/permissions/roles"
        );

        return await response.json();

    }

    async getRole(roleId) {

        const response =
        await fetch(
            `/api/admin/permissions/roles/${roleId}`
        );

        return await response.json();

    }

    async createRole({

        name,
        description

    }) {

        return this.request(

            "/api/admin/permissions/roles/create",

            {
                name,
                description
            }

        );

    }

    async updateRole(data) {

        return this.request(

            "/api/admin/permissions/roles/update",

            data

        );

    }

    async deleteRole(roleId) {

        return this.request(

            "/api/admin/permissions/roles/delete",

            {
                roleId
            }

        );

    }

    /* =====================================================
       PERMISSIONS
    ===================================================== */

    async getPermissions() {

        const response =
        await fetch(
            "/api/admin/permissions/list"
        );

        return await response.json();

    }

    async createPermission({

        key,
        description

    }) {

        return this.request(

            "/api/admin/permissions/create",

            {
                key,
                description
            }

        );

    }

    async deletePermission(permissionId) {

        return this.request(

            "/api/admin/permissions/delete",

            {
                permissionId
            }

        );

    }

    /* =====================================================
       ROLE PERMISSIONS
    ===================================================== */

    async assignPermission({

        roleId,
        permission

    }) {

        return this.request(

            "/api/admin/permissions/assign",

            {
                roleId,
                permission
            }

        );

    }

    async revokePermission({

        roleId,
        permission

    }) {

        return this.request(

            "/api/admin/permissions/revoke",

            {
                roleId,
                permission
            }

        );

    }

    async getRolePermissions(roleId) {

        const response =
        await fetch(

            `/api/admin/permissions/role/${roleId}`

        );

        return await response.json();

    }

    /* =====================================================
       USER PERMISSIONS
    ===================================================== */

    async assignUserRole({

        userId,
        role

    }) {

        return this.request(

            "/api/admin/permissions/users/assign-role",

            {
                userId,
                role
            }

        );

    }

    async removeUserRole({

        userId,
        role

    }) {

        return this.request(

            "/api/admin/permissions/users/remove-role",

            {
                userId,
                role
            }

        );

    }

    async getUserPermissions(userId) {

        const response =
        await fetch(

            `/api/admin/permissions/users/${userId}`

        );

        return await response.json();

    }

    /* =====================================================
       MODULE ACCESS
    ===================================================== */

    async allowModule({

        role,
        module

    }) {

        return this.request(

            "/api/admin/permissions/modules/allow",

            {
                role,
                module
            }

        );

    }

    async denyModule({

        role,
        module

    }) {

        return this.request(

            "/api/admin/permissions/modules/deny",

            {
                role,
                module
            }

        );

    }

    /* =====================================================
       TREASURY AUTHORITY
    ===================================================== */

    async treasuryAuthority({

        role,
        enabled

    }) {

        return this.request(

            "/api/admin/permissions/treasury",

            {
                role,
                enabled
            }

        );

    }

    /* =====================================================
       VALIDATOR AUTHORITY
    ===================================================== */

    async validatorAuthority({

        role,
        enabled

    }) {

        return this.request(

            "/api/admin/permissions/validator",

            {
                role,
                enabled
            }

        );

    }

    /* =====================================================
       BRIDGE AUTHORITY
    ===================================================== */

    async bridgeAuthority({

        role,
        enabled

    }) {

        return this.request(

            "/api/admin/permissions/bridge",

            {
                role,
                enabled
            }

        );

    }

    /* =====================================================
       ASSET AUTHORITY
    ===================================================== */

    async assetAuthority({

        role,
        enabled

    }) {

        return this.request(

            "/api/admin/permissions/assets",

            {
                role,
                enabled
            }

        );

    }

    /* =====================================================
       EMERGENCY AUTHORITY
    ===================================================== */

    async emergencyAuthority({

        role,
        enabled

    }) {

        return this.request(

            "/api/admin/permissions/emergency",

            {
                role,
                enabled
            }

        );

    }

    /* =====================================================
       ROOT CONTROL
    ===================================================== */

    async lockRole(roleId) {

        return this.request(

            "/api/admin/permissions/roles/lock",

            {
                roleId
            }

        );

    }

    async unlockRole(roleId) {

        return this.request(

            "/api/admin/permissions/roles/unlock",

            {
                roleId
            }

        );

    }

    async cloneRole(roleId) {

        return this.request(

            "/api/admin/permissions/roles/clone",

            {
                roleId
            }

        );

    }

    /* =====================================================
       POLICY ENGINE
    ===================================================== */

    async createPolicy(data) {

        return this.request(

            "/api/admin/permissions/policies/create",

            data

        );

    }

    async updatePolicy(data) {

        return this.request(

            "/api/admin/permissions/policies/update",

            data

        );

    }

    async deletePolicy(policyId) {

        return this.request(

            "/api/admin/permissions/policies/delete",

            {
                policyId
            }

        );

    }

    async getPolicies() {

        const response =
        await fetch(

            "/api/admin/permissions/policies"

        );

        return await response.json();

    }

    /* =====================================================
       AUDIT
    ===================================================== */

    async auditLog(filters = {}) {

        const query =
        new URLSearchParams(filters);

        const response =
        await fetch(

            `/api/admin/permissions/audit?${query}`

        );

        return await response.json();

    }

    /* =====================================================
       REPORTS
    ===================================================== */

    async exportReport(filters = {}) {

        return this.request(

            "/api/admin/permissions/report",

            filters

        );

    }

    /* =====================================================
       SEARCH
    ===================================================== */

    async search(keyword) {

        const response =
        await fetch(

            `/api/admin/permissions/search?q=${encodeURIComponent(keyword)}`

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
   GLOBAL INSTANCE
===================================================== */

window.BXPermissionManager =
new BXPermissionManager();

console.log(
    "BXS Permission Manager Ready"
);
