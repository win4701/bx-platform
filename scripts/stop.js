"use strict";

/*
====================================================
BXS NETWORK
STOP SCRIPT
Version: 3.0.0
====================================================
*/

const Bootstrap =
    require("../bootstrap/bootstrap");

const config =
    require("../config");

async function stop(options = {}) {

    const bootstrap =

        new Bootstrap({

            config,

            ...options

        });

    if (

        typeof bootstrap.shutdown ===

        "function"

    ) {

        return bootstrap.shutdown();

    }

    return {

        success: true,

        status: "STOPPED"

    };

}

async function main() {

    try {

        const result =

            await stop();

        console.log(

            "\nBXS NETWORK STOPPED\n"

        );

        console.table({

            version:

                config.version,

            status:

                result.status ||

                "STOPPED"

        });

    }

    catch (error) {

        console.error(

            "\nSTOP FAILED\n"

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

module.exports = stop;
