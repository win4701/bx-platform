"use strict";

/*
====================================================
BXS NETWORK
DEPLOYMENT ENGINE
Version: 4.2.0
====================================================
*/

const crypto = require("crypto");

class Deployments {

    constructor(options = {}) {

        this.chain =
            options.chain;

        this.wallet =
            options.wallet;

        this.contracts =
            options.contracts;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.monitoring =
            options.monitoring;

        this.config =
            options.config || {};

        this.deployments =
            new Map();

        this.metrics = {

            deployed: 0,

            succeeded: 0,

            failed: 0,

            rolledBack: 0

        };

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(

        contractId,

        network = "mainnet"

    ) {

        const contract =

            this.contracts
                ?.get(contractId);

        if (!contract) {

            throw new Error(
                "CONTRACT_NOT_FOUND"
            );

        }

        if (

            contract.status !==
            "DEPLOYED"

        ) {

            await this.contracts.deploy(

                contractId,

                network

            );

        }

        const deployment = {

            id:
                crypto.randomUUID(),

            contractId,

            contract:
                contract.name,

            address:
                contract.address,

            network,

            txHash:

                crypto

                    .randomBytes(32)

                    .toString("hex"),

            blockHeight:

                await this.chain
                    ?.height?.()

                ||

                0,

            status:
                "SUCCESS",

            deployedAt:
                Date.now()

        };

        this.deployments.set(

            deployment.id,

            deployment

        );

        this.metrics.deployed++;

        this.metrics.succeeded++;

        await this.persist();

        return deployment;

    }

    /*
    ==========================================
    ROLLBACK
    ==========================================
    */

    async rollback(id) {

        const deployment =
            this.get(id);

        if (!deployment) {

            return false;

        }

        deployment.status =
            "ROLLED_BACK";

        deployment.rollbackAt =
            Date.now();

        this.metrics.rolledBack++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const deployment =
            this.get(id);

        if (!deployment) {

            return false;

        }

        return deployment.status ===
            "SUCCESS";

    }

    /*
    ==========================================
    FAIL
    ==========================================
    */

    async fail(

        id,

        reason

    ) {

        const deployment =
            this.get(id);

        if (!deployment) {

            return false;

        }

        deployment.status =
            "FAILED";

        deployment.reason =
            reason;

        deployment.failedAt =
            Date.now();

        this.metrics.failed++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.deployments.get(id)

            || null;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.deployments.values()

        );

    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network(name) {

        return this.list()

            .filter(

                deployment =>

                    deployment.network ===
                    name

            );

    }

    /*
    ==========================================
    CONTRACT
    ==========================================
    */

    contract(contractId) {

        return this.list()

            .filter(

                deployment =>

                    deployment.contractId ===
                    contractId

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =
            keyword.toLowerCase();

        return this.list()

            .filter(

                deployment =>

                    deployment.contract
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    deployment.address
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    deployment.txHash
                        .toLowerCase()
                        .includes(keyword)

            );

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (!this.storage) {

            return;

        }

        await this.storage.set(

            "studio.deployments",

            this.list()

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

            "studio.deployments",

            this.list()

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            deployments:
                this.deployments.size,

            successful:
                this.metrics.succeeded,

            failed:
                this.metrics.failed,

            rolledBack:
                this.metrics.rolledBack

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

            deployments:
                this.deployments.size,

            successRate:

                this.metrics.deployed === 0

                    ? 100

                    : Number(

                        (

                            this.metrics.succeeded /

                            this.metrics.deployed

                        )

                        * 100

                    ).toFixed(2),

            timestamp:
                Date.now()

        };

    }

}

module.exports =  Deployments;
