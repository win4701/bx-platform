
"use strict";

/*
====================================================
BXS NETWORK
NODE STORAGE
Version: 4.2.0
====================================================
*/

class NodeStorage {

    constructor(namespace = "bx-node") {

        this.namespace = namespace;

    }

    /*
    ==========================================
    KEY
    ==========================================
    */

    key(name) {

        return `${this.namespace}:${name}`;

    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(name, value) {

        const serialized = JSON.stringify(value);

        if (serialized === undefined) {
            throw new TypeError(
                "Storage value cannot be serialized."
            );
        }

        localStorage.setItem(
            this.key(name),
            serialized
        );

        return value;

    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name, fallback = null) {

        const value = localStorage.getItem(
            this.key(name)
        );

        if (value === null) {
            return fallback;
        }

        try {

            return JSON.parse(value);

        } catch {

            return fallback;

        }

    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        return localStorage.getItem(
            this.key(name)
        ) !== null;

    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        localStorage.removeItem(
            this.key(name)
        );

        return true;

    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear() {

        const prefix = `${this.namespace}:`;

        const keys = Object.keys(localStorage);

        for (const key of keys) {

            if (key.startsWith(prefix)) {
                localStorage.removeItem(key);
            }

        }

        return true;

    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        const prefix = `${this.namespace}:`;

        return Object.keys(localStorage).filter(
            key => key.startsWith(prefix)
        );

    }

    /*
    ==========================================
    COUNT
    ==========================================
    */

    count() {

        return this.keys().length;

    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            module: "storage",

            namespace: this.namespace,

            entries: this.count(),

            version: "4.2.0"

        };

    }

}

/*
==========================================
GLOBAL EXPORT
==========================================
*/

window.NodeStorage = new NodeStorage();
