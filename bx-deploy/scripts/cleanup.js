"use strict";

/*
====================================================
BXS NETWORK
DEPLOY CLEANUP SCRIPT
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const path = require("path");

class Cleanup {

    constructor(options = {}) {

        this.config =
            options.config || {};

        this.paths =
            this.config.paths || {};

        this.metrics = {

            directories: 0,

            files: 0,

            deleted: 0,

            errors: 0

        };

    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    async run() {

        const report = {

            success: true,

            startedAt:
                Date.now(),

            cleaned: [],

            errors: []

        };

        try {

            await this.cleanDirectory(

                this.paths.build,

                report

            );

            await this.cleanDirectory(

                this.paths.artifacts,

                report

            );

            await this.cleanDirectory(

                this.paths.packages,

                report

            );

            await this.cleanDirectory(

                this.paths.logs,

                report

            );

            report.finishedAt =
                Date.now();

            report.statistics =
                this.statistics();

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
    CLEAN DIRECTORY
    ==========================================
    */

    async cleanDirectory(directory, report) {

        if (!directory) {

            return;

        }

        try {

            await fs.mkdir(

                directory,

                {

                    recursive: true

                }

            );

            const entries =

                await fs.readdir(

                    directory,

                    {

                        withFileTypes: true

                    }

                );

            this.metrics.directories++;

            for (

                const entry

                of entries

            ) {

                const target =

                    path.join(

                        directory,

                        entry.name

                    );

                if (

                    entry.isDirectory()

                ) {

                    await fs.rm(

                        target,

                        {

                            recursive: true,

                            force: true

                        }

                    );

                }

                else {

                    await fs.unlink(

                        target

                    );

                }

                this.metrics.files++;

                this.metrics.deleted++;

            }

            report.cleaned.push({

                directory,

                files:

                    entries.length,

                status:
                    "OK"

            });

        }

        catch (error) {

            this.metrics.errors++;

            report.errors.push({

                directory,

                error:
                    error.message

            });

        }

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

            online: true,

            service:
                "deploy-cleanup",

            statistics:
                this.statistics(),

            timestamp:
                Date.now()

        };

    }

}

module.exports = Cleanup;
