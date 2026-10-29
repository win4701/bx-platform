
"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP REGISTRY
Version: 4.2.0
====================================================

Responsibilities:
- Register application services
- Resolve registered services
- Prevent accidental service replacement
- Manage registry lifecycle
- Expose registry health and statistics

====================================================
*/

class Registry {

    constructor(options = {}) {

        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Registry options must be an object"
            );
        }

        this.services = new Map();

        this.allowOverwrite =
            options.allowOverwrite !== false;

        this.closed = false;

        this.createdAt = new Date().toISOString();

        this.lastModifiedAt = null;
    }

    /*
    ==========================================
    VALIDATE NAME
    ==========================================
    */

    _validateName(name) {

        if (
            typeof name !== "string" ||
            name.trim().length === 0
        ) {
            throw new TypeError(
                "Service name must be a non-empty string"
            );
        }

        return name.trim();
    }

    /*
    ==========================================
    ASSERT OPEN
    ==========================================
    */

    _assertOpen() {

        if (this.closed) {
            throw new Error(
                "Registry is closed"
            );
        }
    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(name, service) {

        this._assertOpen();

        const serviceName = this._validateName(name);

        if (
            service === null ||
            (
                typeof service !== "object" &&
                typeof service !== "function"
            )
        ) {
            throw new TypeError(
                `Invalid service: ${serviceName}`
            );
        }

        if (
            this.services.has(serviceName) &&
            !this.allowOverwrite
        ) {
            throw new Error(
                `Service already registered: ${serviceName}`
            );
        }

        this.services.set(
            serviceName,
            service
        );

        this.lastModifiedAt = new Date().toISOString();

        return service;
    }

    /*
    ==========================================
    REGISTER MANY
    ==========================================
    */

    registerMany(services = {}) {

        this._assertOpen();

        if (
            services === null ||
            typeof services !== "object" ||
            Array.isArray(services)
        ) {
            throw new TypeError(
                "registerMany expects an object"
            );
        }

        const entries = Object.entries(services);

        // Validate all entries before modifying the registry.
        for (const [name, service] of entries) {

            this._validateName(name);

            if (
                service === null ||
                (
                    typeof service !== "object" &&
                    typeof service !== "function"
                )
            ) {
                throw new TypeError(
                    `Invalid service: ${name}`
                );
            }

            if (
                this.services.has(name) &&
                !this.allowOverwrite
            ) {
                throw new Error(
                    `Service already registered: ${name}`
                );
            }
        }

        for (const [name, service] of entries) {
            this.services.set(name, service);
        }

        if (entries.length > 0) {
            this.lastModifiedAt = new Date().toISOString();
        }

        return this;
    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(name) {

        const serviceName = this._validateName(name);

        return this.services.get(serviceName);
    }

    /*
    ==========================================
    REQUIRE
    ==========================================
    */

    require(name) {

        const serviceName = this._validateName(name);

        if (!this.services.has(serviceName)) {
            throw new Error(
                `Service not registered: ${serviceName}`
            );
        }

        return this.services.get(serviceName);
    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        const serviceName = this._validateName(name);

        return this.services.has(serviceName);
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        this._assertOpen();

        const serviceName = this._validateName(name);

        const removed = this.services.delete(serviceName);

        if (removed) {
            this.lastModifiedAt = new Date().toISOString();
        }

        return removed;
    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this._assertOpen();

        const hadServices = this.services.size > 0;

        this.services.clear();

        if (hadServices) {
            this.lastModifiedAt = new Date().toISOString();
        }

        return true;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(
            this.services.keys()
        );
    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.services.size;
    }

    /*
    ==========================================
    CLOSE
    ==========================================
    */

    close() {

        this.closed = true;

        return true;
    }

    /*
    ==========================================
    REOPEN
    ==========================================
    */

    reopen() {

        this.closed = false;

        return true;
    }

    /*
    ==========================================
    DETAILS
    ==========================================
    */

    details() {

        return {

            names: this.list(),

            count: this.count(),

            closed: this.closed,

            allowOverwrite: this.allowOverwrite,

            createdAt: this.createdAt,

            lastModifiedAt: this.lastModifiedAt

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            healthy: !this.closed,

            status: this.closed
                ? "CLOSED"
                : "ACTIVE",

            services: this.count(),

            registered: this.list(),

            allowOverwrite: this.allowOverwrite

        };
    }

}

module.exports = Registry;
