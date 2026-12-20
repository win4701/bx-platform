
"use strict";

/*
====================================================
BXS NETWORK
BRIDGE API ENGINE
Version: 4.2.0
====================================================
*/

class BridgeAPI {

    constructor(options = {}) {
        this.bridge = options.bridge;
        this.transfers = options.transfers;
        this.relayer = options.relayer;
        this.validators = options.validators;
        this.proof = options.proof;
        this.messages = options.messages;
        this.networks = options.networks;
        this.assets = options.assets;

        this.config = options.config || {};

        this.initialized = true;
        this.createdAt = Date.now();
    }

    /*
    ==========================================
    INTERNAL HELPERS
    ==========================================
    */

    requireMethod(component, method, code) {
        if (typeof component?.[method] !== "function") {
            const error = new Error(code);
            error.code = code;
            throw error;
        }
    }

    async invoke(component, method, ...args) {
        this.requireMethod(
            component,
            method,
            `BRIDGE_API_METHOD_UNAVAILABLE:${method}`
        );

        return component[method](...args);
    }

    list(component, method = "list") {
        if (typeof component?.[method] !== "function") {
            return [];
        }

        return component[method]() || [];
    }

    statistics(component) {
        if (typeof component?.statistics !== "function") {
            return null;
        }

        return component.statistics();
    }

    /*
    ==========================================
    BRIDGE LIFECYCLE
    ==========================================
    */

    async start() {
        return this.invoke(this.bridge, "start");
    }

    async stop() {
        return this.invoke(this.bridge, "stop");
    }

    async bridgeStatus() {
        return this.invoke(this.bridge, "status");
    }

    async bridgeHealth() {
        return this.invoke(this.bridge, "health");
    }

    /*
    ==========================================
    TRANSFERS
    ==========================================
    */

    async transfer(request) {
        return this.invoke(
            this.transfers,
            "transfer",
            request
        );
    }

    async deposit(request) {
        return this.invoke(
            this.transfers,
            "deposit",
            request
        );
    }

    async withdraw(request) {
        return this.invoke(
            this.transfers,
            "withdraw",
            request
        );
    }

    async transferStatus(id) {
        return this.invoke(
            this.transfers,
            "get",
            id
        );
    }

    async transferExists(id) {
        return this.invoke(
            this.transfers,
            "exists",
            id
        );
    }

    async transferList() {
        return this.list(this.transfers);
    }

    async pendingTransfers() {
        return this.list(this.transfers, "pending");
    }

    async completedTransfers() {
        return this.list(this.transfers, "completed");
    }

    async failedTransfers() {
        return this.list(this.transfers, "failed");
    }

    async transferStatistics() {
        return this.statistics(this.transfers);
    }

    /*
    ==========================================
    RELAYER
    ==========================================
    */

    async relay(message) {
        return this.invoke(
            this.relayer,
            "relay",
            message
        );
    }

    async relayQueue() {
        return this.list(this.relayer, "pending");
    }

    async relayStatus(id) {
        return this.invoke(
            this.relayer,
            "get",
            id
        );
    }

    async relayHistory() {
        return this.list(this.relayer);
    }

    async retryRelay(id) {
        return this.invoke(
            this.relayer,
            "retry",
            id
        );
    }

    async relayerStatistics() {
        return this.statistics(this.relayer);
    }

    /*
    ==========================================
    VALIDATORS
    ==========================================
    */

    async validator(address) {
        return this.invoke(
            this.validators,
            "get",
            address
        );
    }

    async validatorList() {
        return this.list(this.validators);
    }

    async activeValidators() {
        return this.list(this.validators, "active");
    }

    async suspendedValidators() {
        return this.list(this.validators, "suspended");
    }

    async slashedValidators() {
        return this.list(this.validators, "slashed");
    }

    async validatorStatistics() {
        return this.statistics(this.validators);
    }

    /*
    ==========================================
    PROOFS
    ==========================================
    */

    async createProof(data) {
        return this.invoke(
            this.proof,
            "create",
            data
        );
    }

    async verifyProof(id) {
        return this.invoke(
            this.proof,
            "verify",
            id
        );
    }

    async proofStatus(id) {
        return this.invoke(
            this.proof,
            "get",
            id
        );
    }

    async proofList() {
        return this.list(this.proof);
    }

    async proofStatistics() {
        return this.statistics(this.proof);
    }

    /*
    ==========================================
    MESSAGES
    ==========================================
    */

    async send(message) {
        return this.invoke(
            this.messages,
            "send",
            message
        );
    }

    async receive(message) {
        return this.invoke(
            this.messages,
            "receive",
            message
        );
    }

    async deliverMessage(id) {
        return this.invoke(
            this.messages,
            "deliver",
            id
        );
    }

    async messageStatus(id) {
        return this.invoke(
            this.messages,
            "get",
            id
        );
    }

    async messageList() {
        return this.list(this.messages);
    }

    async pendingMessages() {
        return this.list(this.messages, "pending");
    }

    async messageStatistics() {
        return this.statistics(this.messages);
    }

    /*
    ==========================================
    NETWORKS
    ==========================================
    */

    async networksList() {
        return this.list(this.networks);
    }

    async network(id) {
        return this.invoke(
            this.networks,
            "get",
            id
        );
    }

    async enabledNetworks() {
        return this.list(this.networks, "enabled");
    }

    async connectedNetworks() {
        return this.list(this.networks, "connected");
    }

    async networkStatistics() {
        return this.statistics(this.networks);
    }

    /*
    ==========================================
    ASSETS
    ==========================================
    */

    async assetsList() {
        return this.list(this.assets);
    }

    async asset(symbol) {
        return this.invoke(
            this.assets,
            "get",
            symbol
        );
    }

    async assetStatistics() {
        return this.statistics(this.assets);
    }

    /*
    ==========================================
    DASHBOARD
    ==========================================
    */

    async dashboard() {
        return {
            bridge: this.bridge?.health?.() || null,

            transfers: this.statistics(this.transfers),
            relayer: this.statistics(this.relayer),
            validators: this.statistics(this.validators),
            proofs: this.statistics(this.proof),
            messages: this.statistics(this.messages),
            networks: this.statistics(this.networks),
            assets: this.statistics(this.assets),

            timestamp: Date.now(),
            version: "4.2.0"
        };
    }

    /*
    ==========================================
    ROUTES
    ==========================================
    */

    routes() {
        return [
            "/api/bridge",
            "/api/bridge/dashboard",
            "/api/bridge/health",

            "/api/transfers",
            "/api/transfers/:id",
            "/api/deposit",
            "/api/withdraw",

            "/api/relayer",

            "/api/validators",

            "/api/proofs",
            "/api/proofs/verify",

            "/api/messages",

            "/api/networks",

            "/api/assets"
        ];
    }

    /*
    ==========================================
    VERSION
    ==========================================
    */

    version() {
        return {
            name: "BXS Bridge API",
            version: "4.2.0",
            createdAt: this.createdAt
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        const components = {
            bridge: Boolean(this.bridge),
            transfers: Boolean(this.transfers),
            relayer: Boolean(this.relayer),
            validators: Boolean(this.validators),
            proof: Boolean(this.proof),
            messages: Boolean(this.messages),
            networks: Boolean(this.networks),
            assets: Boolean(this.assets)
        };

        const available = Object.values(components)
            .filter(Boolean).length;

        return {
            online: available > 0,
            service: "bridge-api",
            version: "4.2.0",

            initialized: this.initialized,

            components: {
                available,
                total: Object.keys(components).length,
                details: components
            },

            endpoints: this.routes().length,
            timestamp: Date.now()
        };
    }

}

module.exports = BridgeAPI;
