"use strict";

/*
====================================================
BXS NETWORK
STUDIO CONSOLE ENGINE
Version: 4.2.0
====================================================
*/

const vm = require("vm");

class StudioConsole {

    constructor(options = {}) {

        this.chain =
            options.chain;

        this.wallet =
            options.wallet;

        this.validator =
            options.validator;

        this.consensus =
            options.consensus;

        this.identity =
            options.identity;

        this.indexer =
            options.indexer;

        this.explorer =
            options.explorer;

        this.monitoring =
            options.monitoring;

        this.security =
            options.security;

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.history = [];

        this.metrics = {

            executed: 0,

            succeeded: 0,

            failed: 0

        };

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async execute(code = "") {

        const context = {

            chain:
                this.chain,

            wallet:
                this.wallet,

            validator:
                this.validator,

            consensus:
                this.consensus,

            identity:
                this.identity,

            indexer:
                this.indexer,

            explorer:
                this.explorer,

            monitoring:
                this.monitoring,

            security:
                this.security,

            console

        };

        try {

            const script =
                new vm.Script(code);

            const result =
                await script.runInNewContext(

                    context,

                    {

                        timeout: 5000

                    }

                );

            this.metrics.executed++;

            this.metrics.succeeded++;

            this.history.push({

                code,

                success: true,

                result,

                timestamp:
                    Date.now()

            });

            return {

                success: true,

                result

            };

        }

        catch (error) {

            this.metrics.executed++;

            this.metrics.failed++;

            this.history.push({

                code,

                success: false,

                error:
                    error.message,

                timestamp:
                    Date.now()

            });

            return {

                success: false,

                error:
                    error.message

            };

        }

    }

    /*
    ==========================================
    EVALUATE
    ==========================================
    */

    async evaluate(code) {

        return this.execute(code);

    }

    /*
    ==========================================
    HISTORY
    ==========================================
    */

    commands() {

        return this.history;

    }

    /*
    ==========================================
    CLEAR HISTORY
    ==========================================
    */

    clear() {

        this.history = [];

        return true;

    }

    /*
    ==========================================
    LAST COMMAND
    ==========================================
    */

    last() {

        return this.history.at(-1)

            || null;

    }

    /*
    ==========================================
    SAVE HISTORY
    ==========================================
    */

    async save() {

        if (!this.storage) {

            return false;

        }

        await this.storage.set(

            "studio.console.history",

            this.history

        );

        return true;

    }

    /*
    ==========================================
    LOAD HISTORY
    ==========================================
    */

    async load() {

        if (!this.storage) {

            return [];

        }

        const history =

            await this.storage.get(

                "studio.console.history"

            );

        if (history) {

            this.history = history;

        }

        return this.history;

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

            "studio.console",

            this.history

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            commands:
                this.history.length,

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
    STATUS
    ==========================================
    */

    status() {

        return {

            online: true,

            commands:
                this.history.length,

            last:

                this.last()

                    ?.timestamp ||

                null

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
                "studio-console",

            history:
                this.history.length,

            timestamp:
                Date.now()

        };

    }

}

module.exports = StudioConsole;
