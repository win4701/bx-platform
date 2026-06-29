"use strict";

/*
====================================================
BXS NETWORK
POST DEPLOY SCRIPT
Version: 3.0.0
====================================================
*/

const fs = require("fs/promises");
const path = require("path");

class PostDeploy {

    constructor(options = {}) {

        this.config =
            options.config || {};

        this.health =
            options.health;

        this.registry =
            options.registry;

        this.verifier =
            options.verifier;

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

            deployment:

                context.deployment ||

                null,

            startedAt:
                Date.now(),

            steps: []

        };

        try {

            await this.verifyDeployment(

                report,

                context

            );

            await this.runHealthChecks(

                report,

                context

            );

            await this.registerDeployment(

                report,

                context

            );

            await this.writeReport(

                report,

                context

            );

            await this.cleanup(

                report,

                context

            );

            report.finishedAt =
                Date.now();

            return report;

        }

        catch (error) {

            report.success =
                false;

            report.error =
                error.message;

            report.finishedAt =
                Date.now();

            return report;

        }

    }

    /*
    ==========================================
    VERIFY
    ==========================================
    */

    async verifyDeployment(

        report,

        context

    ) {

        let verified = true;

        if (

            this.verifier?.verify

        ) {

            const result =

                await this.verifier.verify(

                    context

                );

            verified =

                result?.status ===

                "VERIFIED"

                ||

                result?.success === true;

        }

        report.steps.push({

            name:
                "verification",

            status:

                verified

                    ? "OK"

                    : "FAILED"

        });

    }

    /*
    ==========================================
    HEALTH CHECK
    ==========================================
    */

    async runHealthChecks(

        report,

        context

    ) {

        let healthy = true;

        if (

            this.health?.check

        ) {

            const result =

                await this.health.check(

                    context

                );

            healthy =

                result?.status ===

                "HEALTHY"

                ||

                result?.healthy === true;

        }

        report.steps.push({

            name:
                "health",

            status:

                healthy

                    ? "OK"

                    : "FAILED"

        });

    }

    /*
    ==========================================
    REGISTRY
    ==========================================
    */

    async registerDeployment(

        report,

        context

    ) {

        if (

            this.registry?.register

        ) {

            await this.registry.register({

                type:
                    "deployment",

                name:

                    context.name ||

                    "Deployment",

                version:

                    context.version ||

                    "3.0.0",

                target:

                    context.target ||

                    null,

                provider:

                    context.provider ||

                    "local",

                status:
                    "DEPLOYED"

            });

        }

        report.steps.push({

            name:
                "registry",

            status:
                "OK"

        });

    }

    /*
    ==========================================
    REPORT
    ==========================================
    */

    async writeReport(

        report,

        context

    ) {

        if (

            !this.paths.logs

        ) {

            report.steps.push({

                name:
                    "report",

                status:
                    "SKIPPED"

            });

            return;

        }

        await fs.mkdir(

            this.paths.logs,

            {

                recursive: true

            }

        );

        const file =

            path.join(

                this.paths.logs,

                `deploy-${Date.now()}.json`

            );

        await fs.writeFile(

            file,

            JSON.stringify(

                report,

                null,

                4

            )

        );

        report.report = file;

        report.steps.push({

            name:
                "report",

            status:
                "OK",

            file

        });

    }

    /*
    ==========================================
    CLEANUP
    ==========================================
    */

    async cleanup(

        report,

        context

    ) {

        report.steps.push({

            name:
                "cleanup",

            status:
                "OK"

        });

    }

}

module.exports = PostDeploy;
