"use strict";

/*
=====================================================
BXS NETWORK
MEMPOOL PERSISTENCE ENGINE
Version: 2.0.0
=====================================================
*/

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

class BXPersistence {

    constructor(config = {}) {

        this.baseDir =
            config.baseDir ||

            path.join(
                process.cwd(),
                "storage",
                "mempool"
            );

        this.files = {

            mempool:
                path.join(
                    this.baseDir,
                    "mempool.json"
                ),

            queue:
                path.join(
                    this.baseDir,
                    "queue.json"
                ),

            nonce:
                path.join(
                    this.baseDir,
                    "nonce.json"
                ),

            metadata:
                path.join(
                    this.baseDir,
                    "metadata.json"
                )

        };

        this.ensureDirectory();

    }

    /* =====================================================
       DIRECTORY
    ===================================================== */

    ensureDirectory() {

        if (

            !fs.existsSync(
                this.baseDir
            )

        ) {

            fs.mkdirSync(

                this.baseDir,

                { recursive: true }

            );

        }

    }

    /* =====================================================
       HASH
    ===================================================== */

    checksum(data) {

        return crypto

            .createHash("sha256")

            .update(

                JSON.stringify(data)

            )

            .digest("hex");

    }

    /* =====================================================
       WRITE FILE
    ===================================================== */

    write(file, data) {

        const payload = {

            timestamp:
                Date.now(),

            checksum:
                this.checksum(data),

            data

        };

        fs.writeFileSync(

            file,

            JSON.stringify(
                payload,
                null,
                2
            )

        );

        return true;

    }

    /* =====================================================
       READ FILE
    ===================================================== */

    read(file) {

        if (

            !fs.existsSync(file)

        ) {

            return null;

        }

        const raw =

            fs.readFileSync(
                file,
                "utf8"
            );

        const payload =
            JSON.parse(raw);

        const hash =
            this.checksum(
                payload.data
            );

        if (

            hash !==
            payload.checksum

        ) {

            throw new Error(
                "Persistence checksum mismatch"
            );

        }

        return payload.data;

    }

    /* =====================================================
       MEMPOOL
    ===================================================== */

    saveMempool(mempool) {

        return this.write(

            this.files.mempool,

            mempool

        );

    }

    loadMempool() {

        return this.read(

            this.files.mempool

        ) || [];

    }

    /* =====================================================
       QUEUE
    ===================================================== */

    saveQueue(queue) {

        return this.write(

            this.files.queue,

            queue

        );

    }

    loadQueue() {

        return this.read(

            this.files.queue

        ) || [];

    }

    /* =====================================================
       NONCE
    ===================================================== */

    saveNonceState(state) {

        return this.write(

            this.files.nonce,

            state

        );

    }

    loadNonceState() {

        return this.read(

            this.files.nonce

        ) || {};

    }

    /* =====================================================
       METADATA
    ===================================================== */

    saveMetadata(meta) {

        return this.write(

            this.files.metadata,

            meta

        );

    }

    loadMetadata() {

        return this.read(

            this.files.metadata

        ) || {};

    }

    /* =====================================================
       SNAPSHOT
    ===================================================== */

    createSnapshot({

        mempool,
        queue,
        nonce

    }) {

        this.saveMempool(
            mempool
        );

        this.saveQueue(
            queue
        );

        this.saveNonceState(
            nonce
        );

        this.saveMetadata({

            snapshotAt:
                Date.now(),

            transactions:
                mempool.length

        });

        return true;

    }

    /* =====================================================
       RESTORE
    ===================================================== */

    restore() {

        return {

            mempool:
                this.loadMempool(),

            queue:
                this.loadQueue(),

            nonce:
                this.loadNonceState(),

            metadata:
                this.loadMetadata()

        };

    }

    /* =====================================================
       BACKUP
    ===================================================== */

    backup() {

        const backupDir =

            path.join(

                this.baseDir,

                "backup",

                String(Date.now())

            );

        fs.mkdirSync(

            backupDir,

            { recursive: true }

        );

        Object.values(
            this.files
        ).forEach(file => {

            if (

                fs.existsSync(file)

            ) {

                const name =
                    path.basename(
                        file
                    );

                fs.copyFileSync(

                    file,

                    path.join(
                        backupDir,
                        name
                    )

                );

            }

        });

        return backupDir;

    }

    /* =====================================================
       CLEANUP
    ===================================================== */

    clear() {

        Object.values(
            this.files
        ).forEach(file => {

            if (

                fs.existsSync(file)

            ) {

                fs.unlinkSync(
                    file
                );

            }

        });

    }

    /* =====================================================
       HEALTH
    ===================================================== */

    health() {

        return {

            storage:
                this.baseDir,

            mempool:
                fs.existsSync(
                    this.files.mempool
                ),

            queue:
                fs.existsSync(
                    this.files.queue
                ),

            nonce:
                fs.existsSync(
                    this.files.nonce
                ),

            metadata:
                fs.existsSync(
                    this.files.metadata
                )

        };

    }

    /* =====================================================
       STATS
    ===================================================== */

    statistics() {

        const mempool =
            this.loadMempool();

        return {

            pendingTransactions:
                mempool.length,

            storage:
                this.baseDir

        };

    }

}

module.exports =
    new BXPersistence();
