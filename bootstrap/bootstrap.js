
"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP
Version: 4.2.0
====================================================

Responsibilities:
- Initialize Core and Server
- Manage application lifecycle
- Handle startup and shutdown failures
- Prevent duplicate lifecycle operations
- Expose runtime status and health

====================================================
*/

const config = require("../config");
const Core = require("../core");
const Server = require("../server");

class Bootstrap {

    constructor(options = {}) {

        this.config = {
            ...config,
            ...options
        };

        this.core = null;
        this.server = null;

        this.started = false;
        this.initialized = false;

        this.state = "IDLE";
        this.lastError = null;

        this._lifecyclePromise = null;
        this._stopping = false;
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    _setState(state) {
        this.state = state;
    }

    _getError(error) {

        if (!error) {
            return null;
        }

        return {
            name: error.name || "Error",
            message: error.message || String(error)
        };
    }

    _assertComponent(component, name) {

        if (
            !component ||
            (
                typeof component !== "object" &&
                typeof component !== "function"
            )
        ) {
            throw new Error(
                `${name} initialization returned an invalid component`
            );
        }
    }

    async _shutdownCore() {

        if (
            this.core &&
            typeof this.core.shutdown === "function"
        ) {
            await this.core.shutdown();
        }
    }

    async _stopServer() {

        if (
            this.server &&
            typeof this.server.stop === "function"
        ) {
            await this.server.stop();
        }
    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        if (this.initialized) {
            return this;
        }

        if (this._lifecyclePromise) {
            return this._lifecyclePromise;
        }

        this._lifecyclePromise = (async () => {

            this._setState("INITIALIZING");
            this.lastError = null;

            try {

                this.core = new Core(this.config);
                this._assertComponent(this.core, "Core");

                this.server = new Server(this.config);
                this._assertComponent(this.server, "Server");

                if (
                    typeof this.core.initialize === "function"
                ) {
                    await this.core.initialize();
                }

                this.initialized = true;

                this._setState("INITIALIZED");

                return this;

            } catch (error) {

                this.lastError = this._getError(error);

                this._setState("FAILED");

                try {
                    await this._shutdownCore();
                } catch (cleanupError) {
                    this.lastError.cleanup = this._getError(
                        cleanupError
                    );
                }

                this.core = null;
                this.server = null;
                this.initialized = false;

                throw error;

            } finally {

                this._lifecyclePromise = null;

            }

        })();

        return this._lifecyclePromise;
    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {

        if (this.started) {
            return this;
        }

        if (this._lifecyclePromise) {
            throw new Error(
                "A Bootstrap lifecycle operation is already running"
            );
        }

        this._lifecyclePromise = (async () => {

            this._setState("STARTING");
            this.lastError = null;

            try {

                if (!this.initialized) {
                    await this.initialize();
                }

                if (
                    this.server &&
                    typeof this.server.start === "function"
                ) {
                    await this.server.start();
                }

                this.started = true;

                this._setState("RUNNING");

                return this;

            } catch (error) {

                this.lastError = this._getError(error);

                this._setState("FAILED");

                try {
                    await this._stopServer();
                } catch (cleanupError) {
                    this.lastError.cleanup = this._getError(
                        cleanupError
                    );
                }

                try {
                    await this._shutdownCore();
                } catch (cleanupError) {
                    this.lastError.coreCleanup = this._getError(
                        cleanupError
                    );
                }

                this.started = false;
                this.initialized = false;

                throw error;

            } finally {

                this._lifecyclePromise = null;

            }

        })();

        return this._lifecyclePromise;
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        if (
            !this.initialized &&
            !this.started
        ) {
            this._setState("STOPPED");
            return this;
        }

        if (this._lifecyclePromise) {
            throw new Error(
                "A Bootstrap lifecycle operation is already running"
            );
        }

        if (this._stopping) {
            return this;
        }

        this._stopping = true;

        this._lifecyclePromise = (async () => {

            this._setState("STOPPING");

            const errors = [];

            try {

                try {
                    await this._stopServer();
                } catch (error) {
                    errors.push(error);
                }

                try {
                    await this._shutdownCore();
                } catch (error) {
                    errors.push(error);
                }

                this.started = false;
                this.initialized = false;

                if (errors.length > 0) {

                    this.lastError = {
                        message: "Bootstrap shutdown failed",
                        errors: errors.map(error =>
                            this._getError(error)
                        )
                    };

                    this._setState("FAILED");

                    throw new AggregateError(
                        errors,
                        "One or more Bootstrap components failed to stop"
                    );
                }

                this.core = null;
                this.server = null;

                this.lastError = null;

                this._setState("STOPPED");

                return this;

            } finally {

                this._lifecyclePromise = null;
                this._stopping = false;

            }

        })();

        return this._lifecyclePromise;
    }

    /*
    ==========================================
    RESTART
    ==========================================
    */

    async restart() {

        await this.stop();

        return this.start();
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {

        return {

            state: this.state,

            started: this.started,

            initialized: this.initialized,

            version: this.config.version || "4.2.0",

            network:
                this.config.network?.name ||
                "mainnet",

            lastError: this.lastError

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let coreHealth = null;
        let serverHealth = null;

        try {

            if (
                this.core &&
                typeof this.core.health === "function"
            ) {
                coreHealth = this.core.health();
            }

        } catch (error) {

            coreHealth = {
                healthy: false,
                error: this._getError(error)
            };

        }

        try {

            if (
                this.server &&
                typeof this.server.health === "function"
            ) {
                serverHealth = this.server.health();
            }

        } catch (error) {

            serverHealth = {
                healthy: false,
                error: this._getError(error)
            };

        }

        const healthy =
            this.state === "RUNNING" &&
            this.started &&
            !this.lastError;

        return {

            bootstrap: {
                healthy,
                state: this.state,
                initialized: this.initialized,
                started: this.started
            },

            core: coreHealth,

            server: serverHealth,

            lastError: this.lastError

        };
    }

}

module.exports = Bootstrap;
