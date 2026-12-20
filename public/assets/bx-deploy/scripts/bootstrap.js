
"use strict";

/*
====================================================
BXS NETWORK
DEPLOY BOOTSTRAP
Version: 4.2.0
====================================================

Responsibilities:
- Build the deployment dependency container.
- Load provider implementations.
- Start the Deploy engine.
- Prevent concurrent initialization.
- Clean up partially initialized components.
- Provide controlled shutdown.
*/

const Deploy = require("../deploy");
const Builder = require("../builder");
const Artifacts = require("../artifacts");
const Packages = require("../packages");
const Release = require("../release");
const Environments = require("../environments");
const Targets = require("../targets");
const Nodes = require("../nodes");
const Services = require("../services");
const Contracts = require("../contracts");
const Migrations = require("../migrations");
const Rollback = require("../rollback");
const Verifier = require("../verifier");
const Health = require("../health");
const Backup = require("../backup");
const Restore = require("../restore");
const Hooks = require("../hooks");
const Secrets = require("../secrets");
const Registry = require("../registry");

const ProviderRegistry =
    require("../providers/registry");

const defaultConfig =
    require("../deploy.config");

class BootstrapError extends Error {
    constructor(message, options = {}) {
        super(message);

        this.name = "BootstrapError";
        this.code = options.code || "BOOTSTRAP_ERROR";

        if (options.cause) {
            this.cause = options.cause;
        }

        if (options.errors) {
            this.errors = options.errors;
        }
    }
}

class Bootstrap {
    constructor(options = {}) {
        if (!options || typeof options !== "object") {
            throw new TypeError(
                "Bootstrap options must be an object."
            );
        }

        this.storage = options.storage;
        this.cache = options.cache;

        this.config =
            options.config || defaultConfig;

        this.providerOptions =
            options.providerOptions || {};

        this.state = "IDLE";

        this.container = null;

        this.initializationPromise = null;
        this.destructionPromise = null;

        this.createdComponents = [];

        this.destroyed = false;
        this.destroying = false;
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    _validateConfig() {
        if (
            !this.config ||
            typeof this.config !== "object"
        ) {
            throw new BootstrapError(
                "Deployment configuration is missing.",
                {
                    code: "INVALID_CONFIG"
                }
            );
        }

        if (
            !this.config.paths ||
            typeof this.config.paths !== "object"
        ) {
            throw new BootstrapError(
                "config.paths must be configured.",
                {
                    code: "INVALID_CONFIG_PATHS"
                }
            );
        }

        if (
            typeof this.config.paths.artifacts !== "string" ||
            !this.config.paths.artifacts.trim()
        ) {
            throw new BootstrapError(
                "config.paths.artifacts is required.",
                {
                    code: "INVALID_ARTIFACTS_PATH"
                }
            );
        }

        if (
            typeof this.config.paths.packages !== "string" ||
            !this.config.paths.packages.trim()
        ) {
            throw new BootstrapError(
                "config.paths.packages is required.",
                {
                    code: "INVALID_PACKAGES_PATH"
                }
            );
        }

        if (
            !this.config.providers ||
            typeof this.config.providers !== "object"
        ) {
            throw new BootstrapError(
                "config.providers must be configured.",
                {
                    code: "INVALID_PROVIDER_CONFIG"
                }
            );
        }

        const defaultProvider =
            this.config.providers.default;

        if (
            typeof defaultProvider !== "string" ||
            !defaultProvider.trim()
        ) {
            throw new BootstrapError(
                "A default deployment provider is required.",
                {
                    code: "DEFAULT_PROVIDER_REQUIRED"
                }
            );
        }

        return true;
    }

    /*
    ==========================================
    COMPONENT FACTORY
    ==========================================
    */

    _create(name, Constructor, options = {}) {
        if (typeof Constructor !== "function") {
            throw new BootstrapError(
                `Invalid constructor for component: ${name}`,
                {
                    code: "INVALID_COMPONENT_CONSTRUCTOR"
                }
            );
        }

        const instance =
            new Constructor(options);

        if (
            !instance ||
            typeof instance !== "object"
        ) {
            throw new BootstrapError(
                `Component creation failed: ${name}`,
                {
                    code: "COMPONENT_CREATION_FAILED"
                }
            );
        }

        this.createdComponents.push({
            name,
            instance
        });

        return instance;
    }

    /*
    ==========================================
    PROVIDER REGISTRY
    ==========================================
    */

    async _createProviders() {
        const providers = this._create(
            "providers",
            ProviderRegistry,
            {
                storage: this.storage,
                cache: this.cache,
                defaultProvider:
                    this.config.providers.default
            }
        );

        if (
            typeof providers.loadDefaults !== "function"
        ) {
            throw new BootstrapError(
                "ProviderRegistry.loadDefaults() is required.",
                {
                    code: "PROVIDER_REGISTRY_INVALID"
                }
            );
        }

        await providers.loadDefaults();

        if (
            typeof providers.get === "function"
        ) {
            const provider =
                providers.get(
                    this.config.providers.default
                );

            if (!provider) {
                throw new BootstrapError(
                    "The configured default provider was not loaded.",
                    {
                        code: "DEFAULT_PROVIDER_NOT_FOUND"
                    }
                );
            }
        } else if (
            typeof providers.exists === "function"
        ) {
            const exists =
                await providers.exists(
                    this.config.providers.default
                );

            if (!exists) {
                throw new BootstrapError(
                    "The configured default provider was not loaded.",
                    {
                        code: "DEFAULT_PROVIDER_NOT_FOUND"
                    }
                );
            }
        }

        return providers;
    }

    /*
    ==========================================
    BUILD DEPENDENCIES
    ==========================================
    */

    _createComponents(providers) {
        const shared = {
            storage: this.storage,
            cache: this.cache,
            config: this.config
        };

        const registry = this._create(
            "registry",
            Registry,
            shared
        );

        const hooks = this._create(
            "hooks",
            Hooks,
            shared
        );

        const secrets = this._create(
            "secrets",
            Secrets,
            {
                storage: this.storage,
                cache: this.cache,
                config: this.config.security
            }
        );

        /*
        -----------------------------
        BUILD
        -----------------------------
        */

        const artifacts = this._create(
            "artifacts",
            Artifacts,
            {
                ...shared,
                output: this.config.paths.artifacts
            }
        );

        const packages = this._create(
            "packages",
            Packages,
            {
                ...shared,
                output: this.config.paths.packages
            }
        );

        const builder = this._create(
            "builder",
            Builder,
            {
                ...shared,
                artifacts,
                packages
            }
        );

        /*
        -----------------------------
        RELEASE AND ENVIRONMENTS
        -----------------------------
        */

        const release = this._create(
            "release",
            Release,
            {
                ...shared,
                packages,
                artifacts,
                registry
            }
        );

        const environments = this._create(
            "environments",
            Environments,
            shared
        );

        /*
        -----------------------------
        DEPLOYMENT TARGETS
        -----------------------------
        */

        const targets = this._create(
            "targets",
            Targets,
            {
                ...shared,
                providers
            }
        );

        const nodes = this._create(
            "nodes",
            Nodes,
            {
                ...shared,
                providers
            }
        );

        const services = this._create(
            "services",
            Services,
            {
                ...shared,
                providers
            }
        );

        const contracts = this._create(
            "contracts",
            Contracts,
            {
                ...shared,
                providers
            }
        );

        const migrations = this._create(
            "migrations",
            Migrations,
            {
                ...shared,
                providers
            }
        );

        /*
        -----------------------------
        OPERATIONS
        -----------------------------
        */

        const rollback = this._create(
            "rollback",
            Rollback,
            {
                ...shared,
                registry,
                providers
            }
        );

        const verifier = this._create(
            "verifier",
            Verifier,
            {
                ...shared,
                registry,
                providers
            }
        );

        const health = this._create(
            "health",
            Health,
            {
                ...shared,
                registry,
                providers
            }
        );

        const backup = this._create(
            "backup",
            Backup,
            {
                ...shared,
                registry,
                providers
            }
        );

        const restore = this._create(
            "restore",
            Restore,
            {
                ...shared,
                registry,
                providers
            }
        );

        return {
            providers,
            registry,
            hooks,
            secrets,
            artifacts,
            packages,
            builder,
            release,
            environments,
            targets,
            nodes,
            services,
            contracts,
            migrations,
            rollback,
            verifier,
            health,
            backup,
            restore
        };
    }

    /*
    ==========================================
    DEPLOY ENGINE
    ==========================================
    */

    _createDeploy(components) {
        return this._create(
            "deploy",
            Deploy,
            {
                ...components,

                storage: this.storage,
                cache: this.cache,
                config: this.config
            }
        );
    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    async _cleanupComponents() {
        const errors = [];

        const components =
            [...this.createdComponents].reverse();

        this.createdComponents = [];

        for (const entry of components) {
            const instance = entry.instance;

            if (
                !instance ||
                typeof instance.destroy !== "function"
            ) {
                continue;
            }

            try {
                await instance.destroy();
            } catch (error) {
                errors.push({
                    component: entry.name,
                    error
                });
            }
        }

        return errors;
    }

    /*
    ==========================================
    INITIALIZATION
    ==========================================
    */

    initialize() {
        if (this.destroyed || this.destroying) {
            return Promise.reject(
                new BootstrapError(
                    "Bootstrap has already been destroyed or is shutting down.",
                    {
                        code: "BOOTSTRAP_DESTROYED"
                    }
                )
            );
        }

        if (this.state === "READY" && this.container) {
            return Promise.resolve(this.container);
        }

        if (this.initializationPromise) {
            return this.initializationPromise;
        }

        this.initializationPromise =
            this._initializeInternal();

        return this.initializationPromise;
    }

    async _initializeInternal() {
        this.state = "INITIALIZING";
        this.createdComponents = [];

        try {
            this._validateConfig();

            /*
            -----------------------------
            LOAD PROVIDERS
            -----------------------------
            */

            const providers =
                await this._createProviders();

            /*
            -----------------------------
            CREATE SERVICES
            -----------------------------
            */

            const components =
                this._createComponents(providers);

            /*
            -----------------------------
            CREATE DEPLOY ENGINE
            -----------------------------
            */

            const deploy =
                this._createDeploy(components);

            if (
                typeof deploy.start !== "function"
            ) {
                throw new BootstrapError(
                    "Deploy.start() is required.",
                    {
                        code: "DEPLOY_START_MISSING"
                    }
                );
            }

            /*
            -----------------------------
            START ENGINE
            -----------------------------
            */

            await deploy.start();

            /*
            -----------------------------
            EXPORT CONTAINER
            -----------------------------
            */

            const container = {
                config: this.config,
                ...components,
                deploy
            };

            this.container = container;
            this.state = "READY";

            return container;

        } catch (error) {
            this.state = "FAILED";
            this.container = null;

            const cleanupErrors =
                await this._cleanupComponents();

            if (cleanupErrors.length > 0) {
                throw new BootstrapError(
                    "Bootstrap initialization failed and cleanup was incomplete.",
                    {
                        code: "BOOTSTRAP_INITIALIZATION_AND_CLEANUP_FAILED",
                        cause: error,
                        errors: cleanupErrors
                    }
                );
            }

            throw new BootstrapError(
                "Bootstrap initialization failed.",
                {
                    code: "BOOTSTRAP_INITIALIZATION_FAILED",
                    cause: error
                }
            );

        } finally {
            this.initializationPromise = null;
        }
    }

    /*
    ==========================================
    ACCESS CONTAINER
    ==========================================
    */

    getContainer() {
        if (
            this.state !== "READY" ||
            !this.container
        ) {
            throw new BootstrapError(
                "Bootstrap is not initialized.",
                {
                    code: "BOOTSTRAP_NOT_READY"
                }
            );
        }

        return this.container;
    }

    isReady() {
        return (
            this.state === "READY" &&
            Boolean(this.container)
        );
    }

    getStatus() {
        return {
            state: this.state,
            ready: this.isReady(),
            initializing: Boolean(
                this.initializationPromise
            ),
            destroying: this.destroying,
            destroyed: this.destroyed,
            components:
                this.createdComponents.map(
                    item => item.name
                )
        };
    }

    /*
    ==========================================
    SHUTDOWN
    ==========================================
    */

    destroy() {
        if (this.destructionPromise) {
            return this.destructionPromise;
        }

        if (this.destroyed) {
            return Promise.resolve(true);
        }

        this.destructionPromise =
            this._destroyInternal();

        return this.destructionPromise;
    }

    async _destroyInternal() {
        this.destroying = true;
        this.state = "DESTROYING";

        try {
            /*
            Wait for an in-progress initialization.
            */

            if (this.initializationPromise) {
                try {
                    await this.initializationPromise;
                } catch (_) {
                    // Initialization performs its own cleanup.
                }
            }

            /*
            If initialization completed while shutdown
            was requested, clean up the resulting container.
            */

            const cleanupErrors =
                await this._cleanupComponents();

            this.container = null;
            this.destroyed = true;
            this.state = "DESTROYED";

            if (cleanupErrors.length > 0) {
                throw new BootstrapError(
                    "Bootstrap shutdown completed with cleanup errors.",
                    {
                        code: "BOOTSTRAP_DESTROY_FAILED",
                        errors: cleanupErrors
                    }
                );
            }

            return true;

        } finally {
            this.destroying = false;
            this.destructionPromise = null;
        }
    }
}

module.exports = Bootstrap;
module.exports.BootstrapError = BootstrapError;
