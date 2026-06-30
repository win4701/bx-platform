"use strict";

/*
====================================================
BXS NETWORK
BUILD SCRIPT
Version: 3.0.0
====================================================
*/

const path =
    require("path");

const Builder =
    require("../bx-deploy/builder");

const config =
    require("../config");

async function build(options = {}) {

    const builder =

        new Builder({

            config,

            ...options

        });

    const result =

        await builder.build();

    return result;

}

async function main() {

    try {

        const result =

            await build();

        console.log(

            "\nBUILD SUCCESS\n"

        );

        console.table({

            version:

                config.version,

            output:

                result.output ||

                "-",

            duration:

                result.duration ||

                "-"

        });

    }

    catch (error) {

        console.error(

            "\nBUILD FAILED\n"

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

module.exports = build;
