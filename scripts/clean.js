"use strict";

/*
====================================================
BXS NETWORK
CLEAN SCRIPT
Version: 3.0.0
====================================================
*/

const Cleanup =
    require("../bx-deploy/scripts/cleanup");

const config =
    require("../config");

async function clean(options = {}) {

    const cleanup =

        new Cleanup({

            config,

            ...options

        });

    const result =

        await cleanup.run();

    return result;

}

async function main() {

    try {

        const result =

            await clean();

        console.log(

            "\nCLEAN SUCCESS\n"

        );

        console.table({

            version:

                config.version,

            deleted:

                result.statistics?.deleted ||

                0,

            errors:

                result.statistics?.errors ||

                0

        });

    }

    catch (error) {

        console.error(

            "\nCLEAN FAILED\n"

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

module.exports = clean;
