
"use strict";

/*
====================================================
BXS NETWORK
IDENTITY PROFILE ENGINE
Version: 4.2.0
====================================================

Features:
- Validated profile creation and updates
- Defensive data cloning
- Unique address and username indexes
- Persistence-first mutations
- Safe profile search and listing
- Verified and disabled profile management
- Cache warming
- Statistics and health checks
- Lifecycle management

Important:
- verify() changes a local verification flag only.
- It does NOT verify a cryptographic signature,
  DID ownership, or blockchain proof.
- Storage adapter methods are not assumed beyond
  set(), and delete() when explicitly available.
====================================================
*/

const crypto = require("crypto");

class ProfileManagerError extends Error {
    constructor(code, message = code, details = null) {
        super(message);
        this.name = "ProfileManagerError";
        this.code = code;
        this.details = details;
    }
}

class ProfileManager {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new ProfileManagerError(
                "INVALID_OPTIONS"
            );
        }

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.profiles = new Map();
        this.byAddress = new Map();
        this.byUsername = new Map();

        this.metrics = {
            created: 0,
            updated: 0,
            verified: 0,
            disabled: 0,
            deleted: 0,
            failed: 0
        };

        this.destroyed = false;
        this.pending = new Map();

        this.limits = {
            address: 256,
            username: 64,
            displayName: 120,
            bio: 2000,
            avatar: 2048,
            website: 2048,
            email: 320,
            location: 160
        };
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    _assertActive() {
        if (this.destroyed) {
            throw new ProfileManagerError(
                "MANAGER_DESTROYED"
            );
        }
    }

    _fail(code, details = null) {
        this.metrics.failed++;

        throw new ProfileManagerError(
            code,
            code,
            details
        );
    }

    _clone(value) {

        if (value === undefined) {
            return undefined;
        }

        try {
            return structuredClone(value);
        } catch (error) {
            throw new ProfileManagerError(
                "UNCLONEABLE_DATA",
                "Profile data cannot be safely cloned."
            );
        }
    }

    _public(record) {
        return record ? this._clone(record) : null;
    }

    _normalizeString(value, field, maxLength, options = {}) {

        if (value === null && options.nullable) {
            return null;
        }

        if (typeof value !== "string") {
            this._fail("INVALID_" + field.toUpperCase());
        }

        const normalized = value.trim();

        if (
            options.required &&
            normalized.length === 0
        ) {
            this._fail(field.toUpperCase() + "_REQUIRED");
        }

        if (normalized.length > maxLength) {
            this._fail(field.toUpperCase() + "_TOO_LONG");
        }

        return normalized;
    }

    _validateAddress(address) {

        const value = this._normalizeString(
            address,
            "address",
            this.limits.address,
            { required: true }
        );

        /*
         * BXS wallet address format is not fully specified
         * here. Do not infer validity from a prefix alone.
         */
        return value;
    }

    _normalizeUsername(username) {

        if (
            username === null ||
            username === undefined ||
            username === ""
        ) {
            return null;
        }

        const value = this._normalizeString(
            username,
            "username",
            this.limits.username
        );

        if (!/^[a-zA-Z0-9_.-]+$/.test(value)) {
            this._fail("INVALID_USERNAME");
        }

        return value;
    }

    _usernameKey(username) {
        return username
            ? username.toLowerCase()
            : null;
    }

    _validateObject(value, field) {

        if (
            value === null ||
            typeof value !== "object" ||
            Array.isArray(value)
        ) {
            this._fail("INVALID_" + field.toUpperCase());
        }

        const cloned = this._clone(value);

        for (const key of Object.keys(cloned)) {
            if (
                key === "__proto__" ||
                key === "prototype" ||
                key === "constructor"
            ) {
                this._fail("UNSAFE_OBJECT_KEY");
            }
        }

        return cloned;
    }

    _validateProfileInput(profile = {}) {

        if (
            !profile ||
            typeof profile !== "object" ||
            Array.isArray(profile)
        ) {
            this._fail("INVALID_PROFILE");
        }

        const result = {};

        if (profile.address !== undefined) {
            result.address =
                this._validateAddress(profile.address);
        }

        if (profile.did !== undefined) {
            result.did = this._normalizeString(
                profile.did,
                "did",
                512,
                { required: true }
            );
        }

        if (profile.username !== undefined) {
            result.username =
                this._normalizeUsername(profile.username);
        }

        const stringFields = [
            "displayName",
            "bio",
            "avatar",
            "website",
            "email",
            "location"
        ];

        for (const field of stringFields) {

            if (profile[field] === undefined) {
                continue;
            }

            const limit =
                this.limits[field] || 2048;

            result[field] =
                this._normalizeString(
                    profile[field],
                    field,
                    limit
                );
        }

        if (profile.social !== undefined) {
            result.social =
                this._validateObject(
                    profile.social,
                    "social"
                );
        }

        if (profile.metadata !== undefined) {
            result.metadata =
                this._validateObject(
                    profile.metadata,
                    "metadata"
                );
        }

        return result;
    }

    _assertUniqueAddress(address, currentId = null) {

        const existingId =
            this.byAddress.get(address);

        if (
            existingId &&
            existingId !== currentId
        ) {
            this._fail("PROFILE_EXISTS");
        }
    }

    _assertUniqueUsername(username, currentId = null) {

        const key = this._usernameKey(username);

        if (!key) {
            return;
        }

        const existingId =
            this.byUsername.get(key);

        if (
            existingId &&
            existingId !== currentId
        ) {
            this._fail("USERNAME_EXISTS");
        }
    }

    _assertNotPending(id) {

        if (this.pending.has(id)) {
            this._fail("PROFILE_OPERATION_PENDING");
        }
    }

    async _persist(record) {

        if (!this.storage) {
            return;
        }

        if (typeof this.storage.set !== "function") {
            this._fail("INVALID_STORAGE_ADAPTER");
        }

        await this.storage.set(
            `profile:${record.id}`,
            this._clone(record)
        );
    }

    async _deletePersisted(id) {

        if (!this.storage) {
            return;
        }

        if (typeof this.storage.delete !== "function") {
            this._fail("STORAGE_DELETE_UNSUPPORTED");
        }

        await this.storage.delete(
            `profile:${id}`
        );
    }

    _commit(record, previous = null) {

        if (previous) {

            if (previous.address !== record.address) {
                this.byAddress.delete(previous.address);
            }

            if (previous.username) {
                this.byUsername.delete(
                    this._usernameKey(previous.username)
                );
            }
        }

        this.profiles.set(
            record.id,
            this._clone(record)
        );

        this.byAddress.set(
            record.address,
            record.id
        );

        if (record.username) {
            this.byUsername.set(
                this._usernameKey(record.username),
                record.id
            );
        }
    }

    _removeIndexes(record) {

        this.byAddress.delete(record.address);

        if (record.username) {
            this.byUsername.delete(
                this._usernameKey(record.username)
            );
        }
    }

    _requireProfile(id) {

        if (
            typeof id !== "string" ||
            !id.trim()
        ) {
            this._fail("INVALID_PROFILE_ID");
        }

        const profile = this.profiles.get(id);

        if (!profile) {
            return null;
        }

        return profile;
    }

    /*
    ==========================================
    CREATE PROFILE
    ==========================================
    */

    async create(profile = {}) {

        this._assertActive();

        const input =
            this._validateProfileInput(profile);

        if (!input.address) {
            this._fail("ADDRESS_REQUIRED");
        }

        this._assertUniqueAddress(input.address);

        this._assertUniqueUsername(input.username);

        const now = Date.now();

        const record = {

            id: crypto.randomUUID(),

            address: input.address,

            did:
                input.did ||
                `did:bxs:${input.address}`,

            username:
                input.username || null,

            displayName:
                input.displayName || null,

            avatar:
                input.avatar || null,

            bio:
                input.bio || "",

            website:
                input.website || "",

            email:
                input.email || "",

            location:
                input.location || "",

            social:
                input.social || {},

            metadata:
                input.metadata || {},

            verified: false,

            status: "ACTIVE",

            createdAt: now,

            updatedAt: now
        };

        this.pending.set(record.id, true);

        try {

            await this._persist(record);

            this._assertActive();

            this._commit(record);

            this.metrics.created++;

            return this._public(record);

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(record.id);

        }
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        this._assertActive();

        return this._public(
            this.profiles.get(id) || null
        );
    }

    byWallet(address) {

        this._assertActive();

        if (typeof address !== "string") {
            return null;
        }

        const id =
            this.byAddress.get(address.trim());

        return id ? this.get(id) : null;
    }

    byName(username) {

        this._assertActive();

        if (typeof username !== "string") {
            return null;
        }

        const id =
            this.byUsername.get(
                this._usernameKey(username.trim())
            );

        return id ? this.get(id) : null;
    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(id, updates = {}) {

        this._assertActive();

        const current =
            this._requireProfile(id);

        if (!current) {
            return false;
        }

        this._assertNotPending(id);

        const input =
            this._validateProfileInput(updates);

        /*
         * Identity address and DID are immutable here.
         * Use a dedicated identity migration workflow
         * if the protocol supports changing either one.
         */

        if (
            input.address !== undefined &&
            input.address !== current.address
        ) {
            this._fail("ADDRESS_IMMUTABLE");
        }

        if (
            input.did !== undefined &&
            input.did !== current.did
        ) {
            this._fail("DID_IMMUTABLE");
        }

        const next = {
            ...current,
            ...input,
            updatedAt: Date.now()
        };

        this._assertUniqueUsername(
            next.username,
            id
        );

        this.pending.set(id, true);

        try {

            await this._persist(next);

            this._assertActive();

            this._commit(next, current);

            this.metrics.updated++;

            return true;

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(id);

        }
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        this._assertActive();

        const current =
            this._requireProfile(id);

        if (!current) {
            return false;
        }

        this._assertNotPending(id);

        if (current.verified) {
            return true;
        }

        const next = {
            ...current,
            verified: true,
            updatedAt: Date.now()
        };

        this.pending.set(id, true);

        try {

            await this._persist(next);

            this._assertActive();

            this._commit(next, current);

            this.metrics.verified++;

            return true;

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(id);

        }
    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {

        this._assertActive();

        const current =
            this._requireProfile(id);

        if (!current) {
            return false;
        }

        this._assertNotPending(id);

        if (current.status === "DISABLED") {
            return true;
        }

        const next = {
            ...current,
            status: "DISABLED",
            updatedAt: Date.now()
        };

        this.pending.set(id, true);

        try {

            await this._persist(next);

            this._assertActive();

            this._commit(next, current);

            this.metrics.disabled++;

            return true;

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(id);

        }
    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        this._assertActive();

        const current =
            this._requireProfile(id);

        if (!current) {
            return false;
        }

        this._assertNotPending(id);

        if (current.status === "ACTIVE") {
            return true;
        }

        const next = {
            ...current,
            status: "ACTIVE",
            updatedAt: Date.now()
        };

        this.pending.set(id, true);

        try {

            await this._persist(next);

            this._assertActive();

            this._commit(next, current);

            return true;

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(id);

        }
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword, options = {}) {

        this._assertActive();

        if (typeof keyword !== "string") {
            this._fail("INVALID_SEARCH_KEYWORD");
        }

        const query = keyword.trim().toLowerCase();

        if (!query) {
            return [];
        }

        const includeDisabled =
            options.includeDisabled === true;

        const results = [];

        for (const profile of this.profiles.values()) {

            if (
                !includeDisabled &&
                profile.status !== "ACTIVE"
            ) {
                continue;
            }

            const matches =
                profile.address.toLowerCase().includes(query) ||

                (profile.username || "")
                    .toLowerCase()
                    .includes(query) ||

                (profile.displayName || "")
                    .toLowerCase()
                    .includes(query);

            if (matches) {
                results.push(this._public(profile));
            }
        }

        return results;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list(options = {}) {

        this._assertActive();

        const includeDisabled =
            options.includeDisabled !== false;

        return Array.from(
            this.profiles.values()
        )
        .filter(profile =>
            includeDisabled ||
            profile.status === "ACTIVE"
        )
        .map(profile => this._public(profile));
    }

    activeProfiles() {

        this._assertActive();

        return Array.from(
            this.profiles.values()
        )
        .filter(profile =>
            profile.status === "ACTIVE"
        )
        .map(profile => this._public(profile));
    }

    verifiedProfiles() {

        this._assertActive();

        return Array.from(
            this.profiles.values()
        )
        .filter(profile => profile.verified)
        .map(profile => this._public(profile));
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async delete(id) {

        this._assertActive();

        const current =
            this._requireProfile(id);

        if (!current) {
            return false;
        }

        this._assertNotPending(id);

        this.pending.set(id, true);

        try {

            /*
             * Persisted data must be deleted before
             * removing the in-memory record.
             *
             * If the storage adapter does not implement
             * delete(), the operation is rejected.
             */

            await this._deletePersisted(id);

            this._assertActive();

            this._removeIndexes(current);

            this.profiles.delete(id);

            this.metrics.deleted++;

            return true;

        } catch (error) {

            this.metrics.failed++;

            throw error;

        } finally {

            this.pending.delete(id);

        }
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(profileOrId) {

        this._assertActive();

        let record = null;

        if (typeof profileOrId === "string") {
            record = this._requireProfile(profileOrId);
        } else if (
            profileOrId &&
            typeof profileOrId === "object"
        ) {
            record = this._requireProfile(
                profileOrId.id
            );
        }

        if (!record) {
            return false;
        }

        await this._persist(record);

        return true;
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
            this._fail("INVALID_CACHE_ADAPTER");
        }

        await this.cache.set(
            "identity.profiles",
            this.list()
        );

        await this.cache.set(
            "identity.verified",
            this.verifiedProfiles()
        );

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        this._assertActive();

        const profiles =
            Array.from(this.profiles.values());

        return {

            profiles: profiles.length,

            active: profiles.filter(
                profile => profile.status === "ACTIVE"
            ).length,

            disabled: profiles.filter(
                profile => profile.status === "DISABLED"
            ).length,

            verified: profiles.filter(
                profile => profile.verified
            ).length,

            created: this.metrics.created,

            updated: this.metrics.updated,

            verifiedOperations: this.metrics.verified,

            disabledOperations: this.metrics.disabled,

            deleted: this.metrics.deleted,

            failed: this.metrics.failed,

            pending: this.pending.size
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        const online = !this.destroyed;

        return {

            online,

            status: online ? "HEALTHY" : "STOPPED",

            profiles: this.profiles.size,

            verified: Array.from(
                this.profiles.values()
            ).filter(profile => profile.verified).length,

            pending: this.pending.size,

            storageConfigured: Boolean(this.storage),

            cacheConfigured: Boolean(this.cache),

            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    destroy(options = {}) {

        if (this.destroyed) {
            return false;
        }

        if (this.pending.size > 0) {
            this._fail("OPERATIONS_IN_PROGRESS");
        }

        const clearData =
            options.clearData === true;

        this.pending.clear();

        if (clearData) {
            this.profiles.clear();
            this.byAddress.clear();
            this.byUsername.clear();
        }

        this.destroyed = true;

        return true;
    }

}

ProfileManager.VERSION = "4.2.0";
ProfileManager.Error = ProfileManagerError;

module.exports = ProfileManager;
