
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE ROUTER
Version: 4.2.0
====================================================

Features:
- Backward-compatible routing API
- Browser and Node.js support
- Route and handler validation
- Navigation history
- Route inspection
- Navigation statistics
- Safe route removal
- Lifecycle management
- Error diagnostics

====================================================
*/

(function initializeGovernanceRouter(root) {

    const VERSION = "4.2.0";

    class GovernanceRouter {

        constructor(options = {}) {
            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "Router options must be an object"
                );
            }

            this.routes = new Map();

            this.current = null;

            this.version = VERSION;

            this.destroyed = false;

            this.maxHistory =
                options.maxHistory === undefined
                    ? 100
                    : options.maxHistory;

            if (
                !Number.isSafeInteger(this.maxHistory) ||
                this.maxHistory < 0
            ) {
                throw new TypeError(
                    "maxHistory must be a non-negative safe integer"
                );
            }

            this.history = [];

            this.navigationCount = 0;

            this.failedNavigations = 0;

            this.lastError = null;

            this.createdAt = Date.now();

            this.lastNavigationAt = null;
        }

        // ============================================
        // INTERNAL VALIDATION
        // ============================================

        _assertActive() {
            if (this.destroyed) {
                throw new Error(
                    "Governance Router has been destroyed"
                );
            }
        }

        _validatePath(path) {
            if (
                typeof path !== "string" ||
                !path.trim() ||
                path.trim() !== path
            ) {
                throw new TypeError(
                    "Route path must be a non-empty trimmed string"
                );
            }

            if (
                path.length > 2048 ||
                /[\u0000-\u001f\u007f]/.test(path)
            ) {
                throw new TypeError(
                    "Invalid route path"
                );
            }

            return path;
        }

        _validateHandler(handler) {
            if (typeof handler !== "function") {
                throw new TypeError(
                    "Route handler must be a function"
                );
            }
        }

        _recordNavigation(path, status, error = null) {
            const record = {
                path,
                status,
                timestamp: Date.now()
            };

            if (error) {
                record.error =
                    error.message || "Navigation failed";
            }

            if (this.maxHistory > 0) {
                this.history.push(record);

                if (this.history.length > this.maxHistory) {
                    this.history.splice(
                        0,
                        this.history.length - this.maxHistory
                    );
                }
            }

            this.lastNavigationAt = record.timestamp;
        }

        // ============================================
        // REGISTER
        // ============================================

        register(path, handler) {
            this._assertActive();

            this._validatePath(path);
            this._validateHandler(handler);

            /*
             * Preserve original behavior:
             * registering an existing path replaces its handler.
             */
            this.routes.set(path, handler);

            return this;
        }

        // ============================================
        // NAVIGATE
        // ============================================

        navigate(path, ...args) {
            this._assertActive();

            this._validatePath(path);

            if (!this.routes.has(path)) {
                return false;
            }

            const handler = this.routes.get(path);

            this.current = path;

            this.navigationCount++;

            try {
                /*
                 * Keep synchronous invocation and original
                 * true/false return contract.
                 */
                handler(...args);

                this._recordNavigation(
                    path,
                    "success"
                );

                this.lastError = null;

                return true;

            } catch (error) {
                this.failedNavigations++;

                this.lastError = {
                    path,
                    message:
                        error?.message ||
                        "Route handler failed",
                    timestamp: Date.now()
                };

                this._recordNavigation(
                    path,
                    "failed",
                    error
                );

                /*
                 * Preserve original error propagation.
                 */
                throw error;
            }
        }

        // ============================================
        // CURRENT
        // ============================================

        currentRoute() {
            this._assertActive();

            return this.current;
        }

        // ============================================
        // EXISTS
        // ============================================

        exists(path) {
            this._assertActive();

            this._validatePath(path);

            return this.routes.has(path);
        }

        // ============================================
        // GET HANDLER
        // ============================================

        get(path) {
            this._assertActive();

            this._validatePath(path);

            return this.routes.get(path) || null;
        }

        // ============================================
        // REMOVE
        // ============================================

        remove(path) {
            this._assertActive();

            this._validatePath(path);

            /*
             * Preserve original behavior:
             * removing a route does not change current.
             */
            return this.routes.delete(path);
        }

        // ============================================
        // CLEAR
        // ============================================

        clear() {
            this._assertActive();

            this.routes.clear();

            this.current = null;

            this.history = [];

            return true;
        }

        // ============================================
        // LIST
        // ============================================

        list() {
            this._assertActive();

            return Array.from(
                this.routes.keys()
            );
        }

        // ============================================
        // COUNT
        // ============================================

        count() {
            this._assertActive();

            return this.routes.size;
        }

        // ============================================
        // HISTORY
        // ============================================

        getHistory(options = {}) {
            this._assertActive();

            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "History options must be an object"
                );
            }

            const limit =
                options.limit === undefined
                    ? this.history.length
                    : options.limit;

            if (
                !Number.isSafeInteger(limit) ||
                limit < 0
            ) {
                throw new TypeError(
                    "History limit must be a non-negative safe integer"
                );
            }

            return this.history
                .slice(-limit)
                .map(record => ({ ...record }));
        }

        // ============================================
        // CLEAR HISTORY
        // ============================================

        clearHistory() {
            this._assertActive();

            const previousCount = this.history.length;

            this.history = [];

            return previousCount;
        }

        // ============================================
        // ROUTE INFORMATION
        // ============================================

        describe(path) {
            this._assertActive();

            this._validatePath(path);

            if (!this.routes.has(path)) {
                return null;
            }

            return {
                path,
                registered: true,
                current: this.current === path,
                handlerType: typeof this.routes.get(path)
            };
        }

        // ============================================
        // HEALTH
        // ============================================

        health() {
            return {
                module: "router",
                version: VERSION,
                status: this.destroyed
                    ? "destroyed"
                    : "ready",
                routes: this.routes.size,
                current: this.current,
                historyEntries: this.history.length,
                maxHistory: this.maxHistory,
                navigationCount: this.navigationCount,
                failedNavigations: this.failedNavigations,
                lastError: this.lastError,
                createdAt: this.createdAt,
                lastNavigationAt: this.lastNavigationAt,
                timestamp: Date.now()
            };
        }

        // ============================================
        // DESTROY
        // ============================================

        destroy() {
            if (this.destroyed) {
                return true;
            }

            this.routes.clear();

            this.history = [];

            this.current = null;

            this.destroyed = true;

            return true;
        }
    }

    // ================================================
    // DEFAULT INSTANCE
    // ================================================

    const instance = new GovernanceRouter();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceRouter = instance;
        root.GovernanceRouterClass = GovernanceRouter;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;

        module.exports.Router = instance;
        module.exports.GovernanceRouter = GovernanceRouter;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
