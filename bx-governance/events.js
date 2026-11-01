
"use strict";

/*
====================================================
BXS NETWORK
GOVERNANCE EVENTS
Version: 4.2.0
====================================================

Features:
- Backward-compatible event API
- Browser and Node.js support
- on / once / off
- Safe listener iteration
- Listener limits
- Event inspection
- removeAllListeners
- waitFor with timeout and AbortSignal
- Error diagnostics
- Lifecycle management

====================================================
*/

(function initializeGovernanceEvents(root) {

    const VERSION = "4.2.0";

    class GovernanceEvents {

        constructor(options = {}) {
            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                throw new TypeError(
                    "Events options must be an object"
                );
            }

            this.events = new Map();

            this.version = VERSION;

            this.destroyed = false;

            this.maxListeners =
                options.maxListeners === undefined
                    ? 100
                    : options.maxListeners;

            if (
                !Number.isSafeInteger(this.maxListeners) ||
                this.maxListeners < 1
            ) {
                throw new TypeError(
                    "maxListeners must be a positive safe integer"
                );
            }

            this.emittedCount = 0;

            this.listenerCalls = 0;

            this.listenerErrors = 0;

            this.lastListenerError = null;

            this.createdAt = Date.now();

            this.lastEmittedAt = null;
        }

        // ============================================
        // INTERNAL VALIDATION
        // ============================================

        _assertActive() {
            if (this.destroyed) {
                throw new Error(
                    "Governance Events has been destroyed"
                );
            }
        }

        _validateName(name) {
            if (
                typeof name !== "string" ||
                !name.trim() ||
                name.trim() !== name
            ) {
                throw new TypeError(
                    "Event name must be a non-empty trimmed string"
                );
            }

            if (
                name.length > 256 ||
                /[\u0000-\u001f\u007f]/.test(name)
            ) {
                throw new TypeError(
                    "Invalid event name"
                );
            }

            return name;
        }

        _validateListener(listener) {
            if (typeof listener !== "function") {
                throw new TypeError(
                    "Event listener must be a function"
                );
            }
        }

        _getListeners(name) {
            return this.events.get(name) || [];
        }

        // ============================================
        // ON
        // ============================================

        on(name, listener) {
            this._assertActive();

            this._validateName(name);
            this._validateListener(listener);

            const listeners = this._getListeners(name);

            if (listeners.length >= this.maxListeners) {
                throw new Error(
                    `Maximum listeners reached for event: ${name}`
                );
            }

            if (!this.events.has(name)) {
                this.events.set(name, []);
            }

            this.events.get(name).push(listener);

            return this;
        }

        // ============================================
        // ONCE
        // ============================================

        once(name, listener) {
            this._assertActive();

            this._validateName(name);
            this._validateListener(listener);

            const emitter = this;

            function wrapper(...args) {
                emitter.off(name, wrapper);

                return listener.apply(this, args);
            }

            // Preserve reference to the original callback.
            wrapper.listener = listener;

            this.on(name, wrapper);

            return this;
        }

        // ============================================
        // OFF
        // ============================================

        off(name, listener) {
            this._assertActive();

            this._validateName(name);
            this._validateListener(listener);

            if (!this.events.has(name)) {
                return this;
            }

            const remaining = this.events
                .get(name)
                .filter(event => {
                    return (
                        event !== listener &&
                        event.listener !== listener
                    );
                });

            if (remaining.length === 0) {
                this.events.delete(name);
            } else {
                this.events.set(name, remaining);
            }

            return this;
        }

        // ============================================
        // EMIT
        // ============================================

        emit(name, ...args) {
            this._assertActive();

            this._validateName(name);

            if (!this.events.has(name)) {
                return false;
            }

            /*
             * Snapshot prevents listener additions/removals
             * from corrupting the current iteration.
             */
            const listeners = [
                ...this.events.get(name)
            ];

            this.emittedCount++;

            this.lastEmittedAt = Date.now();

            for (const listener of listeners) {
                /*
                 * A listener removed before its turn
                 * should not be executed.
                 */
                if (
                    !this.events.has(name) ||
                    !this.events.get(name).includes(listener)
                ) {
                    continue;
                }

                try {
                    this.listenerCalls++;

                    listener(...args);
                } catch (error) {
                    this.listenerErrors++;

                    this.lastListenerError = {
                        event: name,
                        message:
                            error?.message ||
                            "Event listener failed",
                        timestamp: Date.now()
                    };

                    /*
                     * Preserve original behavior:
                     * listener errors propagate to the caller.
                     */
                    throw error;
                }
            }

            return true;
        }

        // ============================================
        // CLEAR
        // ============================================

        clear(name) {
            this._assertActive();

            if (name !== undefined && name !== null) {
                this._validateName(name);

                this.events.delete(name);
            } else {
                this.events.clear();
            }

            return this;
        }

        // ============================================
        // REMOVE ALL LISTENERS
        // ============================================

        removeAllListeners(name) {
            return this.clear(name);
        }

        // ============================================
        // HAS
        // ============================================

        has(name) {
            this._assertActive();

            this._validateName(name);

            return (
                this.events.has(name) &&
                this.events.get(name).length > 0
            );
        }

        // ============================================
        // LIST
        // ============================================

        list() {
            this._assertActive();

            return Array.from(
                this.events.keys()
            );
        }

        // ============================================
        // COUNT
        // ============================================

        count(name) {
            this._assertActive();

            if (name !== undefined) {
                this._validateName(name);

                return this._getListeners(name).length;
            }

            return this.events.size;
        }

        // ============================================
        // LISTENER COUNT
        // ============================================

        listenerCount(name) {
            this._assertActive();

            this._validateName(name);

            return this._getListeners(name).length;
        }

        // ============================================
        // EVENT NAMES
        // ============================================

        eventNames() {
            return this.list();
        }

        // ============================================
        // WAIT FOR EVENT
        // ============================================

        waitFor(name, options = {}) {
            this._assertActive();

            this._validateName(name);

            if (
                !options ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                return Promise.reject(
                    new TypeError("Invalid waitFor options")
                );
            }

            const timeout =
                options.timeout === undefined
                    ? 0
                    : options.timeout;

            if (
                !Number.isFinite(timeout) ||
                timeout < 0
            ) {
                return Promise.reject(
                    new TypeError(
                        "timeout must be a non-negative number"
                    )
                );
            }

            const signal = options.signal;

            if (
                signal !== undefined &&
                (
                    !signal ||
                    typeof signal.addEventListener !== "function"
                )
            ) {
                return Promise.reject(
                    new TypeError("Invalid AbortSignal")
                );
            }

            if (signal?.aborted) {
                return Promise.reject(
                    signal.reason ||
                    new Error("Event wait aborted")
                );
            }

            return new Promise((resolve, reject) => {
                let timer = null;
                let settled = false;

                const cleanup = () => {
                    this.off(name, handler);

                    if (timer !== null) {
                        clearTimeout(timer);
                        timer = null;
                    }

                    if (signal) {
                        signal.removeEventListener(
                            "abort",
                            abortHandler
                        );
                    }
                };

                const finish = (callback, value) => {
                    if (settled) {
                        return;
                    }

                    settled = true;

                    cleanup();

                    callback(value);
                };

                const handler = (...args) => {
                    finish(resolve, args);
                };

                const abortHandler = () => {
                    finish(
                        reject,
                        signal.reason ||
                        new Error("Event wait aborted")
                    );
                };

                try {
                    this.on(name, handler);

                    if (signal) {
                        signal.addEventListener(
                            "abort",
                            abortHandler,
                            { once: true }
                        );
                    }

                    if (timeout > 0) {
                        timer = setTimeout(() => {
                            finish(
                                reject,
                                new Error(
                                    `Timeout waiting for event: ${name}`
                                )
                            );
                        }, timeout);
                    }
                } catch (error) {
                    finish(reject, error);
                }
            });
        }

        // ============================================
        // HEALTH
        // ============================================

        health() {
            let totalListeners = 0;

            for (const listeners of this.events.values()) {
                totalListeners += listeners.length;
            }

            return {
                module: "events",
                version: VERSION,
                status: this.destroyed
                    ? "destroyed"
                    : "ready",
                events: this.events.size,
                totalListeners,
                maxListeners: this.maxListeners,
                emittedCount: this.emittedCount,
                listenerCalls: this.listenerCalls,
                listenerErrors: this.listenerErrors,
                lastListenerError: this.lastListenerError,
                createdAt: this.createdAt,
                lastEmittedAt: this.lastEmittedAt,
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

            this.events.clear();

            this.destroyed = true;

            return true;
        }
    }

    // ================================================
    // DEFAULT INSTANCE
    // ================================================

    const instance = new GovernanceEvents();

    // ================================================
    // BROWSER EXPORT
    // ================================================

    if (root) {
        root.GovernanceEvents = instance;
        root.GovernanceEventsClass = GovernanceEvents;
    }

    // ================================================
    // COMMONJS EXPORT
    // ================================================

    if (
        typeof module !== "undefined" &&
        module.exports
    ) {
        module.exports = instance;

        module.exports.Events = instance;
        module.exports.GovernanceEvents = GovernanceEvents;
        module.exports.VERSION = VERSION;
    }

})(
    typeof window !== "undefined"
        ? window
        : typeof globalThis !== "undefined"
            ? globalThis
            : null
);
