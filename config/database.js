"use strict";

/*
====================================================
BXS NETWORK
DATABASE CONFIGURATION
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

        process.env.BXS_DATABASE ||

        "sqlite",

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

            process.env.BXS_MYSQL_HOST ||

            "127.0.0.1",

        port:

            Number(

                process.env.BXS_MYSQL_PORT ||

                3306

            ),

        database:

            process.env.BXS_MYSQL_DATABASE ||

            "bxs",

        username:

            process.env.BXS_MYSQL_USERNAME ||

            "root",

        password:

            process.env.BXS_MYSQL_PASSWORD ||

            ""

    },

    /*
    ==========================================
    POSTGRESQL
    ==========================================
    */

    postgresql: {

        host:

            process.env.BXS_POSTGRES_HOST ||

            "127.0.0.1",

        port:

            Number(

                process.env.BXS_POSTGRES_PORT ||

                5432

            ),

        database:

            process.env.BXS_POSTGRES_DATABASE ||

            "bxs",

        username:

            process.env.BXS_POSTGRES_USERNAME ||

            "postgres",

        password:

            process.env.BXS_POSTGRES_PASSWORD ||

            ""

    },

    /*
    ==========================================
    REDIS
    ==========================================
    */

    redis: {

        host:

            process.env.BXS_REDIS_HOST ||

            "127.0.0.1",

        port:

            Number(

                process.env.BXS_REDIS_PORT ||

                6379

            ),

        password:

            process.env.BXS_REDIS_PASSWORD ||

            ""

    }

};
