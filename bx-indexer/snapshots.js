"use strict";

/*
====================================================
BXS NETWORK
SNAPSHOT ENGINE
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class SnapshotsIndex {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.snapshots =
            new Map();

        this.byHeight =
            new Map();

        this.byHash =
            new Map();

        this.latest =
            null;

        this.metrics = {

            created: 0,

            restored: 0,

            verified: 0,

            failed: 0,

            deleted: 0

        };

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(state = {}) {

        const snapshot = {

            id:
                crypto.randomUUID(),

            height:
                Number(
                    state.height || 0
                ),

            blockHash:
                state.blockHash || null,

            stateRoot:
                state.stateRoot || null,

            validatorRoot:
                state.validatorRoot || null,

            accountRoot:
                state.accountRoot || null,

            transactionRoot:
                state.transactionRoot || null,

            treasuryRoot:
                state.treasuryRoot || null,

            governanceRoot:
                state.governanceRoot || null,

            tokenRoot:
                state.tokenRoot || null,

            metadata:
                state.metadata || {},

            createdAt:
                Date.now()

        };

        snapshot.hash =
            this.calculateHash(
                snapshot
            );

        this.snapshots.set(
            snapshot.id,
            snapshot
        );

        this.byHeight.set(
            snapshot.height,
            snapshot.id
        );

        this.byHash.set(
            snapshot.hash,
            snapshot.id
        );

        this.latest =
            snapshot;

        this.metrics.created++;

        await this.persist(
            snapshot
        );

        return snapshot;

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(id) {

        const snapshot =
            this.get(id);

        if (!snapshot) {

            this.metrics.failed++;

            return null;

        }

        this.metrics.restored++;

        return snapshot;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        const snapshot =
            this.get(id);

        if (!snapshot) {

            return false;

        }

        const hash =
            this.calculateHash({

                ...snapshot,

                hash: undefined

            });

        if (

            hash ===
            snapshot.hash

        ) {

            this.metrics.verified++;

            return true;

        }

        this.metrics.failed++;

        return false;

    }

    /*
    ==========================================
    LOOKUPS
    ==========================================
    */

    get(id) {

        return this.snapshots.get(
            id
        ) || null;

    }

    byBlockHeight(
        height
    ) {

        const id =
            this.byHeight.get(
                Number(height)
            );

        return id
            ? this.get(id)
            : null;

    }

    bySnapshotHash(
        hash
    ) {

        const id =
            this.byHash.get(hash);

        return id
            ? this.get(id)
            : null;

    }

    latestSnapshot() {

        return this.latest;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.snapshots.values()

        )

        .sort(

            (a, b) =>

                b.height -
                a.height

        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {

        const snapshot =
            this.get(id);

        if (!snapshot) {

            return false;

        }

        this.byHeight.delete(
            snapshot.height
        );

        this.byHash.delete(
            snapshot.hash
        );

        this.snapshots.delete(id);

        this.metrics.deleted++;

        return true;

    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    cleanup(
        keep = 100
    ) {

        const snapshots =
            this.list();

        if (

            snapshots.length <=
            keep

        ) {

            return 0;

        }

        const remove =
            snapshots.slice(
                keep
            );

        for (

            const snapshot

            of remove

        ) {

            this.delete(
                snapshot.id
            );

        }

        return remove.length;

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(
        snapshot
    ) {

        if (!this.storage) {

            return;
        }

        await this.storage.set(

            `snapshot:${snapshot.height}`,

            snapshot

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

            "snapshots.latest",

            this.latest

        );

        await this.cache.set(

            "snapshots.statistics",

            this.statistics()

        );

    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(
        snapshot
    ) {

        const copy = {

            ...snapshot

        };

        delete copy.hash;

        return crypto

            .createHash(
                "sha256"
            )

            .update(

                JSON.stringify(
                    copy
                )

            )

            .digest(
                "hex"
            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(
        keyword
    ) {

        keyword =
            String(
                keyword
            ).toLowerCase();

        return this.list()

            .filter(

                snapshot =>

                    snapshot.hash
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    String(
                        snapshot.height
                    )

                    .includes(
                        keyword
                    )

            );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export() {

        return JSON.stringify(

            this.list(),

            null,

            2

        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(data) {

        const snapshots =
            JSON.parse(data);

        for (

            const snapshot

            of snapshots

        ) {

            this.snapshots.set(
                snapshot.id,
                snapshot
            );

            this.byHeight.set(
                snapshot.height,
                snapshot.id
            );

            this.byHash.set(
                snapshot.hash,
                snapshot.id
            );
        }

        if (

            snapshots.length

        ) {

            this.latest =
                snapshots[0];

        }

        return true;

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            snapshots:
                this.snapshots.size,

            latestHeight:

                this.latest
                    ?.height || 0,

            created:
                this.metrics.created,

            restored:
                this.metrics.restored,

            verified:
                this.metrics.verified,

            deleted:
                this.metrics.deleted,

            failed:
                this.metrics.failed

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

            snapshots:
                this.snapshots.size,

            latestHeight:

                this.latest
                    ?.height || 0,

            verified:
                this.metrics.verified,

            timestamp:
                Date.now()

        };

    }

}

module.exports = SnapshotsIndex;
