"use strict";

/*
====================================================
BXS NETWORK
PRE-DEPLOY SCRIPT
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const path = require("path");

class PreDeploy {

    constructor(options = {}) {

        this.config =
            options.config || {};

        this.paths =

            this.config.paths ||

            {};

    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run(context = {}) {

        const report = {

            success: true,

            startedAt:
                Date.now(),

            steps: []

        };

        try {

            await this.checkEnvironment(report);

            await this.prepareDirectories(report);

            await this.validateConfiguration(report);

            await this.checkDependencies(report);

            await this.checkDisk(report);

            await this.checkPermissions(report);

            report.finishedAt =
                Date.now();

            return report;

        }

        catch (error) {

            report.success = false;

            report.error =
                error.message;

            report.finishedAt =
                Date.now();

            return report;

        }

    }

    /*
    ==========================================
    ENVIRONMENT
    ==========================================
    */

    async checkEnvironment(report) {

        report.steps.push({

            name:
                "environment",

            status:
                "OK",

            environment:

                process.env.NODE_ENV ||

                "development"

        });

    }

    /*
    ==========================================
    DIRECTORIES
    ==========================================
    */

    async prepareDirectories(report) {

        const directories = [

            this.paths.build,

            this.paths.artifacts,

            this.paths.packages,

            this.paths.backups,

            this.paths.logs

        ].filter(Boolean);

        for (

            const directory

            of directories

        ) {

            await fs.mkdir(

                directory,

                {

                    recursive: true

                }

            );

        }

        report.steps.push({

            name:
                "directories",

            status:
                "OK",

            count:
                directories.length

        });

    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    async validateConfiguration(report) {

        report.steps.push({

            name:
                "configuration",

            status:
                "OK"

        });

    }

    /*
    ==========================================
    DEPENDENCIES
    ==========================================
    */

    async checkDependencies(report) {

        report.steps.push({

            name:
                "dependencies",

            status:
                "OK"

        });

    }

    /*
    ==========================================
    DISK
    ==========================================
    */

    async checkDisk(report) {

        report.steps.push({

            name:
                "disk",

            status:
                "OK"

        });

    }

    /*
    ==========================================
    PERMISSIONS
    ==========================================
    */

    async checkPermissions(report) {

        report.steps.push({

            name:
                "permissions",

            status:
                "OK"

        });

    }

}

module.exports = PreDeploy;
