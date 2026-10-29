
"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP STARTUP
Version: 4.2.0
====================================================

Responsibilities:
- Coordinate application startup
- Initialize and start Bootstrap
- Support shared Bootstrap instances
- Prevent duplicate startup operations
- Track startup state and errors
- Expose status and health information

====================================================
*/

const Bootstrap = require("./bootstrap");

class Startup {

    constructor(options = {}) {

        if (
            !options ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Startup options must be an object"
            );
        }

        if (options.bootstrap !== undefined) {

            if (
                !options.bootstrap ||
                typeof options.bootstrap.start !== "function" ||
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

            const bootstrapOptions =
                options.bootstrapOptions || options;

            this.bootstrap = new Bootstrap(
                bootstrapOptions
            );

            this.ownsBootstrap = true;
        }

        this.running = false;

        this.completed = false;

        this.state = "IDLE";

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

        if (this.completed && this.running) {
            return this.status();
        }

        if (this._runPromise) {
            return this._runPromise;
        }

        this._runPromise = (async () => {

            this.state = "STARTING";

            this.lastError = null;

            this.startedAt = new Date().toISOString();

            try {

                await this.bootstrap.start();

                this.running = true;

                this.completed = true;

                this.state = "RUNNING";

                this.completedAt = new Date().toISOString();

                return this.status();

            } catch (error) {

                this.running = false;

                this.completed = false;

                this.state = "FAILED";

                this.lastError = {
                    name: error.name || "Error",
                    message: error.message || String(error),
                    timestamp: new Date().toISOString()
                };

                throw error;

            } finally {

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

            state: this.state,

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

        let bootstrapHealth;

        try {

            bootstrapHealth = this.bootstrap.health();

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

        const bootstrapHealthy =
            bootstrapHealth?.bootstrap?.healthy ??
            bootstrapHealth?.healthy ??
            false;

        const healthy =
            this.running &&
            this.state === "RUNNING" &&
            bootstrapHealthy &&
            !this.lastError;

        return {

            healthy,

            status: this.state,

            startup: {
                running: this.running,
                completed: this.completed,
                startedAt: this.startedAt,
                completedAt: this.completedAt
            },

            bootstrap: bootstrapHealth,

            lastError: this.lastError

        };
    }

}

module.exports = Startup;
