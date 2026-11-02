
"use strict";

/*
====================================================
BXS NETWORK
SNAPSHOT ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class SnapshotsIndex {

    constructor(options = {}) {

        this.storage = options.storage || null;
        this.cache = options.cache || null;
        this.config = options.config || {};

        this.snapshots = new Map();
        this.byHeight = new Map();
        this.byHash = new Map();

        this.latest = null;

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
    VALIDATION
    ==========================================
    */

    validateHeight(height) {

        const value = Number(height);

        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error(
                "Invalid snapshot height"
            );
        }

        return value;
    }

    validateRoot(value, field) {

        if (
            value !== null &&
            value !== undefined &&
            typeof value !== "string"
        ) {
            throw new Error(
                `Invalid snapshot field: ${field}`
            );
        }

        return value || null;
    }

    clone(value) {

        if (typeof structuredClone === "function") {
            return structuredClone(value);
        }

        return JSON.parse(
            JSON.stringify(value)
        );
    }

    /*
    ==========================================
    CANONICAL SERIALIZATION
    ==========================================
    */

    canonicalize(value) {

        if (
            value === null ||
            typeof value === "string" ||
            typeof value === "boolean"
        ) {
            return JSON.stringify(value);
        }

        if (typeof value === "number") {

            if (!Number.isFinite(value)) {
                throw new Error(
                    "Snapshot contains a non-finite number"
                );
            }

            return JSON.stringify(value);
        }

        if (Array.isArray(value)) {

            return (
                "[" +
                value.map(item =>
                    this.canonicalize(item)
                ).join(",") +
                "]"
            );
        }

        if (
            typeof value !== "object" ||
            Object.getPrototypeOf(value) !== Object.prototype
        ) {
            throw new Error(
                "Snapshot contains unsupported data"
            );
        }

        const keys = Object.keys(value).sort();

        return (
            "{" +
            keys.map(key => {

                const item = value[key];

                if (item === undefined) {
                    throw new Error(
                        "Snapshot contains undefined values"
                    );
                }

                return (
                    JSON.stringify(key) +
                    ":" +
                    this.canonicalize(item)
                );

            }).join(",") +
            "}"
        );
    }

    /*
    ==========================================
    HASH
    ==========================================
    */

    calculateHash(snapshot) {

        if (
            !snapshot ||
            typeof snapshot !== "object" ||
            Array.isArray(snapshot)
        ) {
            throw new Error(
                "Invalid snapshot data"
            );
        }

        const copy = { ...snapshot };

        delete copy.hash;

        const serialized =
            this.canonicalize(copy);

        return crypto
            .createHash("sha256")
            .update(serialized)
            .digest("hex");
    }

    /*
    ==========================================
    NORMALIZE
    ==========================================
    */

    normalizeSnapshot(state = {}) {

        if (
            !state ||
            typeof state !== "object" ||
            Array.isArray(state)
        ) {
            throw new Error(
                "Snapshot state must be an object"
            );
        }

        const metadata =
            state.metadata === undefined
                ? {}
                : state.metadata;

        if (
            !metadata ||
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new Error(
                "Snapshot metadata must be an object"
            );
        }

        const snapshot = {

            id: crypto.randomUUID(),

            height: this.validateHeight(
                state.height ?? 0
            ),

            blockHash:
                this.validateRoot(
                    state.blockHash,
                    "blockHash"
                ),

            stateRoot:
                this.validateRoot(
                    state.stateRoot,
                    "stateRoot"
                ),

            validatorRoot:
                this.validateRoot(
                    state.validatorRoot,
                    "validatorRoot"
                ),

            accountRoot:
                this.validateRoot(
                    state.accountRoot,
                    "accountRoot"
                ),

            transactionRoot:
                this.validateRoot(
                    state.transactionRoot,
                    "transactionRoot"
                ),

            treasuryRoot:
                this.validateRoot(
                    state.treasuryRoot,
                    "treasuryRoot"
                ),

            governanceRoot:
                this.validateRoot(
                    state.governanceRoot,
                    "governanceRoot"
                ),

            tokenRoot:
                this.validateRoot(
                    state.tokenRoot,
                    "tokenRoot"
                ),

            metadata: this.clone(metadata),

            createdAt: Date.now()
        };

        snapshot.hash =
            this.calculateHash(snapshot);

        return snapshot;
    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async create(state = {}) {

        const snapshot =
            this.normalizeSnapshot(state);

        if (
            this.byHeight.has(snapshot.height)
        ) {
            throw new Error(
                "A snapshot already exists at this height"
            );
        }

        /*
         * Persist before modifying memory.
         */

        await this.persist(snapshot);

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

        this.updateLatest();

        this.metrics.created++;

        return this.clone(snapshot);
    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore(id) {

        const snapshot = this.get(id);

        if (!snapshot) {

            this.metrics.failed++;

            return null;
        }

        if (!this.verify(id)) {
            return null;
        }

        this.metrics.restored++;

        return this.clone(snapshot);
    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(id) {

        const snapshot = this.get(id);

        if (!snapshot) {
            return false;
        }

        try {

            const calculated =
                this.calculateHash(snapshot);

            const valid =
                calculated === snapshot.hash;

            if (valid) {

                this.metrics.verified++;

                return true;
            }

            this.metrics.failed++;

            return false;

        } catch (error) {

            this.metrics.failed++;

            return false;
        }
    }

    /*
    ==========================================
    LOOKUPS
    ==========================================
    */

    get(id) {

        const snapshot =
            this.snapshots.get(id);

        return snapshot
            ? this.clone(snapshot)
            : null;
    }

    byBlockHeight(height) {

        const normalized =
            Number(height);

        const id =
            this.byHeight.get(normalized);

        return id
            ? this.get(id)
            : null;
    }

    bySnapshotHash(hash) {

        const id =
            this.byHash.get(hash);

        return id
            ? this.get(id)
            : null;
    }

    latestSnapshot() {

        return this.latest
            ? this.clone(this.latest)
            : null;
    }

    /*
    ==========================================
    LATEST SNAPSHOT
    ==========================================
    */

    updateLatest() {

        let latest = null;

        for (const snapshot of this.snapshots.values()) {

            if (
                !latest ||
                snapshot.height > latest.height
            ) {
                latest = snapshot;
            }
        }

        this.latest = latest;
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
        .sort((a, b) => {

            if (b.height !== a.height) {
                return b.height - a.height;
            }

            return b.createdAt - a.createdAt;

        })
        .map(snapshot =>
            this.clone(snapshot)
        );
    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(id) {

        const snapshot =
            this.snapshots.get(id);

        if (!snapshot) {
            return false;
        }

        this.snapshots.delete(id);

        if (
            this.byHeight.get(snapshot.height) === id
        ) {
            this.byHeight.delete(snapshot.height);
        }

        if (
            this.byHash.get(snapshot.hash) === id
        ) {
            this.byHash.delete(snapshot.hash);
        }

        this.updateLatest();

        this.metrics.deleted++;

        return true;
    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    cleanup(keep = 100) {

        if (
            !Number.isSafeInteger(keep) ||
            keep < 0
        ) {
            throw new Error(
                "Invalid snapshot retention count"
            );
        }

        const snapshots = this.list();

        if (snapshots.length <= keep) {
            return 0;
        }

        const remove =
            snapshots.slice(keep);

        for (const snapshot of remove) {

            this.delete(snapshot.id);
        }

        return remove.length;
    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist(snapshot) {

        if (!this.storage) {
            return false;
        }

        await this.storage.set(

            `snapshot:${snapshot.height}`,

            this.clone(snapshot)
        );

        return true;
    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (!this.cache) {
            return false;
        }

        await this.cache.set(
            "snapshots.latest",
            this.latestSnapshot()
        );

        await this.cache.set(
            "snapshots.statistics",
            this.statistics()
        );

        return true;
    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        const query =
            String(keyword ?? "")
                .trim()
                .toLowerCase();

        if (!query) {
            return [];
        }

        return this.list().filter(snapshot => {

            return (
                snapshot.hash.toLowerCase().includes(query) ||
                String(snapshot.height).includes(query) ||
                snapshot.id.toLowerCase().includes(query)
            );
        });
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

        const imported =
            typeof data === "string"
                ? JSON.parse(data)
                : data;

        if (!Array.isArray(imported)) {
            throw new Error(
                "Snapshot import must be an array"
            );
        }

        const nextSnapshots = new Map();
        const nextByHeight = new Map();
        const nextByHash = new Map();

        for (const snapshot of imported) {

            if (
                !snapshot ||
                typeof snapshot !== "object" ||
                typeof snapshot.id !== "string" ||
                typeof snapshot.hash !== "string"
            ) {
                throw new Error(
                    "Invalid imported snapshot"
                );
            }

            const height =
                this.validateHeight(snapshot.height);

            const calculatedHash =
                this.calculateHash(snapshot);

            if (calculatedHash !== snapshot.hash) {
                throw new Error(
                    `Snapshot integrity check failed: ${snapshot.id}`
                );
            }

            if (
                nextSnapshots.has(snapshot.id) ||
                nextByHeight.has(height) ||
                nextByHash.has(snapshot.hash)
            ) {
                throw new Error(
                    "Duplicate snapshot in import data"
                );
            }

            const safeSnapshot =
                this.clone(snapshot);

            nextSnapshots.set(
                safeSnapshot.id,
                safeSnapshot
            );

            nextByHeight.set(
                height,
                safeSnapshot.id
            );

            nextByHash.set(
                safeSnapshot.hash,
                safeSnapshot.id
            );
        }

        /*
         * Replace current state only after
         * every imported snapshot is validated.
         */

        this.snapshots = nextSnapshots;
        this.byHeight = nextByHeight;
        this.byHash = nextByHash;

        this.updateLatest();

        return true;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            snapshots: this.snapshots.size,

            latestHeight:
                this.latest?.height ?? 0,

            created: this.metrics.created,

            restored: this.metrics.restored,

            verified: this.metrics.verified,

            deleted: this.metrics.deleted,

            failed: this.metrics.failed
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

            snapshots: this.snapshots.size,

            latestHeight:
                this.latest?.height ?? 0,

            verified: this.metrics.verified,

            failed: this.metrics.failed,

            timestamp: Date.now()
        };
    }
}

module.exports = SnapshotsIndex;
