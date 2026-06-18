"use strict";

/*
====================================================
BXS NETWORK
STATE SNAPSHOTS ENGINE
Version: 1.0.0
====================================================
*/

const crypto = require("crypto");

class SnapshotsState {

    constructor() {

        this.snapshots =
            new Map();

    }

    /*
    ==========================================
    CREATE SNAPSHOT
    ==========================================
    */

    create(
        height,
        state
    ) {

        const snapshot = {

            id:
                crypto.randomUUID(),

            height,

            stateRoot:
                state.stateRoot ||

                crypto
                    .createHash(
                        "sha256"
                    )
                    .update(
                        JSON.stringify(
                            state
                        )
                    )
                    .digest("hex"),

            state,

            createdAt:
                Date.now()

        };

        this.snapshots.set(

            height,

            snapshot

        );

        return snapshot;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(
        height
    ) {

        return this.snapshots.has(
            height
        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(
        height
    ) {

        return (

            this.snapshots.get(
                height
            ) ||

            null

        );

    }

    /*
    ==========================================
    LATEST
    ==========================================
    */

    latest() {

        const heights =

            Array.from(
                this.snapshots.keys()
            )

            .sort(
                (a, b) => b - a
            );

        if (
            heights.length === 0
        ) {

            return null;

        }

        return this.snapshots.get(
            heights[0]
        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    delete(
        height
    ) {

        return this.snapshots.delete(
            height
        );

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    restore(
        height
    ) {

        const snapshot =
            this.get(
                height
            );

        if (!snapshot) {

            throw new Error(
                "Snapshot not found"
            );

        }

        return snapshot.state;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    verify(
        height
    ) {

        const snapshot =
            this.get(
                height
            );

        if (!snapshot) {

            return false;

        }

        const hash =

            crypto

                .createHash(
                    "sha256"
                )

                .update(

                    JSON.stringify(
                        snapshot.state
                    )

                )

                .digest("hex");

        return (

            hash ===
            snapshot.stateRoot

        );

    }

    /*
    ==========================================
    EXPORT
    ==========================================
    */

    export(
        height
    ) {

        const snapshot =
            this.get(
                height
            );

        if (!snapshot) {

            return null;

        }

        return JSON.stringify(
            snapshot
        );

    }

    /*
    ==========================================
    IMPORT
    ==========================================
    */

    import(
        payload
    ) {

        const snapshot =

            JSON.parse(
                payload
            );

        this.snapshots.set(

            snapshot.height,

            snapshot

        );

        return snapshot;

    }

    /*
    ==========================================
    PRUNE
    ==========================================
    */

    prune(
        keepLast = 20
    ) {

        const heights =

            Array.from(
                this.snapshots.keys()
            )

            .sort(
                (a, b) => b - a
            );

        if (

            heights.length <=
            keepLast

        ) {

            return 0;

        }

        let removed = 0;

        for (

            let i = keepLast;

            i < heights.length;

            i++

        ) {

            this.snapshots.delete(
                heights[i]
            );

            removed++;

        }

        return removed;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.snapshots.values()

        ).map(snapshot => ({

            id:
                snapshot.id,

            height:
                snapshot.height,

            stateRoot:
                snapshot.stateRoot,

            createdAt:
                snapshot.createdAt

        }));

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        const latest =
            this.latest();

        return {

            totalSnapshots:

                this.snapshots.size,

            latestHeight:

                latest
                    ?.height || 0,

            latestStateRoot:

                latest
                    ?.stateRoot || null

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

            latest:
                this.latest()
                    ?.height || 0,

            timestamp:
                Date.now()

        };

    }

}

module.exports =
    SnapshotsState;
