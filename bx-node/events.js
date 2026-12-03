
"use strict";

/*
====================================================
BXS NETWORK
NODE EVENTS
Version: 4.2.0
====================================================
*/

class NodeEvents {

    constructor() {

        this.events = new Map();

    }

    /*
    ==========================================
    ON
    ==========================================
    */

    on(name, listener) {

        if (
            typeof name !== "string" ||
            !name.trim()
        ) {
            throw new TypeError("Event name must be a non-empty string.");
        }

        if (typeof listener !== "function") {
            throw new TypeError("Event listener must be a function.");
        }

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

        if (typeof listener !== "function") {
            throw new TypeError("Event listener must be a function.");
        }

        const wrapper = (...args) => {

            this.off(name, wrapper);

            listener(...args);

        };

        return this.on(name, wrapper);

    }

    /*
    ==========================================
    OFF
    ==========================================
    */

    off(name, listener) {

        if (!this.events.has(name)) {
            return this;
        }

        if (listener === undefined) {
            this.events.delete(name);
            return this;
        }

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

        const listeners = this.events.get(name);

        if (!listeners || listeners.length === 0) {
            return false;
        }

        for (const listener of [...listeners]) {
            listener(...args);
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

        return (
            this.events.has(name) &&
            this.events.get(name).length > 0
        );

    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return [...this.events.keys()];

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

        let listeners = 0;

        for (const entries of this.events.values()) {
            listeners += entries.length;
        }

        return {

            module: "events",

            status: "ready",

            events: this.count(),

            listeners,

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeEvents = new NodeEvents();
