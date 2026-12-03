
"use strict";

/*
====================================================
BXS NETWORK
NODE ROUTER
Version: 4.2.0
====================================================
*/

class NodeRouter {

    constructor() {

        this.routes = new Map();

        this.current = null;

    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(path, handler) {

        if (
            typeof path !== "string" ||
            !path.trim()
        ) {
            throw new TypeError(
                "Route path must be a non-empty string."
            );
        }

        if (typeof handler !== "function") {
            throw new TypeError(
                "Route handler must be a function."
            );
        }

        this.routes.set(path, handler);

        return this;

    }

    /*
    ==========================================
    NAVIGATE
    ==========================================
    */

    navigate(path, ...args) {

        if (!this.routes.has(path)) {
            return false;
        }

        const handler = this.routes.get(path);

        handler(...args);

        this.current = path;

        return true;

    }

    /*
    ==========================================
    CURRENT
    ==========================================
    */

    currentRoute() {

        return this.current;

    }

    /*
    ==========================================
    EXISTS
    ==========================================
    */

    exists(path) {

        return this.routes.has(path);

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(path) {

        const removed = this.routes.delete(path);

        if (removed && this.current === path) {
            this.current = null;
        }

        return removed;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        this.routes.clear();

        this.current = null;

        return true;

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [...this.routes.keys()];

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.routes.size;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "router",

            status: "ready",

            routes: this.count(),

            current: this.current,

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeRouter = new NodeRouter();
