
"use strict";

/*
====================================================
BXS NETWORK
LAUNCHPAD STORAGE
Version: 4.2.0
====================================================
*/

class LaunchpadStorage {

    constructor(namespace = "bx-launchpad") {

        if (
            typeof namespace !== "string" ||
            namespace.trim() === ""
        ) {
            throw new TypeError(
                "Storage namespace must be a non-empty string."
            );
        }

        this.namespace = namespace.trim();
    }

    /*
    ==========================================
    STORAGE ACCESS
    ==========================================
    */

    getStorage() {

        if (typeof globalThis === "undefined") {
            throw new Error(
                "Storage environment is unavailable."
            );
        }

        if (!globalThis.localStorage) {
            throw new Error(
                "localStorage is not supported."
            );
        }

        return globalThis.localStorage;
    }

    /*
    ==========================================
    VALIDATE KEY
    ==========================================
    */

    validateName(name) {

        if (
            typeof name !== "string" ||
            name.trim() === ""
        ) {
            throw new TypeError(
                "Storage key must be a non-empty string."
            );
        }

        return name;
    }

    /*
    ==========================================
    KEY
    ==========================================
    */

    key(name) {

        return `${this.namespace}:${this.validateName(name)}`;
    }

    /*
    ==========================================
    SET
    ==========================================
    */

    set(name, value) {

        const storage = this.getStorage();
        const storageKey = this.key(name);

        let serialized;

        try {

            serialized = JSON.stringify(value);

            if (serialized === undefined) {
                throw new TypeError(
                    "Value cannot be serialized to JSON."
                );
            }

        } catch (error) {

            throw new TypeError(
                `Storage serialization failed: ${error.message}`
            );
        }

        try {

            storage.setItem(
                storageKey,
                serialized
            );

        } catch (error) {

            throw new Error(
                `Storage write failed: ${error.message}`
            );
        }

        return value;
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name, fallback = null) {

        const storage = this.getStorage();
        const storageKey = this.key(name);

        let value;

        try {

            value = storage.getItem(storageKey);

        } catch (error) {

            throw new Error(
                `Storage read failed: ${error.message}`
            );
        }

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

        return (
            this.getStorage().getItem(
                this.key(name)
            ) !== null
        );
    }

    /*
    ==========================================
    REMOVE
    ==========================================
    */

    remove(name) {

        this.getStorage().removeItem(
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

        const storage = this.getStorage();
        const prefix = `${this.namespace}:`;
        const keys = [];

        for (
            let index = 0;
            index < storage.length;
            index++
        ) {

            const key = storage.key(index);

            if (
                typeof key === "string" &&
                key.startsWith(prefix)
            ) {
                keys.push(key);
            }
        }

        for (const key of keys) {
            storage.removeItem(key);
        }

        return true;
    }

    /*
    ==========================================
    KEYS
    ==========================================
    */

    keys() {

        const storage = this.getStorage();
        const prefix = `${this.namespace}:`;
        const result = [];

        for (
            let index = 0;
            index < storage.length;
            index++
        ) {

            const key = storage.key(index);

            if (
                typeof key === "string" &&
                key.startsWith(prefix)
            ) {
                result.push(key);
            }
        }

        return result;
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

        try {

            const storage = this.getStorage();

            return {
                module: "storage",
                version: "4.2.0",
                namespace: this.namespace,
                status: "ready",
                available: true,
                entries: this.count(),
                storageLength: storage.length
            };

        } catch (error) {

            return {
                module: "storage",
                version: "4.2.0",
                namespace: this.namespace,
                status: "unavailable",
                available: false,
                entries: 0,
                error: error.message
            };
        }
    }

}

/*
====================================================
EXPORTS
====================================================
*/

const launchpadStorage = new LaunchpadStorage();

if (typeof window !== "undefined") {
    window.LaunchpadStorage = launchpadStorage;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = launchpadStorage;
}
