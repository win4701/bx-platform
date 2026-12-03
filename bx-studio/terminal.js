"use strict";

/*
====================================================
BXS NETWORK
STUDIO TERMINAL ENGINE
Version: 4.2.0
====================================================
*/

const { exec } = require("child_process");
const os = require("os");

class Terminal {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config || {};

        this.history = [];

        this.environment = {

            platform:
                os.platform(),

            architecture:
                os.arch(),

            hostname:
                os.hostname(),

            node:
                process.version

        };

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

    execute(

        command,

        options = {}

    ) {

        if (this.config.ALLOW_RAW_COMMANDS !== true) {
            return Promise.resolve({
                success: false,
                error: "RAW_COMMAND_EXECUTION_DISABLED",
                stdout: "",
                stderr: "Enable config.ALLOW_RAW_COMMANDS explicitly only in a trusted environment."
            });
        }

        return new Promise(

            resolve => {

                exec(

                    command,

                    {

                        cwd:

                            options.cwd ||

                            process.cwd(),

                        timeout: Math.min(
                            Math.max(Number(options.timeout) || Number(this.config.EXECUTION_TIMEOUT) || 30000, 1000),
                            Number(this.config.MAX_EXECUTION_TIMEOUT) || 120000
                        ),

                        maxBuffer:

                            10 * 1024 * 1024

                    },

                    (

                        error,

                        stdout,

                        stderr

                    ) => {

                        this.metrics.executed++;

                        const record = {

                            command,

                            success:
                                !error,

                            stdout,

                            stderr,

                            timestamp:
                                Date.now()

                        };

                        this.history.push(record);
                        const historyLimit = Math.max(1, Number(this.config.HISTORY_LIMIT) || 200);
                        if (this.history.length > historyLimit) {
                            this.history.splice(0, this.history.length - historyLimit);
                        }

                        if (error) {

                            this.metrics.failed++;

                            return resolve({

                                success:
                                    false,

                                error:
                                    error.message,

                                stdout,

                                stderr

                            });

                        }

                        this.metrics.succeeded++;

                        resolve({

                            success:
                                true,

                            stdout,

                            stderr

                        });

                    }

                );

            }

        );

    }

    /*
    ==========================================
    SCRIPT
    ==========================================
    */

    async script(file) {

        return this.execute(

            `node "${file}"`

        );

    }

    /*
    ==========================================
    NPM
    ==========================================
    */

    async npm(args = "") {

        return this.execute(

            `npm ${args}`

        );

    }

    /*
    ==========================================
    GIT
    ==========================================
    */

    async git(args = "") {

        return this.execute(

            `git ${args}`

        );

    }

    /*
    ==========================================
    DOCKER
    ==========================================
    */

    async docker(args = "") {

        return this.execute(

            `docker ${args}`

        );

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.history = [];

        return true;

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
    LAST
    ==========================================
    */

    last() {

        return this.history.at(-1)

            || null;

    }

    /*
    ==========================================
    ENVIRONMENT
    ==========================================
    */

    info() {

        return {

            ...this.environment,

            cwd:
                process.cwd(),

            pid:
                process.pid

        };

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

            "studio.terminal.history",

            this.history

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

            "studio.terminal",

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

            executed:
                this.metrics.executed,

            succeeded:
                this.metrics.succeeded,

            failed:
                this.metrics.failed,

            history:
                this.history.length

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
                "studio-terminal",

            platform:
                this.environment.platform,

            node:
                this.environment.node,

            timestamp:
                Date.now()

        };

    }

}

module.exports = Terminal;
