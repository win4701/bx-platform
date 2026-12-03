
"use strict";

/*
====================================================
BXS NETWORK
DATABASE CONFIGURATION
Version: 4.2.0
====================================================
*/

const database = {
    version: "4.2.0",

    /*
    ==========================================
    DEFAULT DATABASE
    ==========================================
    */

    default:
        process.env.BXS_DATABASE || "mongodb",

    /*
    ==========================================
    MONGODB
    ==========================================
    */

    mongodb: {
        uri:
            process.env.MONGODB_URI ||
            process.env.DATABASE_URL ||
            "mongodb://127.0.0.1:27017/bxs",

        database:
            process.env.BXS_MONGODB_DATABASE || "bxs",

        options: {
            maxPoolSize: Number(
                process.env.BXS_MONGODB_MAX_POOL_SIZE || 20
            ),

            minPoolSize: Number(
                process.env.BXS_MONGODB_MIN_POOL_SIZE || 2
            ),

            serverSelectionTimeoutMS: Number(
                process.env.BXS_MONGODB_TIMEOUT || 10000
            ),

            retryWrites: true
        }
    },

    /*
    ==========================================
    SQLITE
    ==========================================
    */

    sqlite: {
        file:
            process.env.BXS_SQLITE ||
            "./data/bxs.db"
    },

    /*
    ==========================================
    MYSQL
    ==========================================
    */

    mysql: {
        host:
            process.env.BXS_MYSQL_HOST || "127.0.0.1",

        port: Number(
            process.env.BXS_MYSQL_PORT || 3306
        ),

        database:
            process.env.BXS_MYSQL_DATABASE || "bxs",

        username:
            process.env.BXS_MYSQL_USERNAME || "root",

        password:
            process.env.BXS_MYSQL_PASSWORD || ""
    },

    /*
    ==========================================
    POSTGRESQL
    ==========================================
    */

    postgresql: {
        host:
            process.env.BXS_POSTGRES_HOST || "127.0.0.1",

        port: Number(
            process.env.BXS_POSTGRES_PORT || 5432
        ),

        database:
            process.env.BXS_POSTGRES_DATABASE || "bxs",

        username:
            process.env.BXS_POSTGRES_USERNAME || "postgres",

        password:
            process.env.BXS_POSTGRES_PASSWORD || ""
    },

    /*
    ==========================================
    REDIS
    ==========================================
    */

    redis: {
        enabled:
            process.env.BXS_REDIS_ENABLED === "true",

        host:
            process.env.BXS_REDIS_HOST || "127.0.0.1",

        port: Number(
            process.env.BXS_REDIS_PORT || 6379
        ),

        password:
            process.env.BXS_REDIS_PASSWORD || "",

        database: Number(
            process.env.BXS_REDIS_DATABASE || 0
        ),

        keyPrefix:
            process.env.BXS_REDIS_PREFIX || "bxs:"
    }
};

/*
==========================================
CONFIGURATION VALIDATION
==========================================
*/

function validateDatabaseConfig(config) {
    const supported = [
        "mongodb",
        "sqlite",
        "mysql",
        "postgresql"
    ];

    if (!supported.includes(config.default)) {
        throw new Error(
            `Unsupported BXS database: ${config.default}`
        );
    }

    if (
        !Number.isInteger(config.mongodb.options.maxPoolSize) ||
        config.mongodb.options.maxPoolSize < 1
    ) {
        throw new Error(
            "Invalid MongoDB maxPoolSize configuration"
        );
    }

    if (
        !Number.isInteger(config.mongodb.options.minPoolSize) ||
        config.mongodb.options.minPoolSize < 0 ||
        config.mongodb.options.minPoolSize >
            config.mongodb.options.maxPoolSize
    ) {
        throw new Error(
            "Invalid MongoDB minPoolSize configuration"
        );
    }

    const databasePorts = {
        mysql: config.mysql.port,
        postgresql: config.postgresql.port
    };

    for (const [name, port] of Object.entries(databasePorts)) {
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error(`Invalid ${name} port configuration`);
        }
    }

    if (
        !Number.isInteger(config.mongodb.options.serverSelectionTimeoutMS) ||
        config.mongodb.options.serverSelectionTimeoutMS < 1
    ) {
        throw new Error("Invalid MongoDB server selection timeout");
    }

    if (
        !Number.isInteger(config.redis.database) ||
        config.redis.database < 0
    ) {
        throw new Error("Invalid Redis database index");
    }

    if (
        !Number.isInteger(config.redis.port) ||
        config.redis.port < 1 ||
        config.redis.port > 65535
    ) {
        throw new Error(
            "Invalid Redis port configuration"
        );
    }

    return true;
}

validateDatabaseConfig(database);

module.exports = database;
