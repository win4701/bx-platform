"use strict";

/*
====================================================
BXS NETWORK
LOCAL DEPLOYMENT PROVIDER
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const crypto = require("crypto");
const path = require("path");

class LocalProvider {

    constructor(options = {}) {

        this.root =

            options.root ||

            process.cwd();

        this.workspace =

            options.workspace ||

            path.join(

                this.root,

                "workspace"

            );

        this.running =

            new Map();

        this.statisticsData = {

            deployments: 0,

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

        const location =

            path.join(

                this.workspace,

                target.name ||

                "deployment"

            );

        await fs.mkdir(

            location,

            {

                recursive: true

            }

        );

        const deployment = {

            id,

            provider:
                "local",

            location,

            target:
                target.name,

            status:
                "DEPLOYED",

            createdAt:
                Date.now()

        };

        this.running.set(

            id,

            deployment

        );

        this.statisticsData.deployments++;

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

        return {

            success: true,

            removed:

                resource.id

        };

    }

    /*
    ==========================================
    DEPLOY CONTRACT
    ==========================================
    */

    async deployContract(contract) {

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

            size: 0,

            file:

                path.join(

                    this.workspace,

                    `${backup.name}.zip`

                )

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

            latency: 0,

            deployments:

                this.running.size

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
                "local",

            statistics:

                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = LocalProvider;
