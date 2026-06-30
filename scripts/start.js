"use strict";

/*
====================================================
BXS NETWORK
START SCRIPT
Version: 3.0.0
====================================================
*/

const Bootstrap =
    require("../bootstrap/bootstrap");

const config =
    require("../config");

async function start(options = {}) {

    const bootstrap =

        new Bootstrap({

            config,

            ...options

        });

    const application =

        await bootstrap.initialize();

    return application;

}

async function main() {

    try {

        const application =

            await start();

        console.log(

            "\nBXS NETWORK STARTED\n"

        );

        console.table({

            version:

                config.version,

            network:

                config.network.name,

            environment:

                config.environment,

            status:

                "RUNNING"

        });

        return application;

    }

    catch (error) {

        console.error(

            "\nSTART FAILED\n"

        );

        console.error(

            error.message

        );

        process.exit(1);

    }

}

if (

    require.main ===

    module

) {

    main();

}

module.exports = start;
