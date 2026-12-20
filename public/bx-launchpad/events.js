
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD EVENTS
Version: 4.2.0
====================================================
*/

class LaunchpadEvents {

    constructor() {

        this.events = new Map();
    }

    /*
    ==========================================
    VALIDATE EVENT NAME
    ==========================================
    */

    validateName(name) {

        if (
            typeof name !== "string" ||
            name.trim() === ""
        ) {
            throw new TypeError(
                "Event name must be a non-empty string."
            );
        }

        return name;
    }

    /*
    ==========================================
    VALIDATE LISTENER
    ==========================================
    */

    validateListener(listener) {

        if (typeof listener !== "function") {
            throw new TypeError(
                "Event listener must be a function."
            );
        }

        return listener;
    }

    /*
    ==========================================
    ON
    ==========================================
    */

    on(name, listener) {

        name = this.validateName(name);
        listener = this.validateListener(listener);

        if (!this.events.has(name)) {
            this.events.set(name, []);
        }

        this.events.get(name).push(listener);

        return this;
    }

    /*
    ==========================================
    ONCE
    ==========================================
    */

    once(name, listener) {

        name = this.validateName(name);
        listener = this.validateListener(listener);

        const wrapper = (...args) => {

            this.off(name, wrapper);

            return listener(...args);
        };

        return this.on(name, wrapper);
    }

    /*
    ==========================================
    OFF
    ==========================================
    */

    off(name, listener) {

        name = this.validateName(name);

        if (!this.events.has(name)) {
            return this;
        }

        if (listener === undefined) {
            this.events.delete(name);
            return this;
        }

        listener = this.validateListener(listener);

        const remaining = this.events
            .get(name)
            .filter(event => event !== listener);

        if (remaining.length === 0) {
            this.events.delete(name);
        } else {
            this.events.set(name, remaining);
        }

        return this;
    }

    /*
    ==========================================
    EMIT
    ==========================================
    */

    emit(name, ...args) {

        name = this.validateName(name);

        if (!this.events.has(name)) {
            return false;
        }

        // Snapshot prevents listener changes from
        // unexpectedly affecting the current dispatch.
        const listeners = [
            ...this.events.get(name)
        ];

        let firstError = null;

        for (const listener of listeners) {

            try {

                listener(...args);

            } catch (error) {

                if (firstError === null) {
                    firstError = error;
                }
            }
        }

        // Preserve error visibility after all listeners run.
        if (firstError !== null) {
            throw firstError;
        }

        return true;
    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear(name) {

        if (name !== undefined) {

            name = this.validateName(name);

            this.events.delete(name);

        } else {

            this.events.clear();
        }

        return this;
    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        name = this.validateName(name);

        return this.events.has(name);
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(this.events.keys());
    }

    /*
    ==========================================
    LISTENER COUNT
    ==========================================
    */

    listenerCount(name) {

        name = this.validateName(name);

        return this.events.has(name)
            ? this.events.get(name).length
            : 0;
    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.events.size;
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        let totalListeners = 0;

        for (const listeners of this.events.values()) {
            totalListeners += listeners.length;
        }

        return {
            module: "events",
            version: "4.2.0",
            status: "ready",
            events: this.count(),
            listeners: totalListeners
        };
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadEvents = new LaunchpadEvents();

if (typeof window !== "undefined") {
    window.LaunchpadEvents = launchpadEvents;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadEvents;
}
