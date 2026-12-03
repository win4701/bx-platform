"use strict";

/*
====================================================
BXS NETWORK
SDK PROVIDER
Version: 4.2.0
====================================================
*/

class Provider {
    constructor(options = {}) {
        this.current = {
            name: options.provider || "local",
            network: options.network || "mainnet",
            endpoint: options.endpoint || "http://localhost:3000"
        };
        this.authenticated = false;
    }

    set(options = {}) {
        if (!options || typeof options !== "object" || Array.isArray(options)) {
            throw new TypeError("Provider options must be an object.");
        }
        this.current = { ...this.current, ...options };
        return this.current;
    }

    get() { return { ...this.current }; }
    name() { return this.current.name; }
    network() { return this.current.network; }
    endpoint() { return this.current.endpoint; }

    login(credentials = {}) {
        if (!credentials || typeof credentials !== "object" || Array.isArray(credentials)) {
            throw new TypeError("Credentials must be an object.");
        }
        const token = credentials.token || credentials.accessToken;
        if (!token) {
            throw new Error("Provider.login requires a token or accessToken; credential exchange is not configured.");
        }
        this.authenticated = true;
        return { authenticated: true, token };
    }

    logout() {
        this.authenticated = false;
        return { authenticated: false };
    }

    reset() {
        this.current = {
            name: "local",
            network: "mainnet",
            endpoint: "http://localhost:3000"
        };
        this.authenticated = false;
        return this.get();
    }

    health() {
        return {
            module: "provider",
            version: "4.2.0",
            provider: this.current.name,
            network: this.current.network,
            endpoint: this.current.endpoint,
            authenticated: this.authenticated
        };
    }
}

module.exports = Provider;
