"use strict";

/*
====================================================
BXS NETWORK
DEPLOY HOOKS MANAGER
Version: 3.0.0
====================================================
*/

const crypto = require("crypto");

class Hooks {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.hooks = {

            beforeDeploy: [],

            afterDeploy: [],

            beforeBuild: [],

            afterBuild: [],

            beforeRollback: [],

            afterRollback: [],

            beforeRestore: [],

            afterRestore: [],

            beforeBackup: [],

            afterBackup: []

        };

        this.metrics = {

            registered: 0,

            executed: 0,

            succeeded: 0,

            failed: 0

        };

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(event, callback) {

        if (

            !this.hooks[event]

        ) {

            this.hooks[event] = [];

        }

        const hook = {

            id:
                crypto.randomUUID(),

            callback,

            createdAt:
                Date.now()

        };

        this.hooks[event].push(hook);

        this.metrics.registered++;

        return hook.id;

    }

    /*
    ==========================================
    UNREGISTER
    ==========================================
    */

    unregister(event, id) {

        if (

            !this.hooks[event]

        ) {

            return false;

        }

        const before =

            this.hooks[event].length;

        this.hooks[event] =

            this.hooks[event]

                .filter(

                    hook =>

                        hook.id !== id

                );

        return before !==

            this.hooks[event].length;

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(

        event,

        context = {}

    ) {

        const hooks =

            this.hooks[event]

            || [];

        const results = [];

        for (

            const hook

            of hooks

        ) {

            try {

                const result =

                    await hook.callback(

                        context

                    );

                results.push({

                    id:
                        hook.id,

                    success:
                        true,

                    result

                });

                this.metrics.executed++;

                this.metrics.succeeded++;

            }

            catch (error) {

                results.push({

                    id:
                        hook.id,

                    success:
                        false,

                    error:
                        error.message

                });

                this.metrics.executed++;

                this.metrics.failed++;

            }

        }

        return results;

    }

    /*
    ==========================================
    SHORTCUT METHODS
    ==========================================
    */

    beforeDeploy(ctx) {

        return this.execute(

            "beforeDeploy",

            ctx

        );

    }

    afterDeploy(ctx) {

        return this.execute(

            "afterDeploy",

            ctx

        );

    }

    beforeBuild(ctx) {

        return this.execute(

            "beforeBuild",

            ctx

        );

    }

    afterBuild(ctx) {

        return this.execute(

            "afterBuild",

            ctx

        );

    }

    beforeRollback(ctx) {

        return this.execute(

            "beforeRollback",

            ctx

        );

    }

    afterRollback(ctx) {

        return this.execute(

            "afterRollback",

            ctx

        );

    }

    beforeBackup(ctx) {

        return this.execute(

            "beforeBackup",

            ctx

        );

    }

    afterBackup(ctx) {

        return this.execute(

            "afterBackup",

            ctx

        );

    }

    beforeRestore(ctx) {

        return this.execute(

            "beforeRestore",

            ctx

        );

    }

    afterRestore(ctx) {

        return this.execute(

            "afterRestore",

            ctx

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear(event) {

        if (

            event

        ) {

            this.hooks[event] = [];

            return true;

        }

        for (

            const key

            in this.hooks

        ) {

            this.hooks[key] = [];

        }

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list(event = null) {

        if (

            event

        ) {

            return this.hooks[event]

                || [];

        }

        return this.hooks;

    }

    /*
    ==========================================
    STORAGE
    ==========================================
    */

    async persist() {

        if (

            !this.storage

        ) {

            return;

        }

        await this.storage.set(

            "deploy.hooks",

            Object.keys(

                this.hooks

            )

        );

    }

    /*
    ==========================================
    CACHE
    ==========================================
    */

    async warmCache() {

        if (

            !this.cache

        ) {

            return;

        }

        await this.cache.set(

            "deploy.hooks",

            Object.keys(

                this.hooks

            )

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            events:

                Object.keys(

                    this.hooks

                ).length,

            registered:
                this.metrics.registered,

            executed:
                this.metrics.executed,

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
                "deploy-hooks",

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Hooks;
