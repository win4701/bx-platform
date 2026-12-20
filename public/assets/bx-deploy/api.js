
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY REST API
Version: 4.2.0
====================================================

Features:
- Express 4 and Express 5 async error compatibility.
- Centralized error handling.
- Request ID tracking.
- Service and method validation.
- Request body validation.
- Configurable middleware.
- Configurable CORS/security integration.
- Consistent HTTP error responses.
- Existing route paths preserved.

Security:
- Authentication middleware must be supplied externally.
- Rate limiting must be configured at application level
  or supplied through middleware.
- Request body size limits belong to the parent Express app.
*/

const express = require("express");
const crypto = require("crypto");

class DeployAPI {

    constructor(options = {}) {

        this.deploy = options.deploy || null;
        this.builder = options.builder || null;
        this.registry = options.registry || null;
        this.targets = options.targets || null;
        this.nodes = options.nodes || null;
        this.services = options.services || null;
        this.contracts = options.contracts || null;
        this.health = options.health || null;
        this.backup = options.backup || null;
        this.restore = options.restore || null;

        this.config = {
            exposeErrors: false,
            requestIdHeader: "X-Request-ID",
            maxBodyBytes: 1024 * 1024,
            ...options.config
        };

        this.middleware = {
            beforeRoutes: Array.isArray(options.middleware)
                ? options.middleware
                : [],

            authentication: options.authentication || null,
            authorization: options.authorization || null
        };

        this.metrics = {
            requests: 0,
            errors: 0,
            validationErrors: 0
        };

        this.router = express.Router();

        this._validateConfiguration();
        this._installMiddleware();
        this.routes();
        this._installErrorHandler();
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _validateConfiguration() {

        if (
            !Number.isInteger(this.config.maxBodyBytes) ||
            this.config.maxBodyBytes <= 0
        ) {
            throw new Error(
                "maxBodyBytes must be a positive integer"
            );
        }

        if (
            typeof this.config.requestIdHeader !== "string" ||
            !this.config.requestIdHeader.trim()
        ) {
            throw new Error(
                "Invalid requestIdHeader configuration"
            );
        }

        for (const middleware of this.middleware.beforeRoutes) {

            if (typeof middleware !== "function") {
                throw new Error(
                    "Every middleware entry must be a function"
                );
            }
        }

        for (const middleware of [
            this.middleware.authentication,
            this.middleware.authorization
        ]) {

            if (
                middleware !== null &&
                typeof middleware !== "function"
            ) {
                throw new Error(
                    "Authentication and authorization must be middleware functions"
                );
            }
        }
    }

    /*
    ==========================================
    MIDDLEWARE
    ==========================================
    */

    _installMiddleware() {

        this.router.use((req, res, next) => {

            const suppliedId = req.get(
                this.config.requestIdHeader
            );

            const requestId =
                typeof suppliedId === "string" &&
                /^[a-zA-Z0-9._-]{1,128}$/.test(suppliedId)
                    ? suppliedId
                    : crypto.randomUUID();

            req.requestId = requestId;

            res.set(
                this.config.requestIdHeader,
                requestId
            );

            this.metrics.requests++;

            next();
        });

        for (const middleware of this.middleware.beforeRoutes) {
            this.router.use(middleware);
        }

        if (this.middleware.authentication) {
            this.router.use(this.middleware.authentication);
        }

        if (this.middleware.authorization) {
            this.router.use(this.middleware.authorization);
        }
    }

    /*
    ==========================================
    ASYNC HANDLER
    ==========================================
    */

    _async(handler) {

        return (req, res, next) => {

            Promise.resolve()
                .then(() => handler(req, res, next))
                .catch(next);
        };
    }

    /*
    ==========================================
    SERVICE ACCESS
    ==========================================
    */

    _service(name) {

        const service = this[name];

        if (!service) {
            const error = new Error(
                `Service '${name}' is not configured`
            );

            error.statusCode = 503;
            error.code = "SERVICE_UNAVAILABLE";

            throw error;
        }

        return service;
    }

    async _call(serviceName, methodName, ...args) {

        const service = this._service(serviceName);

        if (typeof service[methodName] !== "function") {

            const error = new Error(
                `Method '${methodName}' is unavailable on '${serviceName}'`
            );

            error.statusCode = 501;
            error.code = "METHOD_NOT_IMPLEMENTED";

            throw error;
        }

        return service[methodName](...args);
    }

    /*
    ==========================================
    REQUEST VALIDATION
    ==========================================
    */

    _body(req) {

        const body = req.body;

        if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {

            this.metrics.validationErrors++;

            const error = new Error(
                "Request body must be a JSON object"
            );

            error.statusCode = 400;
            error.code = "INVALID_REQUEST_BODY";

            throw error;
        }

        let size;

        try {
            size = Buffer.byteLength(
                JSON.stringify(body),
                "utf8"
            );
        } catch {
            size = this.config.maxBodyBytes + 1;
        }

        if (size > this.config.maxBodyBytes) {

            this.metrics.validationErrors++;

            const error = new Error(
                "Request body exceeds configured size limit"
            );

            error.statusCode = 413;
            error.code = "REQUEST_TOO_LARGE";

            throw error;
        }

        return body;
    }

    /*
    ==========================================
    RESPONSE HELPERS
    ==========================================
    */

    _send(res, result, status = 200) {

        if (result === undefined) {
            return res.status(204).end();
        }

        return res.status(status).json(result);
    }

    /*
    ==========================================
    ROUTE REGISTRATION
    ==========================================
    */

    _get(path, handler) {

        this.router.get(
            path,
            this._async(handler)
        );
    }

    _post(path, handler) {

        this.router.post(
            path,
            this._async(async (req, res) => {

                const body = this._body(req);

                return handler(req, res, body);
            })
        );
    }

    /*
    ==========================================
    ROUTES
    ==========================================
    */

    routes() {

        /*
        ------------------------------------------
        HEALTH
        ------------------------------------------
        */

        this._get("/health", async (req, res) => {

            const result = await this._call(
                "deploy",
                "healthStatus"
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        DASHBOARD
        ------------------------------------------
        */

        this._get("/dashboard", async (req, res) => {

            const result = await this._call(
                "deploy",
                "dashboard"
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        BUILD
        ------------------------------------------
        */

        this._post("/build", async (req, res, body) => {

            const result = await this._call(
                "builder",
                "build",
                body
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        DEPLOY
        ------------------------------------------
        */

        this._post("/deploy", async (req, res, body) => {

            const result = await this._call(
                "deploy",
                "deploy",
                body
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        VERIFY
        ------------------------------------------
        */

        this._post("/verify", async (req, res, body) => {

            const result = await this._call(
                "deploy",
                "verify",
                body
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        TARGETS
        ------------------------------------------
        */

        this._get("/targets", async (req, res) => {

            const result = await this._call(
                "targets",
                "list"
            );

            return this._send(res, result);
        });

        this._post("/targets", async (req, res, body) => {

            const result = await this._call(
                "targets",
                "register",
                body
            );

            return this._send(res, result, 201);
        });

        /*
        ------------------------------------------
        NODES
        ------------------------------------------
        */

        this._get("/nodes", async (req, res) => {

            const result = await this._call(
                "nodes",
                "list"
            );

            return this._send(res, result);
        });

        this._post("/nodes", async (req, res, body) => {

            const result = await this._call(
                "nodes",
                "deploy",
                body
            );

            return this._send(res, result, 201);
        });

        /*
        ------------------------------------------
        SERVICES
        ------------------------------------------
        */

        this._get("/services", async (req, res) => {

            const result = await this._call(
                "services",
                "list"
            );

            return this._send(res, result);
        });

        this._post("/services", async (req, res, body) => {

            const result = await this._call(
                "services",
                "deploy",
                body
            );

            return this._send(res, result, 201);
        });

        /*
        ------------------------------------------
        CONTRACTS
        ------------------------------------------
        */

        this._get("/contracts", async (req, res) => {

            const result = await this._call(
                "contracts",
                "list"
            );

            return this._send(res, result);
        });

        this._post("/contracts", async (req, res, body) => {

            const result = await this._call(
                "contracts",
                "deploy",
                body
            );

            return this._send(res, result, 201);
        });

        /*
        ------------------------------------------
        REGISTRY
        ------------------------------------------
        */

        this._get("/registry", async (req, res) => {

            const result = await this._call(
                "registry",
                "list"
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        BACKUP
        ------------------------------------------
        */

        this._post("/backup", async (req, res, body) => {

            const result = await this._call(
                "backup",
                "create",
                body
            );

            return this._send(res, result, 201);
        });

        /*
        ------------------------------------------
        RESTORE
        ------------------------------------------
        */

        this._post("/restore", async (req, res, body) => {

            const result = await this._call(
                "restore",
                "restore",
                body
            );

            return this._send(res, result, 202);
        });

        /*
        ------------------------------------------
        HEALTH CHECK
        ------------------------------------------
        */

        this._post("/check", async (req, res, body) => {

            const result = await this._call(
                "health",
                "check",
                body
            );

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        STATISTICS
        ------------------------------------------
        */

        this._get("/statistics", async (req, res) => {

            const names = [
                "deploy",
                "builder",
                "registry",
                "targets",
                "nodes",
                "services",
                "contracts",
                "health"
            ];

            const result = {};

            for (const name of names) {

                const service = this._service(name);

                if (typeof service.statistics !== "function") {

                    const error = new Error(
                        `statistics() is unavailable on '${name}'`
                    );

                    error.statusCode = 501;
                    error.code = "STATISTICS_UNAVAILABLE";

                    throw error;
                }

                result[name] = await service.statistics();
            }

            return this._send(res, result);
        });

        /*
        ------------------------------------------
        API METRICS
        ------------------------------------------
        */

        this._get("/metrics", async (req, res) => {

            return this._send(res, {
                ...this.metrics,
                timestamp: Date.now()
            });
        });
    }

    /*
    ==========================================
    CENTRAL ERROR HANDLER
    ==========================================
    */

    _installErrorHandler() {

        this.router.use((error, req, res, next) => {

            if (res.headersSent) {
                return next(error);
            }

            this.metrics.errors++;

            let status = Number(error.statusCode);

            if (
                !Number.isInteger(status) ||
                status < 400 ||
                status > 599
            ) {
                status = 500;
            }

            const isServerError = status >= 500;

            const response = {
                success: false,
                error: {
                    code: error.code || "INTERNAL_SERVER_ERROR",
                    message: isServerError &&
                        !this.config.exposeErrors
                            ? "An internal server error occurred"
                            : error.message || "Request failed"
                },
                requestId: req.requestId || null,
                timestamp: Date.now()
            };

            if (
                this.config.exposeErrors &&
                error.stack
            ) {
                response.error.stack = error.stack;
            }

            return res.status(status).json(response);
        });
    }

    /*
    ==========================================
    ROUTER
    ==========================================
    */

    getRouter() {

        return this.router;
    }

    /*
    ==========================================
    API HEALTH
    ==========================================
    */

    healthStatus() {

        return {
            online: true,
            service: "deploy-api",
            version: "4.2.0",
            routesRegistered: true,
            statistics: {
                ...this.metrics
            },
            timestamp: Date.now()
        };
    }

    /*
    ==========================================
    DESTROY
    ==========================================
    */

    async destroy() {

        // This router does not own the managers.
        // Their lifecycle must be controlled by the
        // application bootstrap layer.

        return true;
    }

}

module.exports = DeployAPI;
