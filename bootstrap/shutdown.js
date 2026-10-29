
"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP SHUTDOWN
Version: 4.2.0
====================================================

Responsibilities:
- Coordinate application shutdown
- Use the active Bootstrap instance
- Prevent duplicate shutdown operations
- Expose shutdown status and health
- Preserve compatibility with existing usage

====================================================
*/

const Bootstrap = require("./bootstrap");

class Shutdown {

    constructor(options = {}) {

        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Shutdown options must be an object"
            );
        }

        /*
        Use the existing Bootstrap instance whenever
        it is provided by the application.
        */

        if (options.bootstrap !== undefined) {

            if (
                !options.bootstrap ||
                typeof options.bootstrap.stop !== "function" ||
                typeof options.bootstrap.status !== "function" ||
                typeof options.bootstrap.health !== "function"
            ) {
                throw new TypeError(
                    "Invalid Bootstrap instance"
                );
            }

            this.bootstrap = options.bootstrap;

            this.ownsBootstrap = false;

        } else {

            /*
            Backward compatibility.
            This creates a separate Bootstrap instance.
            It does not automatically control another
            running Bootstrap instance.
            */

            const bootstrapOptions =
                options.bootstrapOptions || options;

            this.bootstrap = new Bootstrap(
                bootstrapOptions
            );

            this.ownsBootstrap = true;
        }

        this.running = false;

        this.completed = false;

        this.lastError = null;

        this.startedAt = null;

        this.completedAt = null;

        this._runPromise = null;
    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run() {

        if (this.completed) {
            return this.status();
        }

        if (this._runPromise) {
            return this._runPromise;
        }

        this._runPromise = (async () => {

            this.running = true;

            this.startedAt = new Date().toISOString();

            this.lastError = null;

            try {

                await this.bootstrap.stop();

                this.completed = true;

                this.completedAt = new Date().toISOString();

                return this.status();

            } catch (error) {

                this.lastError = {
                    name: error.name || "Error",
                    message: error.message || String(error),
                    timestamp: new Date().toISOString()
                };

                throw error;

            } finally {

                this.running = false;

                this._runPromise = null;

            }

        })();

        return this._runPromise;
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            running: this.running,

            completed: this.completed,

            ownsBootstrap: this.ownsBootstrap,

            startedAt: this.startedAt,

            completedAt: this.completedAt,

            lastError: this.lastError,

            bootstrap: this.bootstrap.status()

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let bootstrapHealth = null;

        let healthy = false;

        try {

            bootstrapHealth = this.bootstrap.health();

            healthy = !this.running &&
                !this.lastError &&
                (
                    this.completed
                        ? true
                        : Boolean(bootstrapHealth)
                );

        } catch (error) {

            return {

                healthy: false,

                status: "ERROR",

                error: {
                    name: error.name || "Error",
                    message: error.message || String(error)
                }

            };
        }

        return {

            healthy,

            status: this.running
                ? "STOPPING"
                : this.completed
                    ? "STOPPED"
                    : "READY",

            shutdown: {
                running: this.running,
                completed: this.completed
            },

            bootstrap: bootstrapHealth,

            lastError: this.lastError

        };
    }

}

module.exports = Shutdown;
