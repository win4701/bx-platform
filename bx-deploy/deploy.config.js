"use strict";

/*
====================================================
BXS NETWORK
DEPLOY CONFIGURATION
Version: 3.0.0
====================================================
*/

const path = require("path");

module.exports = {

    /*
    ==========================================
    GENERAL
    ==========================================
    */

    version:
        "3.0.0",

    application:
        "BXS Network",

    environment:

        process.env.BXS_ENV ||

        "development",

    debug:

        process.env.BXS_DEBUG ===

        "true",

    /*
    ==========================================
    PATHS
    ==========================================
    */

    paths: {

        root:

            process.cwd(),

        build:

            path.join(

                process.cwd(),

                "build"

            ),

        artifacts:

            path.join(

                process.cwd(),

                "artifacts"

            ),

        packages:

            path.join(

                process.cwd(),

                "packages"

            ),

        backups:

            path.join(

                process.cwd(),

                "backups"

            ),

        logs:

            path.join(

                process.cwd(),

                "logs"

            )

    },

    /*
    ==========================================
    DEPLOYMENT
    ==========================================
    */

    deployment: {

        autoBuild:
            true,

        autoVerify:
            true,

        autoHealthCheck:
            true,

        autoBackup:
            false,

        rollbackOnFailure:
            true,

        timeout:
            300000,

        retries:
            3

    },

    /*
    ==========================================
    BUILD
    ==========================================
    */

    build: {

        minify:
            false,

        sourcemaps:
            true,

        compress:
            false

    },

    /*
    ==========================================
    REGISTRY
    ==========================================
    */

    registry: {

        enabled:
            true,

        persist:
            true

    },

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health: {

        interval:
            30000,

        timeout:
            5000

    },

    /*
    ==========================================
    BACKUP
    ==========================================
    */

    backup: {

        enabled:
            true,

        keep:
            20,

        compress:
            true

    },

    /*
    ==========================================
    SECURITY
    ==========================================
    */

    security: {

        algorithm:
            "aes-256-gcm",

        secrets:

            process.env.BXS_MASTER_KEY ||

            null

    },

    /*
    ==========================================
    API
    ==========================================
    */

    api: {

        enabled:
            true,

        host:

            process.env.BXS_HOST ||

            "0.0.0.0",

        port:

            Number(

                process.env.BXS_PORT

            ) ||

            8080

    },

    /*
    ==========================================
    PROVIDERS
    ==========================================
    */

    providers: {

        default:
            "local",

        enabled: [

            "local",

            "docker",

            "kubernetes",

            "aws",

            "azure",

            "gcp",

            "ssh"

        ]

    },

    /*
    ==========================================
    ENVIRONMENTS
    ==========================================
    */

    environments: {

        local: {

            debug:
                true

        },

        development: {

            debug:
                true

        },

        testing: {

            debug:
                true

        },

        staging: {

            debug:
                false

        },

        production: {

            debug:
                false

        },

        mainnet: {

            debug:
                false

        }

    }

};
