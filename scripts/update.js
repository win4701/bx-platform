"use strict";

/*
====================================================
BXS NETWORK
UPDATE SCRIPT
Version: 3.0.0
====================================================
*/

const Release =
    require("../bx-deploy/release");

const Builder =
    require("../bx-deploy/builder");

const config =
    require("../config");

async function update(options = {}) {

    const builder =

        new Builder({

            config,

            ...options

        });

    const release =

        new Release({

            config,

            ...options

        });

    const build =

        await builder.build();

    const publish =

        await release.release();

    return {

        build,

        release:

            publish

    };

}

async function main() {

    try {

        const result =

            await update();

        console.log(

            "\nUPDATE SUCCESS\n"

        );

        console.table({

            version:

                config.version,

            build:

                result.build?.status ||

                "OK",

            release:

                result.release?.status ||

                "OK"

        });

    }

    catch (error) {

        console.error(

            "\nUPDATE FAILED\n"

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

module.exports = update;
