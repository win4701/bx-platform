"use strict";

/*
====================================================
BXS NETWORK
DEPLOY CLI
Version: 3.0.0
====================================================
*/

const { Command } = require("commander");

class DeployCLI {

    constructor(options = {}) {

        this.deploy =
            options.deploy;

        this.builder =
            options.builder;

        this.targets =
            options.targets;

        this.nodes =
            options.nodes;

        this.services =
            options.services;

        this.contracts =
            options.contracts;

        this.backup =
            options.backup;

        this.restore =
            options.restore;

        this.health =
            options.health;

        this.registry =
            options.registry;

        this.program =
            new Command();

        this.configure();

    }

    /*
    ==========================================
    CONFIGURE
    ==========================================
    */

    configure() {

        this.program

            .name("bxs-deploy")

            .description(

                "BXS Deployment CLI"

            )

            .version("3.0.0");

        /*
        ======================================
        BUILD
        ======================================
        */

        this.program

            .command("build")

            .description(

                "Build project"

            )

            .requiredOption(

                "-n, --name <name>"

            )

            .option(

                "-v, --version <version>",

                "1.0.0"

            )

            .action(

                async options => {

                    const result =

                        await this.builder.build({

                            name:
                                options.name,

                            version:
                                options.version

                        });

                    console.table(result);

                }

            );

        /*
        ======================================
        DEPLOY
        ======================================
        */

        this.program

            .command("deploy")

            .description(

                "Deploy project"

            )

            .requiredOption(

                "-t, --target <target>"

            )

            .action(

                async options => {

                    const result =

                        await this.deploy.deploy({

                            target:
                                options.target

                        });

                    console.table(result);

                }

            );

        /*
        ======================================
        VERIFY
        ======================================
        */

        this.program

            .command("verify")

            .description(

                "Verify deployment"

            )

            .requiredOption(

                "-i, --id <id>"

            )

            .action(

                async options => {

                    console.log(

                        await this.deploy.verify(

                            options.id

                        )

                    );

                }

            );

        /*
        ======================================
        TARGETS
        ======================================
        */

        this.program

            .command("targets")

            .description(

                "List targets"

            )

            .action(() =>

                console.table(

                    this.targets.list()

                )

            );

        /*
        ======================================
        NODES
        ======================================
        */

        this.program

            .command("nodes")

            .description(

                "List nodes"

            )

            .action(() =>

                console.table(

                    this.nodes.list()

                )

            );

        /*
        ======================================
        SERVICES
        ======================================
        */

        this.program

            .command("services")

            .description(

                "List services"

            )

            .action(() =>

                console.table(

                    this.services.list()

                )

            );

        /*
        ======================================
        CONTRACTS
        ======================================
        */

        this.program

            .command("contracts")

            .description(

                "List contracts"

            )

            .action(() =>

                console.table(

                    this.contracts.list()

                )

            );

        /*
        ======================================
        BACKUP
        ======================================
        */

        this.program

            .command("backup")

            .description(

                "Create backup"

            )

            .option(

                "-n, --name <name>",

                "Backup"

            )

            .action(

                async options => {

                    const result =

                        await this.backup.create({

                            name:
                                options.name

                        });

                    console.table(result);

                }

            );

        /*
        ======================================
        RESTORE
        ======================================
        */

        this.program

            .command("restore")

            .description(

                "Restore backup"

            )

            .requiredOption(

                "-b, --backup <id>"

            )

            .action(

                async options => {

                    const result =

                        await this.restore.restore({

                            backupId:

                                options.backup

                        });

                    console.table(result);

                }

            );

        /*
        ======================================
        HEALTH
        ======================================
        */

        this.program

            .command("health")

            .description(

                "Health status"

            )

            .action(() =>

                console.table(

                    this.health.health()

                )

            );

        /*
        ======================================
        REGISTRY
        ======================================
        */

        this.program

            .command("registry")

            .description(

                "Deployment registry"

            )

            .action(() =>

                console.table(

                    this.registry.list()

                )

            );

        /*
        ======================================
        DASHBOARD
        ======================================
        */

        this.program

            .command("dashboard")

            .description(

                "Deployment dashboard"

            )

            .action(

                async () => {

                    console.dir(

                        await this.deploy.dashboard(),

                        {

                            depth: null,

                            colors: true

                        }

                    );

                }

            );

        /*
        ======================================
        STATISTICS
        ======================================
        */

        this.program

            .command("statistics")

            .description(

                "Deployment statistics"

            )

            .action(() =>

                console.table({

                    deploy:

                        this.deploy
                            .statistics(),

                    builder:

                        this.builder
                            .statistics(),

                    targets:

                        this.targets
                            .statistics(),

                    nodes:

                        this.nodes
                            .statistics(),

                    services:

                        this.services
                            .statistics(),

                    contracts:

                        this.contracts
                            .statistics()

                })

            );

    }

    /*
    ==========================================
    RUN
    ==========================================
    */

    run(argv = process.argv) {

        return this.program.parse(argv);

    }

}

module.exports = DeployCLI;
