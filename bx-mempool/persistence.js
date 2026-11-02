
'use strict';

/*
=====================================================
BXS NETWORK
MEMPOOL PERSISTENCE ENGINE
Version: 4.2.0
=====================================================

Features:
- Atomic file writes
- SHA-256 integrity checks
- Timing-safe checksum verification
- Safe JSON parsing
- Mempool persistence
- Queue persistence
- Nonce state persistence
- Metadata persistence
- Snapshot creation and restoration
- Backup management
- Backup validation
- Storage health checks
- Storage statistics

Compatibility:
- Preserves existing file names
- Preserves version 3 storage envelope
- Preserves public method names
- CommonJS singleton export

=====================================================
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class BXPersistence {

    constructor(config = {}) {

        if (
            !config ||
            typeof config !== 'object' ||
            Array.isArray(config)
        ) {
            throw new TypeError(
                'INVALID_PERSISTENCE_CONFIG'
            );
        }

        this.baseDir = path.resolve(
            config.baseDir ||
            path.join(
                process.cwd(),
                'storage',
                'mempool'
            )
        );

        this.files = {
            mempool: path.join(
                this.baseDir,
                'mempool.json'
            ),

            queue: path.join(
                this.baseDir,
                'queue.json'
            ),

            nonce: path.join(
                this.baseDir,
                'nonce.json'
            ),

            metadata: path.join(
                this.baseDir,
                'metadata.json'
            )
        };

        this.stats = {
            writes: 0,
            reads: 0,
            failedReads: 0,
            failedWrites: 0,
            backups: 0,
            snapshots: 0,
            restores: 0,
            failedRestores: 0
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

        const stat = fs.statSync(this.baseDir);

        if (!stat.isDirectory()) {
            throw new Error(
                'INVALID_STORAGE_DIRECTORY'
            );
        }

        return true;
    }

    /* =====================================================
       PATH VALIDATION
    ===================================================== */

    validateFilePath(file) {

        if (
            typeof file !== 'string' ||
            !file.trim()
        ) {
            throw new Error(
                'INVALID_FILE_PATH'
            );
        }

        const resolved = path.resolve(file);

        const relative = path.relative(
            this.baseDir,
            resolved
        );

        if (
            relative === '..' ||
            relative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relative)
        ) {
            throw new Error(
                'STORAGE_PATH_OUTSIDE_BASE_DIRECTORY'
            );
        }

        // Resolve existing parent directories to detect
        // symbolic links that point outside the storage root.
        let parent = path.dirname(resolved);

        while (
            parent !== this.baseDir &&
            !fs.existsSync(parent)
        ) {
            const next = path.dirname(parent);

            if (next === parent) {
                break;
            }

            parent = next;
        }

        const realBase = fs.realpathSync(this.baseDir);
        const realParent = fs.realpathSync(parent);

        const realRelative = path.relative(
            realBase,
            realParent
        );

        if (
            realRelative === '..' ||
            realRelative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(realRelative)
        ) {
            throw new Error(
                'STORAGE_SYMLINK_OUTSIDE_BASE_DIRECTORY'
            );
        }

        if (
            fs.existsSync(resolved) &&
            fs.lstatSync(resolved).isSymbolicLink()
        ) {
            throw new Error(
                'STORAGE_FILE_SYMLINK_NOT_ALLOWED'
            );
        }

        return resolved;
    }

    /* =====================================================
       JSON SERIALIZATION
    ===================================================== */

    serialize(data) {

        let serialized;

        try {

            serialized = JSON.stringify(data);

        } catch (error) {

            throw new Error(
                `PERSISTENCE_SERIALIZATION_FAILED: ${error.message}`
            );
        }

        if (typeof serialized !== 'string') {
            throw new Error(
                'INVALID_PERSISTENCE_DATA'
            );
        }

        return serialized;
    }

    /* =====================================================
       CHECKSUM
    ===================================================== */

    checksum(data) {

        const serialized = this.serialize(data);

        return crypto
            .createHash('sha256')
            .update(serialized, 'utf8')
            .digest('hex');
    }

    /* =====================================================
       CHECKSUM VALIDATION
    ===================================================== */

    verifyChecksum(data, expectedChecksum) {

        if (
            typeof expectedChecksum !== 'string' ||
            !/^[a-f0-9]{64}$/i.test(expectedChecksum)
        ) {
            return false;
        }

        const actualChecksum = this.checksum(data);

        const actual = Buffer.from(
            actualChecksum,
            'hex'
        );

        const expected = Buffer.from(
            expectedChecksum,
            'hex'
        );

        return (
            actual.length === expected.length &&
            crypto.timingSafeEqual(
                actual,
                expected
            )
        );
    }

    /* =====================================================
       VALIDATE STORAGE ENVELOPE
    ===================================================== */

    validatePayload(payload) {

        if (
            !payload ||
            typeof payload !== 'object' ||
            Array.isArray(payload)
        ) {
            throw new Error(
                'INVALID_PERSISTENCE_FORMAT'
            );
        }

        if (
            payload.version !== 3 ||
            !Number.isSafeInteger(payload.timestamp) ||
            payload.timestamp < 0 ||
            !Object.prototype.hasOwnProperty.call(
                payload,
                'data'
            ) ||
            !Object.prototype.hasOwnProperty.call(
                payload,
                'checksum'
            )
        ) {
            throw new Error(
                'INVALID_PERSISTENCE_FORMAT'
            );
        }

        if (
            !this.verifyChecksum(
                payload.data,
                payload.checksum
            )
        ) {
            throw new Error(
                'PERSISTENCE_CHECKSUM_MISMATCH'
            );
        }

        return true;
    }

    /* =====================================================
       TEMPORARY FILE
    ===================================================== */

    createTemporaryPath(target, suffix = 'tmp') {

        return path.join(
            path.dirname(target),

            `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.${suffix}`
        );
    }

    /* =====================================================
       ATOMIC WRITE
    ===================================================== */

    write(file, data) {

        let target;
        let temporaryFile;

        try {

            target = this.validateFilePath(file);

            this.ensureDirectory();

            const payload = {
                version: 3,
                timestamp: Date.now(),
                checksum: this.checksum(data),
                data
            };

            const serialized = JSON.stringify(
                payload,
                null,
                2
            );

            temporaryFile = this.createTemporaryPath(
                target
            );

            fs.writeFileSync(
                temporaryFile,
                serialized,
                {
                    encoding: 'utf8',
                    flag: 'wx',
                    mode: 0o600
                }
            );

            // Ensure file data is flushed before rename.
            const descriptor = fs.openSync(
                temporaryFile,
                'r'
            );

            try {
                fs.fsyncSync(descriptor);
            } finally {
                fs.closeSync(descriptor);
            }

            // Recheck target path before replacing it.
            this.validateFilePath(target);

            fs.renameSync(
                temporaryFile,
                target
            );

            this.stats.writes++;

            return true;

        } catch (error) {

            this.stats.failedWrites++;

            if (
                temporaryFile &&
                fs.existsSync(temporaryFile)
            ) {
                try {
                    fs.unlinkSync(temporaryFile);
                } catch (_) {
                    // Preserve original error.
                }
            }

            throw error;
        }
    }

    /* =====================================================
       READ FILE
    ===================================================== */

    read(file) {

        let target;

        try {

            target = this.validateFilePath(file);

            if (!fs.existsSync(target)) {
                return null;
            }

            const raw = fs.readFileSync(
                target,
                'utf8'
            );

            const payload = JSON.parse(raw);

            this.validatePayload(payload);

            this.stats.reads++;

            return payload.data;

        } catch (error) {

            this.stats.failedReads++;

            if (error instanceof SyntaxError) {
                throw new Error(
                    'PERSISTENCE_JSON_PARSE_ERROR'
                );
            }

            throw error;
        }
    }

    /* =====================================================
       VALIDATE STORED ARRAY
    ===================================================== */

    validateStoredArray(data, errorCode) {

        if (!Array.isArray(data)) {
            throw new Error(errorCode);
        }

        return data;
    }

    /* =====================================================
       VALIDATE STORED OBJECT
    ===================================================== */

    validateStoredObject(data, errorCode) {

        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data)
        ) {
            throw new Error(errorCode);
        }

        return data;
    }

    /* =====================================================
       MEMPOOL
    ===================================================== */

    saveMempool(mempool) {

        if (!Array.isArray(mempool)) {
            throw new Error(
                'INVALID_MEMPOOL_DATA'
            );
        }

        return this.write(
            this.files.mempool,
            mempool
        );
    }

    loadMempool() {

        const data = this.read(
            this.files.mempool
        );

        if (data === null) {
            return [];
        }

        return this.validateStoredArray(
            data,
            'INVALID_STORED_MEMPOOL'
        );
    }

    /* =====================================================
       QUEUE
    ===================================================== */

    saveQueue(queue) {

        if (!Array.isArray(queue)) {
            throw new Error(
                'INVALID_QUEUE_DATA'
            );
        }

        return this.write(
            this.files.queue,
            queue
        );
    }

    loadQueue() {

        const data = this.read(
            this.files.queue
        );

        if (data === null) {
            return [];
        }

        return this.validateStoredArray(
            data,
            'INVALID_STORED_QUEUE'
        );
    }

    /* =====================================================
       NONCE
    ===================================================== */

    saveNonceState(state) {

        this.validateStoredObject(
            state,
            'INVALID_NONCE_STATE'
        );

        return this.write(
            this.files.nonce,
            state
        );
    }

    loadNonceState() {

        const data = this.read(
            this.files.nonce
        );

        if (data === null) {
            return {};
        }

        return this.validateStoredObject(
            data,
            'INVALID_STORED_NONCE_STATE'
        );
    }

    /* =====================================================
       METADATA
    ===================================================== */

    saveMetadata(meta) {

        this.validateStoredObject(
            meta,
            'INVALID_METADATA'
        );

        return this.write(
            this.files.metadata,
            meta
        );
    }

    loadMetadata() {

        const data = this.read(
            this.files.metadata
        );

        if (data === null) {
            return {};
        }

        return this.validateStoredObject(
            data,
            'INVALID_STORED_METADATA'
        );
    }

    /* =====================================================
       PREPARE SNAPSHOT
    ===================================================== */

    prepareSnapshot({
        mempool = [],
        queue = [],
        nonce = {}
    } = {}) {

        if (!Array.isArray(mempool)) {
            throw new Error(
                'INVALID_MEMPOOL_DATA'
            );
        }

        if (!Array.isArray(queue)) {
            throw new Error(
                'INVALID_QUEUE_DATA'
            );
        }

        this.validateStoredObject(
            nonce,
            'INVALID_NONCE_STATE'
        );

        const timestamp = Date.now();

        return {
            mempool,
            queue,
            nonce,

            metadata: {
                snapshotAt: timestamp,
                transactions: mempool.length,
                queueItems: queue.length,
                version: 3
            },

            timestamp
        };
    }

    /* =====================================================
       SNAPSHOT FILES
    ===================================================== */

    snapshotFiles(snapshot) {

        return [
            {
                name: 'mempool',
                file: this.files.mempool,
                data: snapshot.mempool
            },
            {
                name: 'queue',
                file: this.files.queue,
                data: snapshot.queue
            },
            {
                name: 'nonce',
                file: this.files.nonce,
                data: snapshot.nonce
            },
            {
                name: 'metadata',
                file: this.files.metadata,
                data: snapshot.metadata
            }
        ];
    }

    /* =====================================================
       CREATE SNAPSHOT
    ===================================================== */

    createSnapshot(options = {}) {

        const snapshot = this.prepareSnapshot(
            options
        );

        // Save previous contents so a failed snapshot
        // can attempt to restore the previous file set.
        const previous = new Map();

        const written = [];

        try {

            for (const item of this.snapshotFiles(snapshot)) {

                previous.set(
                    item.name,
                    this.read(item.file)
                );

                this.write(
                    item.file,
                    item.data
                );

                written.push(item);
            }

            this.stats.snapshots++;

            return {
                success: true,
                timestamp: snapshot.timestamp,
                transactions: snapshot.mempool.length,
                queueItems: snapshot.queue.length
            };

        } catch (error) {

            let rollbackError = null;

            for (const item of written.reverse()) {

                try {

                    const oldData = previous.get(
                        item.name
                    );

                    if (oldData === null) {

                        if (fs.existsSync(item.file)) {
                            fs.unlinkSync(item.file);
                        }

                    } else {

                        this.write(
                            item.file,
                            oldData
                        );
                    }

                } catch (restoreError) {

                    rollbackError = restoreError;
                }
            }

            const failure = new Error(
                `SNAPSHOT_FAILED: ${error.message}`
            );

            if (rollbackError) {
                failure.rollbackError =
                    rollbackError.message;
            }

            throw failure;
        }
    }

    /* =====================================================
       RESTORE SNAPSHOT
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

        const backupRoot = path.join(
            this.baseDir,
            'backup'
        );

        fs.mkdirSync(
            backupRoot,
            { recursive: true }
        );

        const backupDir = path.join(
            backupRoot,

            `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`
        );

        fs.mkdirSync(backupDir, {
            recursive: false,
            mode: 0o700
        });

        try {

            const copied = [];

            for (const file of Object.values(this.files)) {

                if (!fs.existsSync(file)) {
                    continue;
                }

                // Verify source before copying.
                this.read(file);

                const destination = path.join(
                    backupDir,
                    path.basename(file)
                );

                fs.copyFileSync(
                    file,
                    destination
                );

                // Verify copied file.
                this.read(destination);

                copied.push(
                    path.basename(file)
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
       VALIDATE BACKUP DIRECTORY
    ===================================================== */

    validateBackupDirectory(backupDir) {

        if (
            typeof backupDir !== 'string' ||
            !backupDir.trim()
        ) {
            throw new Error(
                'INVALID_BACKUP_DIRECTORY'
            );
        }

        const backupRoot = path.join(
            this.baseDir,
            'backup'
        );

        const resolvedBackup = path.resolve(
            backupDir
        );

        const relative = path.relative(
            backupRoot,
            resolvedBackup
        );

        if (
            relative === '..' ||
            relative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relative) ||
            relative === ''
        ) {
            throw new Error(
                'INVALID_BACKUP_PATH'
            );
        }

        if (
            !fs.existsSync(resolvedBackup) ||
            !fs.statSync(resolvedBackup).isDirectory()
        ) {
            throw new Error(
                'BACKUP_NOT_FOUND'
            );
        }

        const realRoot = fs.realpathSync(
            backupRoot
        );

        const realBackup = fs.realpathSync(
            resolvedBackup
        );

        const realRelative = path.relative(
            realRoot,
            realBackup
        );

        if (
            realRelative === '..' ||
            realRelative.startsWith(`..${path.sep}`) ||
            path.isAbsolute(realRelative)
        ) {
            throw new Error(
                'INVALID_BACKUP_PATH'
            );
        }

        return resolvedBackup;
    }

    /* =====================================================
       RESTORE BACKUP
    ===================================================== */

    restoreBackup(backupDir) {

        const resolvedBackup =
            this.validateBackupDirectory(
                backupDir
            );

        const candidates = [];

        // Validate every backup file before changing
        // any existing storage file.
        for (const file of Object.values(this.files)) {

            const backupFile = path.join(
                resolvedBackup,
                path.basename(file)
            );

            if (!fs.existsSync(backupFile)) {
                continue;
            }

            const data = this.read(backupFile);

            candidates.push({
                target: file,
                backup: backupFile,
                data
            });
        }

        if (candidates.length === 0) {

            throw new Error(
                'BACKUP_CONTAINS_NO_STORAGE_FILES'
            );
        }

        const previous = new Map();

        const restored = [];

        try {

            for (const item of candidates) {

                previous.set(
                    item.target,
                    this.read(item.target)
                );

                const temporaryFile =
                    this.createTemporaryPath(
                        item.target,
                        'restore'
                    );

                try {

                    fs.copyFileSync(
                        item.backup,
                        temporaryFile
                    );

                    // Validate temporary copy.
                    this.read(temporaryFile);

                    this.validateFilePath(
                        item.target
                    );

                    fs.renameSync(
                        temporaryFile,
                        item.target
                    );

                    restored.push(item.target);

                } catch (error) {

                    if (fs.existsSync(temporaryFile)) {
                        fs.unlinkSync(temporaryFile);
                    }

                    throw error;
                }
            }

            this.stats.restores++;

            return {
                success: true,

                restored: restored.map(file =>
                    path.basename(file)
                )
            };

        } catch (error) {

            let rollbackError = null;

            for (const target of restored.reverse()) {

                try {

                    const oldData = previous.get(target);

                    if (oldData === null) {

                        if (fs.existsSync(target)) {
                            fs.unlinkSync(target);
                        }

                    } else {

                        this.write(
                            target,
                            oldData
                        );
                    }

                } catch (restoreError) {

                    rollbackError = restoreError;
                }
            }

            this.stats.failedRestores++;

            const failure = new Error(
                `BACKUP_RESTORE_FAILED: ${error.message}`
            );

            if (rollbackError) {
                failure.rollbackError =
                    rollbackError.message;
            }

            throw failure;
        }
    }

    /* =====================================================
       CLEAR STORAGE FILES
    ===================================================== */

    clear() {

        let removed = 0;

        for (const file of Object.values(this.files)) {

            const target = this.validateFilePath(
                file
            );

            if (fs.existsSync(target)) {

                fs.unlinkSync(target);

                removed++;
            }
        }

        return {
            success: true,
            removed
        };
    }

    /* =====================================================
       STORAGE HEALTH
    ===================================================== */

    health() {

        const files = {};

        for (const [name, file] of Object.entries(
            this.files
        )) {

            files[name] = {
                exists: false,
                readable: false,
                valid: false,
                error: null
            };

            try {

                const target =
                    this.validateFilePath(file);

                if (!fs.existsSync(target)) {
                    continue;
                }

                files[name].exists = true;

                this.read(target);

                files[name].readable = true;
                files[name].valid = true;

            } catch (error) {

                files[name].error = error.message;
            }
        }

        const healthy = Object.values(files).every(
            file =>
                !file.exists ||
                file.valid
        );

        return {
            version: '4.2.0',

            status: healthy
                ? 'healthy'
                : 'degraded',

            storage: this.baseDir,

            files
        };
    }

    /* =====================================================
       STATISTICS
    ===================================================== */

    statistics() {

        let pendingTransactions = null;

        let mempoolError = null;

        try {

            pendingTransactions =
                this.loadMempool().length;

        } catch (error) {

            mempoolError = error.message;
        }

        let totalBytes = 0;

        const fileSizes = {};

        for (const [name, file] of Object.entries(
            this.files
        )) {

            try {

                if (fs.existsSync(file)) {

                    const size =
                        fs.statSync(file).size;

                    fileSizes[name] = size;

                    totalBytes += size;

                } else {

                    fileSizes[name] = 0;
                }

            } catch (_) {

                fileSizes[name] = null;
            }
        }

        return {
            version: '4.2.0',

            pendingTransactions,

            mempoolError,

            storage: this.baseDir,

            storageBytes: totalBytes,

            storageKB: Number(
                (totalBytes / 1024).toFixed(2)
            ),

            fileSizes,

            ...this.stats
        };
    }

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    getConfig() {

        return {
            baseDir: this.baseDir,
            files: {
                ...this.files
            }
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

module.exports = persistence;
module.exports.BXPersistence = BXPersistence;
