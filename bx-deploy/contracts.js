"use strict";

/*
====================================================
BXS NETWORK
DEPLOY CONTRACTS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Contracts {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.contracts =
            new Map();

        this.metrics = {

            deployed: 0,

            upgraded: 0,

            verified: 0,

            removed: 0

        };

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(data = {}) {

        const contract = {

            id:
                crypto.randomUUID(),

            name:
                data.name ||

                "Contract",

            network:
                data.network ||

                "local",

            address:
                data.address ||

                null,

            bytecode:
                data.bytecode ||

                null,

            abi:
                data.abi ||

                [],

            provider:
                data.provider ||

                "local",

            version:
                data.version ||

                "1.0.0",

            status:
                "DEPLOYED",

            metadata:
                data.metadata ||

                {},

            deployedAt:
                Date.now()

        };

        const provider =

            this.providers
                ?.get?.(

                    contract.provider

                );

        if (

            provider?.deployContract

        ) {

            const result =

                await provider.deployContract(

                    contract

                );

            Object.assign(

                contract,

                result

            );

        }

        this.contracts.set(

            contract.id,

            contract

        );

        this.metrics.deployed++;

        await this.persist();

        return contract;

    }

    /*
    ==========================================
    UPGRADE
    ==========================================
    */

    async upgrade(

        id,

        changes = {}

    ) {

        const contract =
            this.get(id);

        if (!contract) {

            return null;

        }

        Object.assign(

            contract,

            changes,

            {

                upgradedAt:
                    Date.now()

            }

        );

        this.metrics.upgraded++;

        await this.persist();

        return contract;

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verify(id) {

        const contract =
            this.get(id);

        if (!contract) {

            return false;

        }

        const provider =

            this.providers
                ?.get?.(

                    contract.provider

                );

        if (

            provider?.verifyContract

        ) {

            const ok =

                await provider.verifyContract(

                    contract

                );

            if (ok) {

                contract.verified =
                    true;

                contract.verifiedAt =
                    Date.now();

                this.metrics.verified++;

            }

            await this.persist();

            return ok;

        }

        contract.verified =
            true;

        contract.verifiedAt =
            Date.now();

        this.metrics.verified++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    async remove(id) {

        const contract =
            this.get(id);

        if (!contract) {

            return false;

        }

        this.contracts.delete(id);

        this.metrics.removed++;

        await this.persist();

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.contracts.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.contracts.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.contracts.values()

        );

    }

    /*
    ==========================================
    VERIFIED
    ==========================================
    */

    verified() {

        return this.list()

            .filter(

                contract =>

                    contract.verified

            );

    }

    /*
    ==========================================
    SEARCH
    ==========================================
    */

    search(keyword) {

        keyword =

            String(keyword)

                .toLowerCase();

        return this.list()

            .filter(

                contract =>

                    contract.name
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    contract.network
                        .toLowerCase()
                        .includes(keyword)

                    ||

                    contract.version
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

            "deploy.contracts",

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

            "deploy.contracts",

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

            total:
                this.contracts.size,

            deployed:
                this.metrics.deployed,

            upgraded:
                this.metrics.upgraded,

            verified:
                this.metrics.verified,

            removed:
                this.metrics.removed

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

            service:
                "deploy-contracts",

            contracts:
                this.contracts.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Contracts;
