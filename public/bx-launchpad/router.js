
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD ROUTER
Version: 4.2.0
====================================================
*/

class LaunchpadRouter {

    constructor() {

        this.routes = new Map();

        this.current = null;
    }

    /*
    ==========================================
    VALIDATE PATH
    ==========================================
    */

    validatePath(path) {

        if (
            typeof path !== "string" ||
            path.trim() === ""
        ) {
            throw new TypeError(
                "Route path must be a non-empty string."
            );
        }

        return path;
    }

    /*
    ==========================================
    VALIDATE HANDLER
    ==========================================
    */

    validateHandler(handler) {

        if (typeof handler !== "function") {
            throw new TypeError(
                "Route handler must be a function."
            );
        }

        return handler;
    }

    /*
    ==========================================
    REGISTER
    ==========================================
    */

    register(path, handler) {

        path = this.validatePath(path);

        handler = this.validateHandler(handler);

        this.routes.set(path, handler);

        return this;
    }

    /*
    ==========================================
    NAVIGATE
    ==========================================
    */

    navigate(path, ...args) {

        path = this.validatePath(path);

        if (!this.routes.has(path)) {
            return false;
        }

        const handler = this.routes.get(path);
        const previous = this.current;

        this.current = path;

        try {

            handler(...args);

        } catch (error) {

            // Restore the previous route if synchronous
            // route execution fails.
            this.current = previous;

            throw error;
        }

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

        path = this.validatePath(path);

        return this.routes.has(path);
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(path) {

        path = this.validatePath(path);

        const removed = this.routes.delete(path);

        if (
            removed &&
            this.current === path
        ) {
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

        return Array.from(this.routes.keys());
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
    ROUTE DETAILS
    ==========================================
    */

    details(path) {

        path = this.validatePath(path);

        if (!this.routes.has(path)) {
            return null;
        }

        return {
            path,
            current: this.current === path,
            registered: true
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {
            module: "router",
            version: "4.2.0",
            status: "ready",
            routes: this.count(),
            current: this.current
        };
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadRouter = new LaunchpadRouter();

if (typeof window !== "undefined") {
    window.LaunchpadRouter = launchpadRouter;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadRouter;
}
