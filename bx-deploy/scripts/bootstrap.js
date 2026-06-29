"use strict";

/*
====================================================
BXS NETWORK
DEPLOY BOOTSTRAP
Version: 3.0.0
====================================================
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

const config =
    require("../deploy.config");

class Bootstrap {

    constructor(options = {}) {

        this.storage =
            options.storage;

        this.cache =
            options.cache;

        this.config =
            options.config ||

            config;

    }

    /*
    ==========================================
    INITIALIZE
    ==========================================
    */

    async initialize() {

        /*
        -----------------------------
        PROVIDERS
        -----------------------------
        */

        const providers =

            new ProviderRegistry({

                storage:
                    this.storage,

                cache:
                    this.cache,

                defaultProvider:

                    this.config.providers
                        ?.default

            });

        await providers.loadDefaults();

        /*
        -----------------------------
        CORE SERVICES
        -----------------------------
        */

        const registry =

            new Registry({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config

            });

        const hooks =

            new Hooks({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config

            });

        const secrets =

            new Secrets({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config.security

            });

        /*
        -----------------------------
        BUILD
        -----------------------------
        */

        const artifacts =

            new Artifacts({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config,

                output:

                    this.config.paths
                        .artifacts

            });

        const packages =

            new Packages({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config,

                output:

                    this.config.paths
                        .packages

            });

        const builder =

            new Builder({

                storage:
                    this.storage,

                cache:
                    this.cache,

                artifacts,

                packages,

                config:
                    this.config

            });

        /*
        -----------------------------
        DEPLOY SERVICES
        -----------------------------
        */

        const release =

            new Release({

                storage:
                    this.storage,

                cache:
                    this.cache,

                packages,

                artifacts,

                registry,

                config:
                    this.config

            });

        const environments =

            new Environments({

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config

            });

        const targets =

            new Targets({

                storage:
                    this.storage,

                cache:
                    this.cache,

                providers,

                config:
                    this.config

            });

        const nodes =

            new Nodes({

                storage:
                    this.storage,

                cache:
                    this.cache,

                providers,

                config:
                    this.config

            });

        const services =

            new Services({

                storage:
                    this.storage,

                cache:
                    this.cache,

                providers,

                config:
                    this.config

            });

        const contracts =

            new Contracts({

                storage:
                    this.storage,

                cache:
                    this.cache,

                providers,

                config:
                    this.config

            });

        const migrations =

            new Migrations({

                storage:
                    this.storage,

                cache:
                    this.cache,

                providers,

                config:
                    this.config

            });

        const rollback =

            new Rollback({

                storage:
                    this.storage,

                cache:
                    this.cache,

                registry,

                providers,

                config:
                    this.config

            });

        const verifier =

            new Verifier({

                storage:
                    this.storage,

                cache:
                    this.cache,

                registry,

                providers,

                config:
                    this.config

            });

        const health =

            new Health({

                storage:
                    this.storage,

                cache:
                    this.cache,

                registry,

                providers,

                config:
                    this.config

            });

        const backup =

            new Backup({

                storage:
                    this.storage,

                cache:
                    this.cache,

                registry,

                providers,

                config:
                    this.config

            });

        const restore =

            new Restore({

                storage:
                    this.storage,

                cache:
                    this.cache,

                registry,

                providers,

                config:
                    this.config

            });

        /*
        -----------------------------
        DEPLOY ENGINE
        -----------------------------
        */

        const deploy =

            new Deploy({

                builder,

                artifacts,

                packages,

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

                restore,

                hooks,

                secrets,

                registry,

                storage:
                    this.storage,

                cache:
                    this.cache,

                config:
                    this.config

            });

        await deploy.start();

        /*
        -----------------------------
        EXPORT CONTAINER
        -----------------------------
        */

        return {

            config:
                this.config,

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

            restore,

            deploy

        };

    }

}

module.exports = Bootstrap;
