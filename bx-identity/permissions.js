"use strict";

/*
====================================================
BXS NETWORK
PERMISSIONS ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class PermissionsManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.permissions =
            new Map();

        this.roles =
            new Map();

        this.metrics = {

            granted: 0,

            revoked: 0,

            roles: 0,

            permissions: 0

        };

        this.initializeRoles();

    }

    /*
    ==========================================
    DEFAULT ROLES
    ==========================================
    */

    initializeRoles() {

        this.roles.set(

            "USER",

            [

                "wallet.read",

                "profile.read"

            ]

        );

        this.roles.set(

            "VALIDATOR",

            [

                "wallet.read",

                "wallet.write",

                "validator.join",

                "validator.vote",

                "validator.produce"

            ]

        );

        this.roles.set(

            "TREASURY",

            [

                "treasury.read",

                "treasury.transfer",

                "treasury.multisig"

            ]

        );

        this.roles.set(

            "BRIDGE",

            [

                "bridge.read",

                "bridge.transfer",

                "bridge.validate"

            ]

        );

        this.roles.set(

            "GOVERNANCE",

            [

                "governance.vote",

                "governance.proposal"

            ]

        );

        this.roles.set(

            "AUDITOR",

            [

                "audit.read",

                "logs.read",

                "security.read"

            ]

        );

        this.roles.set(

            "ADMIN",

            [

                "*"

            ]

        );

        this.metrics.roles =
            this.roles.size;

    }

    /*
    ==========================================
    GRANT ROLE
    ==========================================
    */

    async grant(

        address,

        role

    ) {

        if (

            !this.roles.has(role)

        ) {

            return false;

        }

        let record =

            this.permissions.get(
                address
            );

        if (!record) {

            record = {

                id:
                    crypto.randomUUID(),

                address,

                roles: [],

                permissions:
                    new Set(),

                createdAt:
                    Date.now(),

                updatedAt:
                    Date.now()

            };

        }

        if (

            !record.roles.includes(
                role
            )

        ) {

            record.roles.push(
                role
            );

        }

        for (

            const permission

            of

            this.roles.get(
                role
            )

        ) {

            record.permissions.add(
                permission
            );

        }

        record.updatedAt =
            Date.now();

        this.permissions.set(

            address,

            record

        );

        this.metrics.granted++;

        this.metrics.permissions =
            this.permissions.size;

        await this.persist(
            record
        );

        return true;

    }

    /*
    ==========================================
    REVOKE ROLE
    ==========================================
    */

    async revoke(

        address,

        role

    ) {

        const record =

            this.permissions.get(
                address
            );

        if (!record) {

            return false;

        }

        record.roles =

            record.roles.filter(

                r =>

                    r !== role

            );

        record.permissions =
            new Set();

        for (

            const currentRole

            of

            record.roles

        ) {

            for (

                const permission

                of

                this.roles.get(
                    currentRole
                ) || []

            ) {

                record.permissions.add(
                    permission
                );

            }

        }

        record.updatedAt =
            Date.now();

        this.metrics.revoked++;

        await this.persist(
            record
        );

        return true;

    }

    /*
    ==========================================
    HAS ROLE
    ==========================================
    */

    hasRole(

        address,

        role

    ) {

        const record =

            this.permissions.get(
                address
            );

        if (!record) {

            return false;

        }

        return record.roles.includes(
            role
        );

    }

    /*
    ==========================================
    HAS PERMISSION
    ==========================================
    */

    hasPermission(

        address,

        permission

    ) {

        const record =

            this.permissions.get(
                address
            );

        if (!record) {

            return false;

        }

        return (

            record.permissions.has("*") ||

            record.permissions.has(
                permission
            )

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(address) {

        const record =

            this.permissions.get(
                address
            );

        if (!record) {

            return null;

        }

        return {

            ...record,

            permissions:

                Array.from(

                    record.permissions

                )

        };

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.permissions.values()

        )

        .map(record => ({

            ...record,

            permissions:

                Array.from(

                    record.permissions

                )

        }));

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.list()

            .filter(

                record =>

                    record.address

                        .toLowerCase()

                        .includes(
                            keyword
                        )

            );

    }

    /*
    ==========================================
    REGISTER ROLE
    ==========================================
    */

    registerRole(

        role,

        permissions = []

    ) {

        this.roles.set(

            role,

            permissions

        );

        this.metrics.roles =
            this.roles.size;

        return true;

    }

    /*
    ==========================================
    REMOVE ROLE
    ==========================================
    */

    removeRole(role) {

        return this.roles.delete(
            role
        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(record) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `permission:${record.address}`,

            {

                ...record,

                permissions:

                    Array.from(

                        record.permissions

                    )

            }

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {

            return;
        }

        await this.cache.set(

            "identity.permissions",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            identities:
                this.permissions.size,

            roles:
                this.roles.size,

            granted:
                this.metrics.granted,

            revoked:
                this.metrics.revoked

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            identities:
                this.permissions.size,

            roles:
                this.roles.size,

            timestamp:
                Date.now()

        };

    }

}

module.exports = PermissionsManager;
