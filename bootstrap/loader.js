"use strict";

/*
====================================================
BXS NETWORK
LOADER
Version: 3.0.0
====================================================
*/

const path =
    require("path");

class Loader {

    constructor(options = {}) {

        this.root =

            options.root ||

            process.cwd();

        this.modules =
            new Map();

    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    load(name) {

        if (

            this.modules.has(name)

        ) {

            return this.modules.get(

                name

            );

        }

        const module =

            require(

                path.join(

                    this.root,

                    name

                )

            );

        this.modules.set(

            name,

            module

        );

        return module;

    }

    /*
    ==========================================
    LOAD MANY
    ==========================================
    */

    loadMany(names = []) {

        const modules = {};

        for (

            const name

            of names

        ) {

            modules[name] =

                this.load(

                    name

                );

        }

        return modules;

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        return this.modules.has(

            name

        );

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        return this.modules.get(

            name

        );

    }

    /*
    ==========================================
    UNLOAD
    ==========================================
    */

    unload(name) {

        this.modules.delete(

            name

        );

        return true;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.modules.clear();

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [

            ...this.modules.keys()

        ];

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            loaded:

                this.modules.size,

            modules:

                this.list()

        };

    }

}

module.exports = Loader;
