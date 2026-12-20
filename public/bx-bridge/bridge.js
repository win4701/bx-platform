
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");

class Bridge extends EventEmitter {

    constructor(options = {}) {
        super();

        this.transfers = options.transfers;
        this.relayer = options.relayer;
        this.validators = options.validators;
        this.proof = options.proof;
        this.messages = options.messages;
        this.networks = options.networks;
        this.assets = options.assets;
        this.adapters = options.adapters;
        this.api = options.api;
        this.storage = options.storage;
        this.cache = options.cache;

        this.config = options.config || {};

        this.started = false;
        this.startedAt = null;
        this.stopping = false;
        this.lifecyclePromise = null;

        this.metrics = {
            transfers: 0,
            deposits: 0,
            withdrawals: 0,
            relayed: 0,
            verified: 0,
            failed: 0,
            messagesSent: 0,
            messagesReceived: 0,
            startCount: 0,
            stopCount: 0
        };

        this.components = [
            ["networks", this.networks],
            ["adapters", this.adapters],
            ["relayer", this.relayer]
        ];
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    isEnabled(section) {
        return this.config?.[section]?.ENABLED !== false;
    }

    ensureAvailable(component, method, errorCode) {
        if (typeof component?.[method] !== "function") {
            const error = new Error(errorCode);
            error.code = errorCode;
            throw error;
        }
    }

    emitSafe(event, payload) {
        try {
            this.emit(event, payload);
        } catch (error) {
            this.emit("listenerError", {
                event,
                message: error.message
            });
        }
    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {
        if (this.started) {
            return true;
        }

        if (this.lifecyclePromise) {
            return this.lifecyclePromise;
        }

        if (this.config.ENABLED === false) {
            throw new Error("BRIDGE_DISABLED");
        }

        this.lifecyclePromise = this._startInternal();

        try {
            return await this.lifecyclePromise;
        } finally {
            this.lifecyclePromise = null;
        }
    }

    async _startInternal() {
        const initialized = [];

        try {
            if (this.isEnabled("NETWORKS")) {
                this.ensureAvailable(
                    this.networks,
                    "initialize",
                    "NETWORKS_INITIALIZER_REQUIRED"
                );

                await this.networks.initialize();
                initialized.push("networks");
            }

            if (this.isEnabled("ASSETS")) {
                await this.assets?.initialize?.();
            }

            if (this.isEnabled("BRIDGE")) {
                await this.adapters?.initialize?.();
                initialized.push("adapters");
            }

            if (this.isEnabled("RELAYER")) {
                await this.relayer?.start?.();
                initialized.push("relayer");
            }

            this.started = true;
            this.stopping = false;
            this.startedAt = Date.now();

            this.metrics.startCount++;

            this.emitSafe("started", {
                startedAt: this.startedAt,
                version: "4.2.0"
            });

            return true;

        } catch (error) {
            await this._rollbackStart(initialized);

            this.started = false;
            this.startedAt = null;

            this.metrics.failed++;

            this.emitSafe("startFailed", {
                message: error.message,
                code: error.code || "BRIDGE_START_FAILED"
            });

            throw error;
        }
    }

    async _rollbackStart(initialized) {
        const operations = {
            relayer: () => this.relayer?.stop?.(),
            adapters: () => this.adapters?.shutdown?.()
        };

        for (const name of initialized.reverse()) {
            try {
                await operations[name]?.();
            } catch (error) {
                this.emitSafe("rollbackError", {
                    component: name,
                    message: error.message
                });
            }
        }
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {
        if (!this.started && !this.lifecyclePromise) {
            return true;
        }

        if (this.lifecyclePromise) {
            await this.lifecyclePromise.catch(() => {});
        }

        if (this.stopping) {
            return true;
        }

        this.stopping = true;

        const errors = [];

        const operations = [
            ["relayer", () => this.relayer?.stop?.()],
            ["adapters", () => this.adapters?.shutdown?.()]
        ];

        for (const [name, operation] of operations) {
            try {
                await operation();
            } catch (error) {
                errors.push({
                    component: name,
                    message: error.message
                });
            }
        }

        this.started = false;
        this.startedAt = null;
        this.stopping = false;

        this.metrics.stopCount++;

        this.emitSafe("stopped", {
            timestamp: Date.now(),
            errors
        });

        if (errors.length) {
            const error = new Error("BRIDGE_STOP_INCOMPLETE");
            error.code = "BRIDGE_STOP_INCOMPLETE";
            error.details = errors;
            throw error;
        }

        return true;
    }

    /*
    ==========================================
    TRANSFER
    ==========================================
    */

    async transfer(request) {
        this.ensureRunning();

        this.ensureAvailable(
            this.transfers,
            "transfer",
            "TRANSFER_ENGINE_UNAVAILABLE"
        );

        try {
            const result = await this.transfers.transfer(request);

            this.metrics.transfers++;

            this.emitSafe("transfer", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            this.emitSafe("transferFailed", {
                message: error.message
            });
            throw error;
        }
    }

    /*
    ==========================================
    DEPOSIT
    ==========================================
    */

    async deposit(request) {
        this.ensureRunning();

        this.ensureAvailable(
            this.transfers,
            "deposit",
            "TRANSFER_ENGINE_UNAVAILABLE"
        );

        try {
            const result = await this.transfers.deposit(request);

            this.metrics.deposits++;

            this.emitSafe("deposit", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    WITHDRAW
    ==========================================
    */

    async withdraw(request) {
        this.ensureRunning();

        this.ensureAvailable(
            this.transfers,
            "withdraw",
            "TRANSFER_ENGINE_UNAVAILABLE"
        );

        try {
            const result = await this.transfers.withdraw(request);

            this.metrics.withdrawals++;

            this.emitSafe("withdraw", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    VERIFY PROOF
    ==========================================
    */

    async verify(proof) {
        this.ensureAvailable(
            this.proof,
            "verify",
            "PROOF_ENGINE_UNAVAILABLE"
        );

        try {
            const valid = await this.proof.verify(proof);

            if (valid) {
                this.metrics.verified++;
            } else {
                this.metrics.failed++;
            }

            this.emitSafe("proofVerified", {
                valid
            });

            return valid;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    RELAY MESSAGE
    ==========================================
    */

    async relay(message) {
        this.ensureRunning();

        this.ensureAvailable(
            this.relayer,
            "relay",
            "RELAYER_UNAVAILABLE"
        );

        try {
            const result = await this.relayer.relay(message);

            if (result?.status === "SUCCESS") {
                this.metrics.relayed++;
            } else if (result?.status === "FAILED") {
                this.metrics.failed++;
            }

            this.emitSafe("relay", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    SEND MESSAGE
    ==========================================
    */

    async send(message) {
        this.ensureRunning();

        this.ensureAvailable(
            this.messages,
            "send",
            "MESSAGE_ENGINE_UNAVAILABLE"
        );

        try {
            const result = await this.messages.send(message);

            this.metrics.messagesSent++;

            this.emitSafe("messageSent", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    RECEIVE MESSAGE
    ==========================================
    */

    async receive(message) {
        this.ensureRunning();

        this.ensureAvailable(
            this.messages,
            "receive",
            "MESSAGE_ENGINE_UNAVAILABLE"
        );

        try {
            const result = await this.messages.receive(message);

            this.metrics.messagesReceived++;

            this.emitSafe("messageReceived", result);

            return result;

        } catch (error) {
            this.metrics.failed++;
            throw error;
        }
    }

    /*
    ==========================================
    NETWORK
    ==========================================
    */

    network(name) {
        return this.networks?.get?.(name) || null;
    }

    /*
    ==========================================
    ASSET
    ==========================================
    */

    asset(symbol) {
        return this.assets?.get?.(symbol) || null;
    }

    /*
    ==========================================
    ADAPTER
    ==========================================
    */

    adapter(network) {
        return this.adapters?.get?.(network) || null;
    }

    /*
    ==========================================
    API
    ==========================================
    */

    routes() {
        return this.api?.routes?.() || [];
    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {
        return {
            bridge: this.status(),

            relayer: this.relayer?.statistics?.() || null,
            validators: this.validators?.statistics?.() || null,
            transfers: this.transfers?.statistics?.() || null,
            proofs: this.proof?.statistics?.() || null,
            messages: this.messages?.statistics?.() || null,
            networks: this.networks?.statistics?.() || null,
            assets: this.assets?.statistics?.() || null,

            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    RUNNING GUARD
    ==========================================
    */

    ensureRunning() {
        if (!this.started || this.stopping) {
            const error = new Error("BRIDGE_NOT_RUNNING");
            error.code = "BRIDGE_NOT_RUNNING";
            throw error;
        }
    }

    /*
    ==========================================
    STATUS
    ==========================================
    */

    status() {
        return {
            running: this.started,
            stopping: this.stopping,

            uptime: this.started
                ? Date.now() - this.startedAt
                : 0,

            startedAt: this.startedAt,
            version: "4.2.0"
        };
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        return {
            ...this.metrics
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: this.started,
            service: "bridge",
            version: "4.2.0",

            uptime: this.started
                ? Date.now() - this.startedAt
                : 0,

            components: {
                networks: Boolean(this.networks),
                adapters: Boolean(this.adapters),
                transfers: Boolean(this.transfers),
                relayer: Boolean(this.relayer),
                validators: Boolean(this.validators),
                proof: Boolean(this.proof),
                messages: Boolean(this.messages),
                assets: Boolean(this.assets)
            },

            statistics: this.statistics(),
            timestamp: Date.now()
        };
    }

}

module.exports = Bridge;
