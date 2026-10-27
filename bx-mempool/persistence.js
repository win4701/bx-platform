"use strict";

/*
=====================================================
BXS NETWORK
MEMPOOL PERSISTENCE ENGINE
Version: 3.0.0
=====================================================

Features:
- Atomic file writes
- SHA-256 integrity checks
- Safe JSON parsing
- Mempool persistence
- Queue persistence
- Nonce state persistence
- Metadata persistence
- Snapshot creation and restoration
- Backup management
- Storage health checks
- Storage statistics
=====================================================
*/

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

class BXPersistence {

    constructor(config = {}) {

        this.baseDir = path.resolve(
            config.baseDir ||
            path.join(
                process.cwd(),
                "storage",
                "mempool"
            )
        );

        this.files = {
            mempool: path.join(this.baseDir, "mempool.json"),
            queue: path.join(this.baseDir, "queue.json"),
            nonce: path.join(this.baseDir, "nonce.json"),
            metadata: path.join(this.baseDir, "metadata.json")
        };

        this.stats = {
            writes: 0,
            reads: 0,
            failedReads: 0,
            failedWrites: 0,
            backups: 0,
            snapshots: 0,
            restores: 0
        };

        this.ensureDirectory();

    }

    /* =====================================================
       DIRECTORY
    ===================================================== */

    ensureDirectory() {

        fs.mkdirSync(
            this.baseDir,
            { recursive: true }
        );

        if (!fs.statSync(this.baseDir).isDirectory()) {
            throw new Error("INVALID_STORAGE_DIRECTORY");
        }

        return true;

    }

    /* =====================================================
       FILE PATH VALIDATION
    ===================================================== */

    validateFilePath(file) {

        if (typeof file !== "string" || !file.trim()) {
            throw new Error("INVALID_FILE_PATH");
        }

        const resolved = path.resolve(file);
        const relative = path.relative(this.baseDir, resolved);

        if (
            relative === ".." ||
            relative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relative)
        ) {
            throw new Error("STORAGE_PATH_OUTSIDE_BASE_DIRECTORY");
        }

        return resolved;

    }

    /* =====================================================
       HASH
    ===================================================== */

    checksum(data) {

        const serialized = JSON.stringify(data);

        if (serialized === undefined) {
            throw new Error("INVALID_PERSISTENCE_DATA");
        }

        return crypto
            .createHash("sha256")
            .update(serialized, "utf8")
            .digest("hex");

    }

    /* =====================================================
       CHECKSUM VALIDATION
    ===================================================== */

    verifyChecksum(data, expectedChecksum) {

        if (
            typeof expectedChecksum !== "string" ||
            !/^[a-f0-9]{64}$/i.test(expectedChecksum)
        ) {
            return false;
        }

        const actualChecksum = this.checksum(data);

        const actual = Buffer.from(actualChecksum, "hex");
        const expected = Buffer.from(expectedChecksum, "hex");

        return (
            actual.length === expected.length &&
            crypto.timingSafeEqual(actual, expected)
        );

    }

    /* =====================================================
       WRITE FILE
    ===================================================== */

    write(file, data) {

        const target = this.validateFilePath(file);

        this.ensureDirectory();

        const payload = {
            version: 3,
            timestamp: Date.now(),
            checksum: this.checksum(data),
            data
        };

        const temporaryFile = path.join(
            path.dirname(target),
            `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(8).toString("hex")}.tmp`
        );

        try {

            const serialized = JSON.stringify(
                payload,
                null,
                2
            );

            fs.writeFileSync(
                temporaryFile,
                serialized,
                {
                    encoding: "utf8",
                    flag: "wx"
                }
            );

            fs.renameSync(
                temporaryFile,
                target
            );

            this.stats.writes++;

            return true;

        } catch (error) {

            this.stats.failedWrites++;

            try {
                if (fs.existsSync(temporaryFile)) {
                    fs.unlinkSync(temporaryFile);
                }
            } catch (_) {
                // Preserve the original write error.
            }

            throw error;

        }

    }

    /* =====================================================
       READ FILE
    ===================================================== */

    read(file) {

        const target = this.validateFilePath(file);

        if (!fs.existsSync(target)) {
            return null;
        }

        try {

            const raw = fs.readFileSync(
                target,
                "utf8"
            );

            const payload = JSON.parse(raw);

            if (
                !payload ||
                typeof payload !== "object" ||
                Array.isArray(payload) ||
                !Object.prototype.hasOwnProperty.call(payload, "data") ||
                !Object.prototype.hasOwnProperty.call(payload, "checksum")
            ) {
                throw new Error("INVALID_PERSISTENCE_FORMAT");
            }

            if (
                !this.verifyChecksum(
                    payload.data,
                    payload.checksum
                )
            ) {
                throw new Error("PERSISTENCE_CHECKSUM_MISMATCH");
            }

            this.stats.reads++;

            return payload.data;

        } catch (error) {

            this.stats.failedReads++;

            if (error instanceof SyntaxError) {
                throw new Error("PERSISTENCE_JSON_PARSE_ERROR");
            }

            throw error;

        }

    }

    /* =====================================================
       MEMPOOL
    ===================================================== */

    saveMempool(mempool) {

        if (!Array.isArray(mempool)) {
            throw new Error("INVALID_MEMPOOL_DATA");
        }

        return this.write(
            this.files.mempool,
            mempool
        );

    }

    loadMempool() {

        const data = this.read(this.files.mempool);

        if (data === null) {
            return [];
        }

        if (!Array.isArray(data)) {
            throw new Error("INVALID_STORED_MEMPOOL");
        }

        return data;

    }

    /* =====================================================
       QUEUE
    ===================================================== */

    saveQueue(queue) {

        if (!Array.isArray(queue)) {
            throw new Error("INVALID_QUEUE_DATA");
        }

        return this.write(
            this.files.queue,
            queue
        );

    }

    loadQueue() {

        const data = this.read(this.files.queue);

        if (data === null) {
            return [];
        }

        if (!Array.isArray(data)) {
            throw new Error("INVALID_STORED_QUEUE");
        }

        return data;

    }

    /* =====================================================
       NONCE
    ===================================================== */

    saveNonceState(state) {

        if (
            !state ||
            typeof state !== "object" ||
            Array.isArray(state)
        ) {
            throw new Error("INVALID_NONCE_STATE");
        }

        return this.write(
            this.files.nonce,
            state
        );

    }

    loadNonceState() {

        const data = this.read(this.files.nonce);

        if (data === null) {
            return {};
        }

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new Error("INVALID_STORED_NONCE_STATE");
        }

        return data;

    }

    /* =====================================================
       METADATA
    ===================================================== */

    saveMetadata(meta) {

        if (
            !meta ||
            typeof meta !== "object" ||
            Array.isArray(meta)
        ) {
            throw new Error("INVALID_METADATA");
        }

        return this.write(
            this.files.metadata,
            meta
        );

    }

    loadMetadata() {

        const data = this.read(this.files.metadata);

        if (data === null) {
            return {};
        }

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            throw new Error("INVALID_STORED_METADATA");
        }

        return data;

    }

    /* =====================================================
       SNAPSHOT
    ===================================================== */

    createSnapshot({
        mempool = [],
        queue = [],
        nonce = {}
    } = {}) {

        if (!Array.isArray(mempool)) {
            throw new Error("INVALID_MEMPOOL_DATA");
        }

        if (!Array.isArray(queue)) {
            throw new Error("INVALID_QUEUE_DATA");
        }

        if (
            !nonce ||
            typeof nonce !== "object" ||
            Array.isArray(nonce)
        ) {
            throw new Error("INVALID_NONCE_STATE");
        }

        const timestamp = Date.now();

        this.saveMempool(mempool);
        this.saveQueue(queue);
        this.saveNonceState(nonce);

        this.saveMetadata({
            snapshotAt: timestamp,
            transactions: mempool.length,
            queueItems: queue.length,
            version: 3
        });

        this.stats.snapshots++;

        return {
            success: true,
            timestamp,
            transactions: mempool.length,
            queueItems: queue.length
        };

    }

    /* =====================================================
       RESTORE
    ===================================================== */

    restore() {

        const result = {
            mempool: this.loadMempool(),
            queue: this.loadQueue(),
            nonce: this.loadNonceState(),
            metadata: this.loadMetadata()
        };

        this.stats.restores++;

        return result;

    }

    /* =====================================================
       BACKUP
    ===================================================== */

    backup() {

        this.ensureDirectory();

        const backupDir = path.join(
            this.baseDir,
            "backup",
            `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`
        );

        fs.mkdirSync(
            backupDir,
            { recursive: true }
        );

        try {

            for (const file of Object.values(this.files)) {

                if (!fs.existsSync(file)) {
                    continue;
                }

                fs.copyFileSync(
                    file,
                    path.join(
                        backupDir,
                        path.basename(file)
                    )
                );

            }

            this.stats.backups++;

            return backupDir;

        } catch (error) {

            throw new Error(
                `BACKUP_FAILED: ${error.message}`
            );

        }

    }

    /* =====================================================
       RESTORE BACKUP
    ===================================================== */

    restoreBackup(backupDir) {

        if (typeof backupDir !== "string" || !backupDir.trim()) {
            throw new Error("INVALID_BACKUP_DIRECTORY");
        }

        const resolvedBackup = path.resolve(backupDir);

        const backupRoot = path.join(
            this.baseDir,
            "backup"
        );

        const relative = path.relative(
            backupRoot,
            resolvedBackup
        );

        if (
            relative === ".." ||
            relative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relative)
        ) {
            throw new Error("INVALID_BACKUP_PATH");
        }

        if (
            !fs.existsSync(resolvedBackup) ||
            !fs.statSync(resolvedBackup).isDirectory()
        ) {
            throw new Error("BACKUP_NOT_FOUND");
        }

        const restored = [];

        for (const file of Object.values(this.files)) {

            const backupFile = path.join(
                resolvedBackup,
                path.basename(file)
            );

            if (!fs.existsSync(backupFile)) {
                continue;
            }

            // Validate the backup before replacing the current file.
            this.read(backupFile);

            const temporaryFile = `${file}.${crypto.randomBytes(8).toString("hex")}.restore`;

            try {

                fs.copyFileSync(
                    backupFile,
                    temporaryFile
                );

                fs.renameSync(
                    temporaryFile,
                    file
                );

                restored.push(path.basename(file));

            } catch (error) {

                try {
                    if (fs.existsSync(temporaryFile)) {
                        fs.unlinkSync(temporaryFile);
                    }
                } catch (_) {
                    // Preserve the original restore error.
                }

                throw error;

            }

        }

        return {
            success: true,
            restored
        };

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    clear() {

        for (const file of Object.values(this.files)) {

            if (fs.existsSync(file)) {
                fs.unlinkSync(file);
            }

        }

        return true;

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        const files = {};

        for (const [name, file] of Object.entries(this.files)) {

            files[name] = {
                exists: fs.existsSync(file),
                readable: false,
                valid: false
            };

            if (!files[name].exists) {
                continue;
            }

            try {

                this.read(file);

                files[name].readable = true;
                files[name].valid = true;

            } catch (_) {

                files[name].readable = false;
                files[name].valid = false;

            }

        }

        const healthy = Object.values(files).every(
            file => !file.exists || file.valid
        );

        return {
            status: healthy ? "healthy" : "degraded",
            storage: this.baseDir,
            files
        };

    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics() {

        const mempool = this.loadMempool();

        let totalBytes = 0;

        for (const file of Object.values(this.files)) {

            if (fs.existsSync(file)) {
                totalBytes += fs.statSync(file).size;
            }

        }

        return {
            pendingTransactions: mempool.length,
            storage: this.baseDir,
            storageBytes: totalBytes,
            storageKB: Number(
                (totalBytes / 1024).toFixed(2)
            ),
            ...this.stats
        };

    }

}

/* =====================================================
   SINGLETON
===================================================== */

const persistence = new BXPersistence();

/* =====================================================
   EXPORTS
===================================================== */

if (typeof module !== "undefined" && module.exports) {

    module.exports = persistence;
    module.exports.BXPersistence = BXPersistence;

}
