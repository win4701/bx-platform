"use strict";

/*
====================================================
BXS NETWORK
DEPLOY TARGETS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Targets {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.providers =
            options.providers;

        this.config =
            options.config || {};

        this.targets =
            new Map();

        this.metrics = {

            registered: 0,

            deployments: 0,

            succeeded: 0,

            failed: 0,

            enabled: 0,

            disabled: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    async register(data = {}) {

        const target = {

            id:
                data.id ||

                crypto.randomUUID(),

            name:
                data.name,

            provider:
                data.provider ||

                "local",

            endpoint:
                data.endpoint ||

                null,

            environment:
                data.environment ||

                "development",

            enabled:
                true,

            metadata:
                data.metadata ||

                {},

            createdAt:
                Date.now()

        };

        this.targets.set(

            target.id,

            target

        );

        this.metrics.registered++;

        this.metrics.enabled++;

        await this.persist();

        return target;

    }

    /*
    ==========================================
    DEPLOY
    ==========================================
    */

    async deploy(request = {}) {

        const target =

            this.get(

                request.target

            );

        if (

            !target ||

            !target.enabled

        ) {

            this.metrics.failed++;

            return {

                success: false,

                error:
                    "TARGET_NOT_AVAILABLE"

            };

        }

        this.metrics.deployments++;

        try {

            const provider =

                this.providers
                    ?.get?.(

                        target.provider

                    );

            let result = {

                success: true

            };

            if (

                provider?.deploy

            ) {

                result =

                    await provider.deploy(

                        request,

                        target

                    );

            }

            if (

                result.success

            ) {

                this.metrics.succeeded++;

            }

            else {

                this.metrics.failed++;

            }

            return {

                id:

                    crypto.randomUUID(),

                target:

                    target.name,

                provider:

                    target.provider,

                deployedAt:

                    Date.now(),

                ...result

            };

        }

        catch (error) {

            this.metrics.failed++;

            return {

                success: false,

                error:
                    error.message

            };

        }

    }

    /*
    ==========================================
    ENABLE
    ==========================================
    */

    async enable(id) {

        const target =
            this.get(id);

        if (!target) {

            return false;

        }

        if (!target.enabled) {

            target.enabled = true;

            this.metrics.enabled++;

            if (

                this.metrics.disabled > 0

            ) {

                this.metrics.disabled--;

            }

        }

        return true;

    }

    /*
    ==========================================
    DISABLE
    ==========================================
    */

    async disable(id) {

        const target =
            this.get(id);

        if (!target) {

            return false;

        }

        if (target.enabled) {

            target.enabled = false;

            this.metrics.disabled++;

            if (

                this.metrics.enabled > 0

            ) {

                this.metrics.enabled--;

            }

        }

        return true;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(id) {

        return this.targets.get(id)

            || null;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(id) {

        return this.targets.has(id);

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(

            this.targets.values()

        );

    }

    /*
    ==========================================
    ENABLED
    ==========================================
    */

    enabled() {

        return this.list()

            .filter(

                target =>

                    target.enabled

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

                target =>

                    target.name
                        ?.toLowerCase()
                        .includes(keyword)

                    ||

                    target.provider
                        ?.toLowerCase()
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

            "deploy.targets",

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

            "deploy.targets",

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
                this.targets.size,

            enabled:
                this.enabled().length,

            deployments:
                this.metrics.deployments,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed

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
                "deploy-targets",

            targets:
                this.targets.size,

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Targets;
