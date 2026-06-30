"use strict";

/*
====================================================
BXS NETWORK
RELEASE SCRIPT
Version: 3.0.0
====================================================
*/

const Release =
    require("../bx-deploy/release");

const config =
    require("../config");

async function release(options = {}) {

    const manager =

        new Release({

            config,

            ...options

        });

    const result =

        await manager.release();

    return result;

}

async function main() {

    try {

        const result =

            await release();

        console.log(

            "\nRELEASE SUCCESS\n"

        );

        console.table({

            version:

                config.version,

            release:

                result.version ||

                "-",

            target:

                result.target ||

                "-",

            status:

                result.status ||

                "OK"

        });

    }

    catch (error) {

        console.error(

            "\nRELEASE FAILED\n"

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

module.exports = release;
