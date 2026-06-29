"use strict";

/*
====================================================
BXS NETWORK
GOOGLE CLOUD PLATFORM DEPLOYMENT PROVIDER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class GCPProvider {

    constructor(options = {}) {

        this.project =
            options.project ||

            "bxs-network";

        this.region =
            options.region ||

            "us-central1";

        this.zone =
            options.zone ||

            "us-central1-a";

        this.cluster =
            options.cluster ||

            "bxs-cluster";

        this.running =
            new Map();

        this.statisticsData = {

            deployments: 0,

            instances: 0,

            backups: 0,

            restores: 0,

            migrations: 0,

            verifications: 0

        };

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(request = {}, target = {}) {

        const id =
            crypto.randomUUID();

        const deployment = {

            id,

            provider:
                "gcp",

            project:
                this.project,

            region:
                this.region,

            zone:
                this.zone,

            cluster:
                this.cluster,

            target:
                target.name ||

                "default",

            instanceId:

                "gcp-" +

                crypto
                    .randomBytes(8)
                    .toString("hex"),

            status:
                "RUNNING",

            createdAt:
                Date.now()

        };

        this.running.set(

            id,

            deployment

        );

        this.statisticsData.deployments++;

        this.statisticsData.instances++;

        return {

            success: true,

            deployment

        };

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(resource) {

        this.running.delete(

            resource.id

        );

        return {

            success: true

        };

    }

    /*
    ==========================================
    DEPLOY CONTRACT
    ==========================================
    */

    async deployContract() {

        return {

            address:

                "0x" +

                crypto
                    .randomBytes(20)
                    .toString("hex"),

            tx:

                crypto
                    .randomBytes(32)
                    .toString("hex")

        };

    }

    /*
    ==========================================
    VERIFY CONTRACT
    ==========================================
    */

    async verifyContract() {

        this.statisticsData
            .verifications++;

        return true;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify() {

        this.statisticsData
            .verifications++;

        return {

            success: true

        };

    }

    /*
    ==========================================
    MIGRATION
    ==========================================
    */

    async migrate() {

        this.statisticsData
            .migrations++;

        return {

            success: true

        };

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback() {

        return {

            success: true

        };

    }

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    async backup(backup) {

        this.statisticsData
            .backups++;

        return {

            bucket:

                "bxs-backups",

            object:

                `${backup.name}.tar.gz`,

            size: 0

        };

    }

    /*
    ==========================================
    RESTORE
    ==========================================
    */

    async restore() {

        this.statisticsData
            .restores++;

        return {

            success: true

        };

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    async health() {

        return {

            online: true,

            healthy: true,

            provider:
                "gcp",

            project:
                this.project,

            region:
                this.region,

            deployments:
                this.running.size,

            latency: 0

        };

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.running.has(id);

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.running.get(id)

            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.running.values()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            running:
                this.running.size,

            ...this.statisticsData

        };

    }

    /*
    ==========================================
    HEALTH STATUS
    ==========================================
    */

    healthStatus() {

        return {

            online: true,

            provider:
                "gcp",

            project:
                this.project,

            region:
                this.region,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = GCPProvider;
