"use strict";

/*
=====================================================
BXS NETWORK
PERMISSIONS ENGINE
Version: 3.0.0
=====================================================
*/

const EventEmitter = require("events");

class BXPermissions extends EventEmitter {

    constructor() {

        super();

        this.roles = new Map();

        this.users = new Map();

        this.permissions = new Set();

        this.initialize();

    }

    /*
    =========================================
    DEFAULT ROLES
    =========================================
    */

    initialize() {

        this.registerRole(
            "ROOT_ADMIN",
            ["*"]
        );

        this.registerRole(
            "NETWORK_ADMIN",
            [

                "NETWORK_VIEW",
                "NETWORK_PAUSE",
                "NETWORK_RESUME",

                "VALIDATOR_VIEW",
                "VALIDATOR_MANAGE",

                "MONITORING_VIEW"

            ]
        );

        this.registerRole(
            "TREASURY_ADMIN",
            [

                "TREASURY_VIEW",
                "TREASURY_TRANSFER",
                "TREASURY_APPROVAL"

            ]
        );

        this.registerRole(
            "BRIDGE_ADMIN",
            [

                "BRIDGE_VIEW",
                "BRIDGE_TRANSFER",
                "BRIDGE_RECOVERY"

            ]
        );

        this.registerRole(
            "AUDITOR",
            [

                "AUDIT_VIEW",
                "MONITORING_VIEW"

            ]
        );

        this.registerRole(
            "VALIDATOR",
            [

                "VALIDATOR_VIEW",
                "VALIDATOR_VOTE"

            ]
        );

        this.registerRole(
            "USER",
            [

                "WALLET_VIEW",
                "WALLET_TRANSFER"

            ]
        );

    }

    /*
    =========================================
    ROLES
    =========================================
    */

    registerRole(
        role,
        permissions = []
    ) {

        this.roles.set(
            role,
            new Set(
                permissions
            )
        );

    }

    getRole(role) {

        return this.roles.get(role);

    }

    listRoles() {

        return [

            ...this.roles.keys()

        ];

    }

    /*
    =========================================
    USERS
    =========================================
    */

    assignRole(
        userId,
        role
    ) {

        if (

            !this.roles.has(role)

        ) {

            throw new Error(
                "Role not found"
            );

        }

        const user =

            this.users.get(userId) ||

            {

                roles: [],
                permissions: []

            };

        if (

            !user.roles.includes(role)

        ) {

            user.roles.push(role);

        }

        this.users.set(
            userId,
            user
        );

        return true;

    }

    revokeRole(
        userId,
        role
    ) {

        const user =
            this.users.get(userId);

        if (!user)
            return false;

        user.roles =
            user.roles.filter(

                r => r !== role

            );

        return true;

    }

    /*
    =========================================
    PERMISSIONS
    =========================================
    */

    grantPermission(
        userId,
        permission
    ) {

        const user =

            this.users.get(userId) ||

            {

                roles: [],
                permissions: []

            };

        if (

            !user.permissions.includes(
                permission
            )

        ) {

            user.permissions.push(
                permission
            );

        }

        this.users.set(
            userId,
            user
        );

    }

    revokePermission(
        userId,
        permission
    ) {

        const user =
            this.users.get(userId);

        if (!user)
            return false;

        user.permissions =

            user.permissions.filter(

                p =>
                    p !== permission

            );

        return true;

    }

    /*
    =========================================
    CHECK ACCESS
    =========================================
    */

    has(
        userId,
        permission
    ) {

        const user =
            this.users.get(userId);

        if (!user)
            return false;

        for (

            const role of user.roles

        ) {

            const rolePermissions =

                this.roles.get(role);

            if (

                rolePermissions?.has("*")

            ) {

                return true;

            }

            if (

                rolePermissions?.has(
                    permission
                )

            ) {

                return true;

            }

        }

        return user.permissions.includes(
            permission
        );

    }

    /*
    =========================================
    BULK CHECK
    =========================================
    */

    hasAll(
        userId,
        permissions = []
    ) {

        return permissions.every(

            permission =>

                this.has(
                    userId,
                    permission
                )

        );

    }

    hasAny(
        userId,
        permissions = []
    ) {

        return permissions.some(

            permission =>

                this.has(
                    userId,
                    permission
                )

        );

    }

    /*
    =========================================
    EMERGENCY
    =========================================
    */

    emergencyOverride(
        userId
    ) {

        const user =
            this.users.get(userId);

        if (!user)
            return false;

        return user.roles.includes(
            "ROOT_ADMIN"
        );

    }

    /*
    =========================================
    USER INFO
    =========================================
    */

    getUserPermissions(
        userId
    ) {

        const user =
            this.users.get(userId);

        if (!user)
            return [];

        const permissions =
            new Set();

        for (

            const role of user.roles

        ) {

            const rolePermissions =

                this.roles.get(role);

            if (
                rolePermissions
            ) {

                rolePermissions.forEach(

                    permission =>

                        permissions.add(
                            permission
                        )

                );

            }

        }

        user.permissions.forEach(

            permission =>

                permissions.add(
                    permission
                )

        );

        return [

            ...permissions

        ];

    }

    /*
    =========================================
    EXPORT
    =========================================
    */

    export() {

        return {

            roles:
                this.listRoles(),

            users:
                this.users.size

        };

    }

    /*
    =========================================
    STATS
    =========================================
    */

    statistics() {

        return {

            roles:
                this.roles.size,

            users:
                this.users.size

        };

    }

}

module.exports =
    new BXPermissions();
