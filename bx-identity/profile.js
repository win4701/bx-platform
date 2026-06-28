"use strict";

/*
====================================================
BXS NETWORK
IDENTITY PROFILE ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class ProfileManager {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.profiles =
            new Map();

        this.byAddress =
            new Map();

        this.byUsername =
            new Map();

        this.metrics = {

            created: 0,

            updated: 0,

            verified: 0,

            disabled: 0

        };

    }

    /*
    ==========================================
    CREATE PROFILE
    ==========================================
    */

    async create(profile = {}) {

        if (!profile.address) {

            throw new Error(
                "ADDRESS_REQUIRED"
            );

        }

        if (

            this.byAddress.has(
                profile.address
            )

        ) {

            throw new Error(
                "PROFILE_EXISTS"
            );

        }

        const record = {

            id:
                crypto.randomUUID(),

            address:
                profile.address,

            did:
                profile.did ||

                `did:bxs:${profile.address}`,

            username:
                profile.username ||

                null,

            displayName:
                profile.displayName ||

                null,

            avatar:
                profile.avatar ||

                null,

            bio:
                profile.bio ||

                "",

            website:
                profile.website ||

                "",

            email:
                profile.email ||

                "",

            location:
                profile.location ||

                "",

            social:
                profile.social ||

                {},

            metadata:
                profile.metadata ||

                {},

            verified:
                false,

            status:
                "ACTIVE",

            createdAt:
                Date.now(),

            updatedAt:
                Date.now()

        };

        this.profiles.set(
            record.id,
            record
        );

        this.byAddress.set(
            record.address,
            record.id
        );

        if (record.username) {

            this.byUsername.set(
                record.username,
                record.id
            );

        }

        this.metrics.created++;

        await this.persist(
            record
        );

        return record;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.profiles.get(
            id
        ) || null;

    }

    byWallet(address) {

        const id =
            this.byAddress.get(
                address
            );

        return id
            ? this.get(id)
            : null;

    }

    byName(username) {

        const id =
            this.byUsername.get(
                username
            );

        return id
            ? this.get(id)
            : null;

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async update(

        id,

        updates = {}

    ) {

        const profile =
            this.get(id);

        if (!profile) {

            return false;

        }

        Object.assign(

            profile,

            updates

        );

        profile.updatedAt =
            Date.now();

        await this.persist(
            profile
        );

        this.metrics.updated++;

        return true;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        const profile =
            this.get(id);

        if (!profile) {

            return false;

        }

        profile.verified =
            true;

        profile.updatedAt =
            Date.now();

        this.metrics.verified++;

        return true;

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    disable(id) {

        const profile =
            this.get(id);

        if (!profile) {

            return false;

        }

        profile.status =
            "DISABLED";

        profile.updatedAt =
            Date.now();

        this.metrics.disabled++;

        return true;

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return Array.from(

            this.profiles.values()

        )

        .filter(

            profile =>

                profile.address
                    .toLowerCase()
                    .includes(keyword)

                ||

                (profile.username || "")
                    .toLowerCase()
                    .includes(keyword)

                ||

                (profile.displayName || "")
                    .toLowerCase()
                    .includes(keyword)

        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.profiles.values()

        );

    }

    activeProfiles() {

        return this.list()

            .filter(

                profile =>

                    profile.status ===
                    "ACTIVE"

            );

    }

    verifiedProfiles() {

        return this.list()

            .filter(

                profile =>

                    profile.verified

            );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {

        const profile =
            this.get(id);

        if (!profile) {

            return false;

        }

        this.byAddress.delete(
            profile.address
        );

        if (profile.username) {

            this.byUsername.delete(
                profile.username
            );

        }

        return this.profiles.delete(
            id
        );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(profile) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `profile:${profile.id}`,

            profile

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

            "identity.profiles",

            this.list()

        );

        await this.cache.set(

            "identity.verified",

            this.verifiedProfiles()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            profiles:
                this.profiles.size,

            active:
                this.activeProfiles()
                    .length,

            verified:
                this.verifiedProfiles()
                    .length,

            created:
                this.metrics.created,

            updated:
                this.metrics.updated,

            disabled:
                this.metrics.disabled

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

            profiles:
                this.profiles.size,

            verified:
                this.verifiedProfiles()
                    .length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = ProfileManager;
