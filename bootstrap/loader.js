
"use strict";

/*
====================================================
BXS NETWORK
BOOTSTRAP LOADER
Version: 4.2.0
====================================================

Responsibilities:
- Load internal application modules
- Validate module paths
- Prevent loading outside the configured root
- Cache loaded modules
- Support unloading and cache cleanup
- Expose loader health information

====================================================
*/

const path = require("path");
const fs = require("fs");

class Loader {

    constructor(options = {}) {

        if (
            options === null ||
            typeof options !== "object" ||
            Array.isArray(options)
        ) {
            throw new TypeError(
                "Loader options must be an object"
            );
        }

        this.root = path.resolve(
            options.root || process.cwd()
        );

        this.modules = new Map();

        this.clearRequireCache =
            options.clearRequireCache !== false;

        this.initialized = false;

        this.lastError = null;

        this._initializeRoot();
    }

    /*
    ==========================================
    INITIALIZE ROOT
    ==========================================
    */

    _initializeRoot() {

        if (!fs.existsSync(this.root)) {
            throw new Error(
                `Loader root does not exist: ${this.root}`
            );
        }

        const stats = fs.statSync(this.root);

        if (!stats.isDirectory()) {
            throw new Error(
                "Loader root must be a directory"
            );
        }

        this.root = fs.realpathSync(this.root);

        this.initialized = true;
    }

    /*
    ==========================================
    VALIDATE MODULE NAME
    ==========================================
    */

    _validateName(name) {

        if (
            typeof name !== "string" ||
            name.trim().length === 0
        ) {
            throw new TypeError(
                "Module name must be a non-empty string"
            );
        }

        if (name.includes("\0")) {
            throw new Error(
                "Module name contains an invalid character"
            );
        }

        return name.trim();
    }

    /*
    ==========================================
    RESOLVE MODULE PATH
    ==========================================
    */

    _resolve(name) {

        const moduleName = this._validateName(name);

        const absolutePath = path.resolve(
            this.root,
            moduleName
        );

        const relativePath = path.relative(
            this.root,
            absolutePath
        );

        if (
            relativePath === ".." ||
            relativePath.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relativePath)
        ) {
            throw new Error(
                `Module path is outside loader root: ${moduleName}`
            );
        }

        const resolvedPath = require.resolve(
            absolutePath
        );

        const realPath = fs.realpathSync(
            resolvedPath
        );

        const realRelativePath = path.relative(
            this.root,
            realPath
        );

        if (
            realRelativePath === ".." ||
            realRelativePath.startsWith(`..${path.sep}`) ||
            path.isAbsolute(realRelativePath)
        ) {
            throw new Error(
                `Resolved module is outside loader root: ${moduleName}`
            );
        }

        return {
            name: moduleName,
            path: realPath
        };
    }

    /*
    ==========================================
    LOAD
    ==========================================
    */

    load(name) {

        const resolved = this._resolve(name);

        const cacheKey = resolved.name;

        if (this.modules.has(cacheKey)) {
            return this.modules.get(cacheKey).exports;
        }

        try {

            const loadedModule = require(
                resolved.path
            );

            this.modules.set(cacheKey, {
                path: resolved.path,
                exports: loadedModule,
                loadedAt: new Date().toISOString()
            });

            this.lastError = null;

            return loadedModule;

        } catch (error) {

            this.lastError = {
                module: cacheKey,
                message: error.message,
                timestamp: new Date().toISOString()
            };

            throw error;
        }
    }

    /*
    ==========================================
    LOAD MANY
    ==========================================
    */

    loadMany(names = []) {

        if (!Array.isArray(names)) {
            throw new TypeError(
                "loadMany expects an array of module names"
            );
        }

        const modules = {};

        for (const name of names) {

            const moduleName = this._validateName(name);

            modules[moduleName] = this.load(moduleName);
        }

        return modules;
    }

    /*
    ==========================================
    HAS
    ==========================================
    */

    has(name) {

        const moduleName = this._validateName(name);

        return this.modules.has(moduleName);
    }

    /*
    ==========================================
    GET
    ==========================================
    */

    get(name) {

        const moduleName = this._validateName(name);

        const entry = this.modules.get(moduleName);

        return entry
            ? entry.exports
            : undefined;
    }

    /*
    ==========================================
    UNLOAD
    ==========================================
    */

    unload(name, options = {}) {

        const moduleName = this._validateName(name);

        const entry = this.modules.get(moduleName);

        if (!entry) {
            return false;
        }

        const shouldClearCache =
            options.clearRequireCache !== undefined
                ? options.clearRequireCache
                : this.clearRequireCache;

        this.modules.delete(moduleName);

        if (shouldClearCache) {

            const cacheEntry =
                require.cache[entry.path];

            if (cacheEntry) {
                delete require.cache[entry.path];
            }
        }

        return true;
    }

    /*
    ==========================================
    CLEAR
    ==========================================
    */

    clear(options = {}) {

        const shouldClearCache =
            options.clearRequireCache !== undefined
                ? options.clearRequireCache
                : this.clearRequireCache;

        if (shouldClearCache) {

            for (const entry of this.modules.values()) {

                if (require.cache[entry.path]) {
                    delete require.cache[entry.path];
                }
            }
        }

        this.modules.clear();

        this.lastError = null;

        return true;
    }

    /*
    ==========================================
    LIST
    ==========================================
    */

    list() {

        return Array.from(
            this.modules.keys()
        );
    }

    /*
    ==========================================
    GET DETAILS
    ==========================================
    */

    details() {

        return Array.from(
            this.modules.entries()
        ).map(([name, entry]) => ({

            name,

            loadedAt: entry.loadedAt

        }));
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            healthy: this.initialized,

            initialized: this.initialized,

            rootConfigured: Boolean(this.root),

            loaded: this.modules.size,

            modules: this.list(),

            lastError: this.lastError

        };
    }

}

module.exports = Loader;
