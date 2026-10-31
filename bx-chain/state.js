
"use strict";

class ChainState {
  static version = "4.2.0";

  static listeners = new Set();
  static events = new Map();

  static initialized = false;
  static lastError = null;
  static revision = 0;

  static transactions = Promise.resolve();
  static persistQueue = Promise.resolve();

  static defaults = {
    blockchain: {
      height: 0,
      blockCount: 0,
      transactionCount: 0,
      validatorCount: 0,
      status: "unknown"
    },
    network: {
      status: "unknown",
      peers: [],
      peerCount: 0
    },
    synchronization: {
      status: "unknown",
      progress: 0,
      localHeight: 0,
      networkHeight: 0
    },
    consensus: {
      status: "unknown",
      height: 0,
      round: 0
    },
    mempool: {
      size: 0,
      transactions: []
    },
    statistics: {},
    analytics: {},
    ui: {
      loading: false,
      refreshing: false,
      activeTab: "overview",
      error: null
    }
  };

  static data = ChainState.createDefaults();

  // --------------------------------------------------
  // Core helpers
  // --------------------------------------------------

  static createDefaults() {
    return this.clone(this.defaults);
  }

  static isPlainObject(value) {
    if (!value || typeof value !== "object") {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
      prototype === Object.prototype ||
      prototype === null
    );
  }

  static clone(value) {
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch {
        // Continue with JSON fallback.
      }
    }

    try {
      return JSON.parse(JSON.stringify(value));
    } catch (error) {
      throw new TypeError(
        `State value cannot be cloned: ${error.message}`
      );
    }
  }

  static validateState(value, label = "State") {
    if (!this.isPlainObject(value)) {
      throw new TypeError(`${label} must be a plain object`);
    }

    this.clone(value);

    return true;
  }

  static normalizePath(path) {
    const parts = Array.isArray(path)
      ? path.map(String)
      : String(path ?? "").split(".").filter(Boolean);

    if (parts.length === 0) {
      throw new TypeError("State path cannot be empty");
    }

    const forbidden = new Set([
      "__proto__",
      "prototype",
      "constructor"
    ]);

    for (const part of parts) {
      if (forbidden.has(part)) {
        throw new TypeError(
          `Unsafe state path segment: ${part}`
        );
      }
    }

    return parts;
  }

  static merge(target, source) {
    if (!this.isPlainObject(target)) {
      throw new TypeError("Merge target must be a plain object");
    }

    if (!this.isPlainObject(source)) {
      return target;
    }

    for (const [key, value] of Object.entries(source)) {
      if (
        key === "__proto__" ||
        key === "prototype" ||
        key === "constructor"
      ) {
        throw new TypeError(`Unsafe state key: ${key}`);
      }

      if (this.isPlainObject(value)) {
        const existing = this.isPlainObject(target[key])
          ? target[key]
          : {};

        target[key] = this.merge(
          { ...existing },
          value
        );
      } else {
        target[key] = this.clone(value);
      }
    }

    return target;
  }

  static readPath(source, path, fallback) {
    const parts = Array.isArray(path)
      ? path
      : this.normalizePath(path);

    let current = source;

    for (const part of parts) {
      if (
        current === null ||
        current === undefined ||
        !Object.prototype.hasOwnProperty.call(
          Object(current),
          part
        )
      ) {
        return fallback;
      }

      current = current[part];
    }

    return current === undefined ? fallback : current;
  }

  static writePath(source, path, value) {
    const parts = this.normalizePath(path);
    let current = source;

    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index];

      if (
        !this.isPlainObject(current[part])
      ) {
        current[part] = {};
      }

      current = current[part];
    }

    const key = parts[parts.length - 1];
    const previous = current[key];

    current[key] = this.clone(value);

    return {
      previous,
      value: current[key],
      path: parts.join(".")
    };
  }

  static deletePath(source, path) {
    const parts = this.normalizePath(path);
    let current = source;

    for (let index = 0; index < parts.length - 1; index += 1) {
      current = current?.[parts[index]];

      if (!this.isPlainObject(current)) {
        return {
          deleted: false,
          previous: undefined
        };
      }
    }

    const key = parts[parts.length - 1];

    if (!Object.prototype.hasOwnProperty.call(current, key)) {
      return {
        deleted: false,
        previous: undefined
      };
    }

    const previous = current[key];
    delete current[key];

    return {
      deleted: true,
      previous
    };
  }

  // --------------------------------------------------
  // Initialization and snapshots
  // --------------------------------------------------

  static initialize(initialState = {}) {
    this.validateState(initialState, "Initial state");

    const next = this.merge(
      this.createDefaults(),
      initialState
    );

    const previous = this.clone(this.data);

    this.data = next;
    this.initialized = true;
    this.lastError = null;

    this.commit({
      type: "initialize",
      path: "",
      previous,
      value: this.clone(next)
    });

    this.emit("initialized", this.getSnapshot());

    return this.getSnapshot();
  }

  static getSnapshot() {
    return {
      version: this.version,
      revision: this.revision,
      initialized: this.initialized,
      data: this.clone(this.data)
    };
  }

  static getState(path, fallback = undefined) {
    if (
      path === undefined ||
      path === null ||
      path === ""
    ) {
      return this.clone(this.data);
    }

    const parts = Array.isArray(path)
      ? path.map(String)
      : this.normalizePath(path);

    const value = this.readPath(
      this.data,
      parts,
      fallback
    );

    return value === fallback
      ? fallback
      : this.clone(value);
  }

  static hasState(path) {
    const marker = Symbol("missing");

    return this.readPath(
      this.data,
      this.normalizePath(path),
      marker
    ) !== marker;
  }

  // --------------------------------------------------
  // State mutations
  // --------------------------------------------------

  static setState(path, value, options = {}) {
    const parts = this.normalizePath(path);

    // Validate that the value can safely be cloned.
    const clonedValue = this.clone(value);

    const previous = this.readPath(
      this.data,
      parts,
      undefined
    );

    if (Object.is(previous, clonedValue)) {
      return this.clone(clonedValue);
    }

    const result = this.writePath(
      this.data,
      parts,
      clonedValue
    );

    this.commit({
      type: "set",
      path: result.path,
      previous: this.clone(result.previous),
      value: this.clone(result.value),
      silent: options.silent === true
    });

    return this.clone(result.value);
  }

  static updateState(path, updater, options = {}) {
    if (typeof updater !== "function") {
      throw new TypeError("Updater must be a function");
    }

    const current = this.getState(path);
    const next = updater(current);

    return this.setState(path, next, options);
  }

  static patchState(path, patch, options = {}) {
    this.validateState(patch, "Patch");

    const current = this.getState(path, {});

    const next = this.merge(
      this.isPlainObject(current)
        ? current
        : {},
      patch
    );

    return this.setState(path, next, options);
  }

  static deleteState(path, options = {}) {
    const result = this.deletePath(this.data, path);

    if (!result.deleted) {
      return false;
    }

    this.commit({
      type: "delete",
      path: this.normalizePath(path).join("."),
      previous: this.clone(result.previous),
      value: undefined,
      silent: options.silent === true
    });

    return true;
  }

  static replaceState(nextState, options = {}) {
    this.validateState(nextState, "Replacement state");

    const previous = this.clone(this.data);

    this.data = this.merge(
      this.createDefaults(),
      nextState
    );

    this.commit({
      type: "replace",
      path: "",
      previous,
      value: this.clone(this.data),
      silent: options.silent === true
    });

    return this.getSnapshot();
  }

  static resetState(options = {}) {
    const previous = this.clone(this.data);

    this.data = this.createDefaults();

    this.commit({
      type: "reset",
      path: "",
      previous,
      value: this.clone(this.data),
      silent: options.silent === true
    });

    return this.getSnapshot();
  }

  // --------------------------------------------------
  // Revision and notifications
  // --------------------------------------------------

  static commit(change) {
    this.revision += 1;
    this.lastError = null;

    const event = {
      ...change,
      revision: this.revision,
      timestamp: Date.now()
    };

    if (!change.silent) {
      this.notify(event);
      this.emit("change", event);
      this.emit(`change:${change.path}`, event);
    }

    return event;
  }

  static notify(event) {
    const snapshot = this.getSnapshot();

    for (const listener of [...this.listeners]) {
      try {
        listener(event, snapshot);
      } catch (error) {
        this.recordError(error);
      }
    }
  }

  static subscribe(listener, options = {}) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    if (options.immediate === true) {
      try {
        listener(
          {
            type: "snapshot",
            path: "",
            revision: this.revision,
            timestamp: Date.now()
          },
          this.getSnapshot()
        );
      } catch (error) {
        this.recordError(error);
      }
    }

    return () => this.listeners.delete(listener);
  }

  static subscribePath(path, listener, options = {}) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    const target = Array.isArray(path)
      ? path.map(String).join(".")
      : this.normalizePath(path).join(".");

    return this.subscribe((event, snapshot) => {
      const changed = event.path || "";

      const matches =
        changed === target ||
        changed.startsWith(`${target}.`) ||
        target.startsWith(`${changed}.`) ||
        changed === "";

      if (matches) {
        listener(
          this.getState(target),
          event,
          snapshot
        );
      }
    }, options);
  }

  // --------------------------------------------------
  // Custom events
  // --------------------------------------------------

  static on(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    if (typeof eventName !== "string" || !eventName.trim()) {
      throw new TypeError("Event name must be a non-empty string");
    }

    if (!this.events.has(eventName)) {
      this.events.set(eventName, new Set());
    }

    this.events.get(eventName).add(listener);

    return () => this.off(eventName, listener);
  }

  static once(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    let unsubscribe;

    const wrapper = (...args) => {
      unsubscribe();
      listener(...args);
    };

    unsubscribe = this.on(eventName, wrapper);

    return unsubscribe;
  }

  static off(eventName, listener) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) {
      return false;
    }

    const removed = callbacks.delete(listener);

    if (callbacks.size === 0) {
      this.events.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) {
      return;
    }

    for (const callback of [...callbacks]) {
      try {
        callback(payload);
      } catch (error) {
        this.recordError(error);
      }
    }
  }

  // --------------------------------------------------
  // Atomic transactions
  // --------------------------------------------------

  static async transaction(callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Transaction callback must be a function");
    }

    const execute = async () => {
      const startingRevision = this.revision;
      const before = this.clone(this.data);
      const draft = this.clone(before);

      const api = {
        get: (path, fallback) => {
          if (path === undefined || path === null || path === "") {
            return this.clone(draft);
          }

          return this.clone(
            this.readPath(
              draft,
              this.normalizePath(path),
              fallback
            )
          );
        },

        set: (path, value) => {
          return this.writePath(
            draft,
            path,
            value
          ).value;
        },

        update: (path, updater) => {
          if (typeof updater !== "function") {
            throw new TypeError("Updater must be a function");
          }

          const current = this.readPath(
            draft,
            this.normalizePath(path),
            undefined
          );

          const next = updater(this.clone(current));

          this.writePath(draft, path, next);

          return this.clone(next);
        },

        patch: (path, patch) => {
          this.validateState(patch, "Transaction patch");

          const current = this.readPath(
            draft,
            this.normalizePath(path),
            {}
          );

          const next = this.merge(
            this.isPlainObject(current)
              ? this.clone(current)
              : {},
            patch
          );

          this.writePath(draft, path, next);

          return this.clone(next);
        },

        delete: path => {
          return this.deletePath(draft, path).deleted;
        }
      };

      const result = await callback(api);

      // Optimistic concurrency protection:
      // do not overwrite external changes made while awaiting.
      if (this.revision !== startingRevision) {
        const error = new Error(
          "State transaction conflict: state changed during transaction"
        );

        error.code = "STATE_TRANSACTION_CONFLICT";

        throw error;
      }

      this.validateState(draft, "Transaction result");

      this.data = draft;

      this.commit({
        type: "transaction",
        path: "",
        previous: before,
        value: this.clone(draft)
      });

      return result;
    };

    const operation = this.transactions.then(
      execute,
      execute
    );

    this.transactions = operation.catch(() => undefined);

    try {
      return await operation;
    } catch (error) {
      this.recordError(error);

      this.emit("rollback", {
        error,
        revision: this.revision,
        timestamp: Date.now()
      });

      throw error;
    }
  }

  // --------------------------------------------------
  // Persistence
  // --------------------------------------------------

  static getStorage(options = {}) {
    if (options.storage) {
      return options.storage;
    }

    if (
      typeof window !== "undefined" &&
      window.ChainStorage
    ) {
      return window.ChainStorage;
    }

    return null;
  }

  static async persist(options = {}) {
    const storage = this.getStorage(options);

    if (!storage || typeof storage.set !== "function") {
      return false;
    }

    const key = options.key || "state";

    // Capture an immutable snapshot before waiting in the queue.
    const snapshot = this.getSnapshot();

    const execute = async () => {
      try {
        const payload = {
          version: this.version,
          revision: snapshot.revision,
          savedAt: Date.now(),
          data: snapshot.data
        };

        const success = await storage.set(key, payload);

        if (success === false) {
          throw new Error("Storage rejected state persistence");
        }

        this.emit("persisted", {
          key,
          revision: snapshot.revision,
          timestamp: Date.now()
        });

        return true;
      } catch (error) {
        this.recordError(error);

        this.emit("error", {
          operation: "persist",
          key,
          error
        });

        return false;
      }
    };

    const operation = this.persistQueue.then(
      execute,
      execute
    );

    this.persistQueue = operation.catch(() => false);

    return operation;
  }

  static async hydrate(options = {}) {
    const storage = this.getStorage(options);

    if (!storage || typeof storage.get !== "function") {
      return false;
    }

    const key = options.key || "state";

    try {
      const stored = await storage.get(key, null);

      if (!stored || !this.isPlainObject(stored)) {
        return false;
      }

      let restored;

      if (this.isPlainObject(stored.data)) {
        restored = stored.data;
      } else {
        // Legacy storage format.
        restored = stored;
      }

      this.validateState(restored, "Stored state");

      const snapshot = this.replaceState(restored, {
        silent: options.silent === true
      });

      this.emit("hydrated", {
        key,
        storedVersion: stored.version ?? null,
        revision: snapshot.revision,
        timestamp: Date.now()
      });

      return true;
    } catch (error) {
      this.recordError(error);

      this.emit("error", {
        operation: "hydrate",
        key,
        error
      });

      return false;
    }
  }

  // --------------------------------------------------
  // Status and diagnostics
  // --------------------------------------------------

  static getRevision() {
    return this.revision;
  }

  static getLastError() {
    return this.lastError;
  }

  static getStatus() {
    return {
      version: this.version,
      initialized: this.initialized,
      revision: this.revision,
      subscribers: this.listeners.size,
      eventTypes: [...this.events.keys()],
      transactionQueuePending: this.transactions !== null,
      lastError: this.lastError
        ? String(
            this.lastError.message ||
            this.lastError
          )
        : null
    };
  }

  static recordError(error) {
    this.lastError = error instanceof Error
      ? error
      : new Error(String(error));

    return this.lastError;
  }

  static clearError() {
    this.lastError = null;
  }

  // --------------------------------------------------
  // Cleanup
  // --------------------------------------------------

  static destroy() {
    this.listeners.clear();
    this.events.clear();

    this.initialized = false;

    this.emit("destroyed", {
      revision: this.revision,
      timestamp: Date.now()
    });
  }
}

// --------------------------------------------------
// Exports
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainState = ChainState;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainState;
}
