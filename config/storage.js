
"use strict";

/*
====================================================
BXS NETWORK
STORAGE CONFIGURATION
Version: 4.2.0
====================================================
*/

const storage = {
    version: "4.2.0",

    /*
    ==========================================
    DEFAULT STORAGE
    ==========================================
    */

    default:
        process.env.BXS_STORAGE || "local",

    /*
    ==========================================
    LOCAL STORAGE
    ==========================================
    */

    local: {
        root:
            process.env.BXS_STORAGE_ROOT || "./storage",

        uploads:
            process.env.BXS_UPLOADS || "./storage/uploads",

        downloads:
            process.env.BXS_DOWNLOADS || "./storage/downloads",

        backups:
            process.env.BXS_BACKUPS || "./storage/backups",

        temporary:
            process.env.BXS_TEMP || "./storage/temp",

        createDirectories: true,

        preserveFileNames: false
    },

    /*
    ==========================================
    AMAZON S3 / S3 COMPATIBLE STORAGE
    ==========================================
    */

    s3: {
        enabled:
            process.env.BXS_S3_ENABLED === "true",

        bucket:
            process.env.BXS_S3_BUCKET || "",

        region:
            process.env.BXS_S3_REGION || "",

        endpoint:
            process.env.BXS_S3_ENDPOINT || "",

        accessKeyId:
            process.env.BXS_S3_ACCESS_KEY_ID || "",

        secretAccessKey:
            process.env.BXS_S3_SECRET_ACCESS_KEY || "",

        forcePathStyle:
            process.env.BXS_S3_FORCE_PATH_STYLE === "true",

        timeout: Number(
            process.env.BXS_S3_TIMEOUT || 30000
        )
    },

    /*
    ==========================================
    IPFS STORAGE
    ==========================================
    */

    ipfs: {
        enabled:
            process.env.BXS_IPFS === "true",

        gateway:
            process.env.BXS_IPFS_GATEWAY ||
            "http://127.0.0.1:5001",

        timeout: Number(
            process.env.BXS_IPFS_TIMEOUT || 30000
        ),

        pinning:
            process.env.BXS_IPFS_PINNING === "true"
    },

    /*
    ==========================================
    FILE UPLOAD LIMITS
    ==========================================
    */

    limits: {
        upload:
            process.env.BXS_UPLOAD_LIMIT || "100mb",

        maxFiles: Number(
            process.env.BXS_MAX_FILES || 10
        ),

        maxFileSize: Number(
            process.env.BXS_MAX_FILE_SIZE || 104857600
        ),

        allowedMimeTypes: (
            process.env.BXS_ALLOWED_MIME_TYPES || ""
        )
            .split(",")
            .map(value => value.trim())
            .filter(Boolean)
    },

    /*
    ==========================================
    FILE SECURITY
    ==========================================
    */

    security: {
        generateUniqueNames: true,

        preventPathTraversal: true,

        validateMimeType: true,

        calculateChecksum: true,

        checksumAlgorithm: "sha256"
    },

    /*
    ==========================================
    STORAGE OPERATIONS
    ==========================================
    */

    operations: {
        createDirectories: true,

        cleanupTemporaryFiles: true,

        temporaryFileLifetime: Number(
            process.env.BXS_TEMP_FILE_LIFETIME || 86400000
        ),

        overwriteExistingFiles: false
    }
};

/*
==========================================
CONFIGURATION VALIDATION
==========================================
*/

function validateStorageConfig(config) {
    const supportedStorage = [
        "local",
        "s3",
        "ipfs"
    ];

    if (!supportedStorage.includes(config.default)) {
        throw new Error(
            `Unsupported BXS storage provider: ${config.default}`
        );
    }

    if (
        config.default === "s3" &&
        (
            !config.s3.enabled ||
            !config.s3.bucket ||
            !config.s3.region
        )
    ) {
        throw new Error(
            "S3 storage requires enabled, bucket and region configuration"
        );
    }

    if (
        config.default === "ipfs" &&
        !config.ipfs.enabled
    ) {
        throw new Error(
            "IPFS storage is selected but not enabled"
        );
    }

    if (
        !Number.isInteger(config.limits.maxFiles) ||
        config.limits.maxFiles < 1
    ) {
        throw new Error("Invalid storage maxFiles configuration");
    }

    if (
        !Number.isSafeInteger(config.limits.maxFileSize) ||
        config.limits.maxFileSize < 1
    ) {
        throw new Error("Invalid storage maxFileSize configuration");
    }

    if (
        config.default === "s3" &&
        (!config.s3.endpoint || !/^https?:\/\//i.test(config.s3.endpoint)) &&
        config.s3.endpoint !== ""
    ) {
        throw new Error("Invalid S3 endpoint URL");
    }

    if (
        !Number.isInteger(config.s3.timeout) ||
        config.s3.timeout < 1 ||
        !Number.isInteger(config.ipfs.timeout) ||
        config.ipfs.timeout < 1
    ) {
        throw new Error("Invalid storage provider timeout");
    }

    if (
        typeof config.limits.upload !== "string" ||
        !config.limits.upload.trim()
    ) {
        throw new Error("Invalid upload size limit");
    }

    if (
        !Number.isInteger(config.operations.temporaryFileLifetime) ||
        config.operations.temporaryFileLifetime < 1
    ) {
        throw new Error("Invalid temporary file lifetime");
    }

    return true;
}

validateStorageConfig(storage);

module.exports = storage;
