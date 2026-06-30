"use strict";

/*
====================================================
BXS NETWORK
STORAGE CONFIGURATION
Version: 3.0.0
====================================================
*/

module.exports = {

    /*
    ==========================================
    DEFAULT
    ==========================================
    */

    default:

        process.env.BXS_STORAGE ||

        "local",

    /*
    ==========================================
    LOCAL
    ==========================================
    */

    local: {

        root:

            process.env.BXS_STORAGE_ROOT ||

            "./storage",

        uploads:

            process.env.BXS_UPLOADS ||

            "./storage/uploads",

        downloads:

            process.env.BXS_DOWNLOADS ||

            "./storage/downloads",

        backups:

            process.env.BXS_BACKUPS ||

            "./storage/backups",

        temporary:

            process.env.BXS_TEMP ||

            "./storage/temp"

    },

    /*
    ==========================================
    S3
    ==========================================
    */

    s3: {

        bucket:

            process.env.BXS_S3_BUCKET ||

            "",

        region:

            process.env.BXS_S3_REGION ||

            "",

        endpoint:

            process.env.BXS_S3_ENDPOINT ||

            ""

    },

    /*
    ==========================================
    IPFS
    ==========================================
    */

    ipfs: {

        enabled:

            process.env.BXS_IPFS ===

            "true",

        gateway:

            process.env.BXS_IPFS_GATEWAY ||

            "http://127.0.0.1:5001"

    },

    /*
    ==========================================
    LIMITS
    ==========================================
    */

    limits: {

        upload:

            process.env.BXS_UPLOAD_LIMIT ||

            "100mb"

    }

};
