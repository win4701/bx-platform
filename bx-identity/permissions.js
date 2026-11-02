
"use strict";

/*
====================================================
BXS NETWORK
PERMISSIONS ENGINE
Version: 4.2.0
====================================================

Features:
- Role-based access control (RBAC)
- Default and custom roles
- Permission inheritance from roles
- Safe role grant and revocation
- Permission recalculation
- Storage persistence
- Cache synchronization
- Defensive data snapshots
- Lifecycle management
- Statistics and health monitoring

Compatibility:
- Preserves original public method names
- Preserves permission:ADDRESS storage key
- Preserves CommonJS export

Security:
- No direct mutation of internal records
- Input validation
- Safe permission recalculation
- Wildcard permission support
====================================================
*/

const crypto = require("crypto");

class PermissionsManagerError extends Error {
    constructor(message, code = "PERMISSIONS_ERROR", details = null) {
        super(message);
        this.name = "PermissionsManagerError";
        this.code = code;
        this.details = details;
    }
}

class PermissionsManager {

    constructor(options = {}) {
        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Permissions options must be an object"
            );
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;

        this.config = {
            ...(options.config || {})
        };

        this.permissions = new Map();
        this.roles = new Map();

        this.metrics = {
            granted: 0,
            revoked: 0,
            roles: 0,
            permissions: 0,
            errors: 0
        };

        this.destroyed = false;

        this.initializeRoles();
    }

    /*
    ==========================================
    LIFECYCLE
    ==========================================
    */

    _assertActive() {
        if (this.destroyed) {
            throw new PermissionsManagerError(
                "Permissions manager has been destroyed",
                "MANAGER_DESTROYED"
            );
        }
    }

    /*
    ==========================================
    VALIDATION
    ==========================================
    */

    _validateString(value, field) {
        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            throw new PermissionsManagerError(
                `${field} must be a non-empty string`,
                "INVALID_INPUT",
                { field }
            );
        }

        return value.trim();
    }

    _validateAddress(address) {
        return this._validateString(
            address,
            "address"
        );
    }

    _validateRole(role) {
        return this._validateString(
            role,
            "role"
        );
    }

    _validatePermission(permission) {
        return this._validateString(
            permission,
            "permission"
        );
    }

    _validatePermissionList(permissions) {
        if (!Array.isArray(permissions)) {
            throw new PermissionsManagerError(
                "Permissions must be an array",
                "INVALID_PERMISSION_LIST"
            );
        }

        const result = [];
        const seen = new Set();

        for (const item of permissions) {
            const permission =
                this._validatePermission(item);

            if (!seen.has(permission)) {
                seen.add(permission);
                result.push(permission);
            }
        }

        return result;
    }

    _validatePlainObject(value, field) {
        if (
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            throw new PermissionsManagerError(
                `${field} must be an object`,
                "INVALID_OBJECT"
            );
        }

        const prototype = Object.getPrototypeOf(value);

        if (
            prototype !== Object.prototype &&
            prototype !== null
        ) {
            throw new PermissionsManagerError(
                `${field} must be a plain object`,
                "INVALID_OBJECT"
            );
        }

        return value;
    }

    /*
    ==========================================
    CLONING AND NORMALIZATION
    ==========================================
    */

    _cloneRecord(record) {
        if (!record) {
            return null;
        }

        return {
            id: record.id,
            address: record.address,
            roles: [...record.roles],
            permissions: Array.from(record.permissions),
            createdAt: record.createdAt,
            updatedAt: record.updatedAt
        };
    }

    _serializeRecord(record) {
        return {
            id: record.id,
            address: record.address,
            roles: [...record.roles],
            permissions: Array.from(record.permissions),
            createdAt: record.createdAt,
            updatedAt: record.updatedAt
        };
    }

    _deserializeRecord(record) {
        this._validatePlainObject(
            record,
            "permission record"
        );

        const address = this._validateAddress(
            record.address
        );

        if (!Array.isArray(record.roles)) {
            throw new PermissionsManagerError(
                "Stored roles must be an array",
                "INVALID_STORED_RECORD"
            );
        }

        const roles = record.roles.map(role =>
            this._validateRole(role)
        );

        const uniqueRoles = [...new Set(roles)];

        const normalized = {
            id:
                typeof record.id === "string" &&
                record.id.length > 0
                    ? record.id
                    : crypto.randomUUID(),

            address,

            roles: uniqueRoles,

            permissions: new Set(),

            createdAt:
                Number.isSafeInteger(record.createdAt)
                    ? record.createdAt
                    : Date.now(),

            updatedAt:
                Number.isSafeInteger(record.updatedAt)
                    ? record.updatedAt
                    : Date.now()
        };

        normalized.permissions =
            this._calculatePermissions(
                normalized.roles
            );

        return normalized;
    }

    /*
    ==========================================
    DEFAULT ROLES
    ==========================================
    */

    initializeRoles() {
        this._assertActive();

        const defaults = {
            USER: [
                "wallet.read",
                "profile.read"
            ],

            VALIDATOR: [
                "wallet.read",
                "wallet.write",
                "validator.join",
                "validator.vote",
                "validator.produce"
            ],

            TREASURY: [
                "treasury.read",
                "treasury.transfer",
                "treasury.multisig"
            ],

            BRIDGE: [
                "bridge.read",
                "bridge.transfer",
                "bridge.validate"
            ],

            GOVERNANCE: [
                "governance.vote",
                "governance.proposal"
            ],

            AUDITOR: [
                "audit.read",
                "logs.read",
                "security.read"
            ],

            ADMIN: [
                "*"
            ]
        };

        for (const [role, permissions] of Object.entries(defaults)) {
            this.roles.set(
                role,
                this._validatePermissionList(permissions)
            );
        }

        this.metrics.roles = this.roles.size;

        return true;
    }

    /*
    ==========================================
    PERMISSION CALCULATION
    ==========================================
    */

    _calculatePermissions(roles) {
        const result = new Set();

        for (const role of roles) {
            const permissions = this.roles.get(role);

            if (!permissions) {
                continue;
            }

            for (const permission of permissions) {
                result.add(permission);
            }
        }

        return result;
    }

    _recalculateRecord(record) {
        record.permissions =
            this._calculatePermissions(record.roles);

        record.updatedAt = Date.now();

        return record;
    }

    /*
    ==========================================
    INTERNAL PERSISTENCE
    ==========================================
    */

    async _persistRecord(record) {
        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.set !== "function") {
            throw new PermissionsManagerError(
                "Storage adapter must implement set()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.set(
            `permission:${record.address}`,
            this._serializeRecord(record)
        );

        this._assertActive();

        return true;
    }

    async _removeStoredRecord(address) {
        if (!this.storage) {
            return false;
        }

        if (typeof this.storage.remove !== "function") {
            throw new PermissionsManagerError(
                "Storage adapter must implement remove()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        await this.storage.remove(
            `permission:${address}`
        );

        this._assertActive();

        return true;
    }

    /*
    ==========================================
    GRANT ROLE
    ==========================================
    */

    async grant(address, role) {
        this._assertActive();

        try {
            address = this._validateAddress(address);
            role = this._validateRole(role);

            if (!this.roles.has(role)) {
                return false;
            }

            const current =
                this.permissions.get(address);

            const next = current
                ? this._cloneRecord(current)
                : {
                    id: crypto.randomUUID(),
                    address,
                    roles: [],
                    permissions: new Set(),
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                };

            if (next.roles.includes(role)) {
                return false;
            }

            next.roles.push(role);

            this._recalculateRecord(next);

            await this._persistRecord(next);

            this._assertActive();

            // Prevent overwriting a concurrently changed record.
            if (
                this.permissions.get(address) !== current
            ) {
                throw new PermissionsManagerError(
                    "Permission record changed during grant",
                    "CONCURRENT_PERMISSION_UPDATE"
                );
            }

            this.permissions.set(address, next);

            this.metrics.granted++;
            this.metrics.permissions =
                this.permissions.size;

            return true;

        } catch (error) {
            this.metrics.errors++;
            throw error;
        }
    }

    /*
    ==========================================
    REVOKE ROLE
    ==========================================
    */

    async revoke(address, role) {
        this._assertActive();

        try {
            address = this._validateAddress(address);
            role = this._validateRole(role);

            const current =
                this.permissions.get(address);

            if (!current) {
                return false;
            }

            if (!current.roles.includes(role)) {
                return false;
            }

            const next = this._cloneRecord(current);

            next.roles = next.roles.filter(
                item => item !== role
            );

            this._recalculateRecord(next);

            await this._persistRecord(next);

            this._assertActive();

            if (
                this.permissions.get(address) !== current
            ) {
                throw new PermissionsManagerError(
                    "Permission record changed during revocation",
                    "CONCURRENT_PERMISSION_UPDATE"
                );
            }

            if (next.roles.length === 0) {
                this.permissions.delete(address);
            } else {
                this.permissions.set(address, next);
            }

            this.metrics.revoked++;
            this.metrics.permissions =
                this.permissions.size;

            return true;

        } catch (error) {
            this.metrics.errors++;
            throw error;
        }
    }

    /*
    ==========================================
    HAS ROLE
    ==========================================
    */

    hasRole(address, role) {
        this._assertActive();

        address = this._validateAddress(address);
        role = this._validateRole(role);

        const record =
            this.permissions.get(address);

        if (!record) {
            return false;
        }

        return record.roles.includes(role);
    }

    /*
    ==========================================
    HAS PERMISSION
    ==========================================
    */

    hasPermission(address, permission) {
        this._assertActive();

        address = this._validateAddress(address);

        permission = this._validatePermission(
            permission
        );

        const record =
            this.permissions.get(address);

        if (!record) {
            return false;
        }

        return (
            record.permissions.has("*") ||
            record.permissions.has(permission)
        );
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(address) {
        this._assertActive();

        address = this._validateAddress(address);

        const record =
            this.permissions.get(address);

        if (!record) {
            return null;
        }

        return this._cloneRecord(record);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {
        this._assertActive();

        return Array.from(
            this.permissions.values()
        ).map(record =>
            this._cloneRecord(record)
        );
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {
        this._assertActive();

        keyword = this._validateString(
            keyword,
            "keyword"
        ).toLowerCase();

        return this.list().filter(record =>
            record.address.toLowerCase().includes(keyword)
        );
    }

    /*
    ==========================================
    REGISTER ROLE
    ==========================================
    */

    registerRole(role, permissions = []) {
        this._assertActive();

        role = this._validateRole(role);

        const validatedPermissions =
            this._validatePermissionList(permissions);

        const previous =
            this.roles.get(role);

        this.roles.set(
            role,
            validatedPermissions
        );

        try {
            // Update permissions of identities using this role.
            for (const record of this.permissions.values()) {
                if (record.roles.includes(role)) {
                    this._recalculateRecord(record);
                }
            }

            this.metrics.roles = this.roles.size;

            return true;

        } catch (error) {
            if (previous) {
                this.roles.set(role, previous);
            } else {
                this.roles.delete(role);
            }

            this._rebuildAllPermissions();

            this.metrics.errors++;

            throw error;
        }
    }

    /*
    ==========================================
    REMOVE ROLE
    ==========================================
    */

    removeRole(role) {
        this._assertActive();

        role = this._validateRole(role);

        if (!this.roles.has(role)) {
            return false;
        }

        this.roles.delete(role);

        for (const record of this.permissions.values()) {
            if (record.roles.includes(role)) {
                record.roles = record.roles.filter(
                    item => item !== role
                );

                this._recalculateRecord(record);
            }
        }

        // Remove identities that no longer have any roles.
        for (const [address, record] of this.permissions) {
            if (record.roles.length === 0) {
                this.permissions.delete(address);
            }
        }

        this.metrics.roles = this.roles.size;
        this.metrics.permissions =
            this.permissions.size;

        return true;
    }

    /*
    ==========================================
    REBUILD PERMISSIONS
    ==========================================
    */

    _rebuildAllPermissions() {
        for (const record of this.permissions.values()) {
            this._recalculateRecord(record);
        }
    }

    /*
    ==========================================
    STORAGE API
    ==========================================
    */

    async persist(record) {
        this._assertActive();

        this._validatePlainObject(
            record,
            "record"
        );

        const normalized =
            this._deserializeRecord(record);

        return this._persistRecord(normalized);
    }

    /*
    ==========================================
    RESTORE FROM STORAGE
    ==========================================
    */

    async load(addresses = []) {
        this._assertActive();

        if (!this.storage) {
            return 0;
        }

        if (typeof this.storage.get !== "function") {
            throw new PermissionsManagerError(
                "Storage adapter must implement get()",
                "INVALID_STORAGE_ADAPTER"
            );
        }

        if (!Array.isArray(addresses)) {
            throw new PermissionsManagerError(
                "addresses must be an array",
                "INVALID_ADDRESS_LIST"
            );
        }

        let loaded = 0;

        for (const value of addresses) {
            const address = this._validateAddress(value);

            const stored = await this.storage.get(
                `permission:${address}`
            );

            this._assertActive();

            if (!stored) {
                continue;
            }

            const record =
                this._deserializeRecord(stored);

            if (record.address !== address) {
                throw new PermissionsManagerError(
                    "Stored permission address mismatch",
                    "STORAGE_ADDRESS_MISMATCH"
                );
            }

            this.permissions.set(address, record);

            loaded++;
        }

        this.metrics.permissions =
            this.permissions.size;

        return loaded;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {
        this._assertActive();

        if (!this.cache) {
            return false;
        }

        if (typeof this.cache.set !== "function") {
            throw new PermissionsManagerError(
                "Cache adapter must implement set()",
                "INVALID_CACHE_ADAPTER"
            );
        }

        await this.cache.set(
            "identity.permissions",
            this.list()
        );

        this._assertActive();

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        this._assertActive();

        return {
            identities: this.permissions.size,
            roles: this.roles.size,
            granted: this.metrics.granted,
            revoked: this.metrics.revoked,
            errors: this.metrics.errors
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            module: "identity.permissions",
            version: "4.2.0",
            online: !this.destroyed,
            healthy: !this.destroyed,
            identities: this.permissions.size,
            roles: this.roles.size,
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy() {
        if (this.destroyed) {
            return true;
        }

        this.permissions.clear();
        this.roles.clear();

        this.storage = null;
        this.cache = null;

        this.metrics.permissions = 0;
        this.metrics.roles = 0;

        this.destroyed = true;

        return true;
    }

}

/*
====================================================
EXPORTS
====================================================
*/

PermissionsManager.PermissionsManagerError =
    PermissionsManagerError;

PermissionsManager.VERSION = "4.2.0";

module.exports = PermissionsManager;
