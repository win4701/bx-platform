"use strict";

/*
==================================================
BXS NETWORK
BRIDGE STORAGE
Version: 5.0.0
==================================================
*/

class BXBridgeStorage {

    constructor(database) {

        this.db = database;

    }

    /*
    ==========================================
    CREATE
    ==========================================
    */

    async saveTransfer(
        transfer
    ) {

        return this.db.transfers.insert(
            transfer
        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    async getTransfer(
        id
    ) {

        return this.db.transfers.findOne({
            id
        });

    }

    /*
    ==========================================
    UPDATE
    ==========================================
    */

    async updateTransfer(
        id,
        updates
    ) {

        return this.db.transfers.update(
            { id },
            updates
        );

    }

    /*
    ==========================================
    DELETE
    ==========================================
    */

    async deleteTransfer(
        id
    ) {

        return this.db.transfers.delete({
            id
        });

    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    async transfersByStatus(
        status
    ) {

        return this.db.transfers.findMany({
            status
        });

    }

    async pendingTransfers() {

        return this.transfersByStatus(
            "PENDING"
        );

    }

    async processingTransfers() {

        return this.transfersByStatus(
            "PROCESSING"
        );

    }

    async confirmedTransfers() {

        return this.transfersByStatus(
            "CONFIRMED"
        );

    }

    async completedTransfers() {

        return this.transfersByStatus(
            "COMPLETED"
        );

    }

    async failedTransfers() {

        return this.transfersByStatus(
            "FAILED"
        );

    }

    /*
    ==========================================
    TX HASH
    ==========================================
    */

    async findByTxHash(
        txHash
    ) {

        return this.db.transfers.findOne({
            txHash
        });

    }

    /*
    ==========================================
    ADDRESS HISTORY
    ==========================================
    */

    async addressHistory(
        address
    ) {

        return this.db.transfers.findMany({

            $or: [

                {
                    sender:
                        address
                },

                {
                    recipient:
                        address
                }

            ]

        });

    }

    /*
    ==========================================
    NETWORK HISTORY
    ==========================================
    */

    async networkHistory(
        network
    ) {

        return this.db.transfers.findMany({

            $or: [

                {
                    sourceChain:
                        network
                },

                {
                    destinationChain:
                        network
                }

            ]

        });

    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    async cleanupFailed(
        olderThan
    ) {

        return this.db.transfers.deleteMany({

            status:
                "FAILED",

            createdAt: {

                $lt:
                    olderThan

            }

        });

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    async statistics() {

        const pending =
            await this.pendingTransfers();

        const processing =
            await this.processingTransfers();

        const completed =
            await this.completedTransfers();

        const failed =
            await this.failedTransfers();

        return {

            pending:
                pending.length,

            processing:
                processing.length,

            completed:
                completed.length,

            failed:
                failed.length,

            total:

                pending.length +

                processing.length +

                completed.length +

                failed.length

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        try {

            await this.db.ping();

            return {

                online: true,

                timestamp:
                    Date.now()

            };

        }

        catch (error) {

            return {

                online: false,

                error:
                    error.message

            };

        }

    }

}

module.exports =
    BXBridgeStorage;
