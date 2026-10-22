
"use strict";

class ChainState {
  static version = 3;
  static listeners = new Set();
  static events = new Map();
  static initialized = false;
  static lastError = null;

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
  static revision = 0;
  static transactions = Promise.resolve();

  static createDefaults() {
    return JSON.parse(JSON.stringify(this.defaults));
  }

  static initialize(initialState = {}) {
    this.data = this.merge(
      this.createDefaults(),
      initialState
    );

    this.initialized = true;
    this.lastError = null;
    this.revision += 1;

    this.emit("initialized", this.getSnapshot());

    return this.getSnapshot();
  }

  static merge(target, source) {
    if (
      !source ||
      typeof source !== "object" ||
      Array.isArray(source)
    ) {
      return target;
    }

    for (const [key, value] of Object.entries(source)) {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value)
      ) {
        const existing =
          target[key] &&
          typeof target[key] === "object" &&
          !Array.isArray(target[key])
            ? target[key]
            : {};

        target[key] = this.merge(
          { ...existing },
          value
        );
      } else {
        target[key] = value;
      }
    }

    return target;
  }

  static clone(value) {
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch {
        // Fall back for values structuredClone cannot copy.
      }
    }

    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return value;
    }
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
    if (!path) {
      return this.getSnapshot().data;
    }

    const parts = Array.isArray(path)
      ? path
      : String(path).split(".").filter(Boolean);

    let current = this.data;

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

  static hasState(path) {
    const marker = Symbol("missing");
    return this.getState(path, marker) !== marker;
  }

  static setState(path, value, options = {}) {
    const parts = Array.isArray(path)
      ? path.map(String)
      : String(path).split(".").filter(Boolean);

    if (parts.length === 0) {
      throw new TypeError("State path cannot be empty");
    }

    let current = this.data;

    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index];

      if (
        !current[part] ||
        typeof current[part] !== "object" ||
        Array.isArray(current[part])
      ) {
        current[part] = {};
      }

      current = current[part];
    }

    const key = parts[parts.length - 1];
    const previous = current[key];

    if (Object.is(previous, value)) {
      return value;
    }

    current[key] = value;

    this.commit({
      type: "set",
      path: parts.join("."),
      previous: this.clone(previous),
      value: this.clone(value),
      silent: options.silent === true
    });

    return value;
  }

  static updateState(path, updater, options = {}) {
    if (typeof updater !== "function") {
      throw new TypeError("Updater must be a function");
    }

    const current = this.getState(path);
    const next = updater(current);

    this.setState(path, next, options);

    return next;
  }

  static deleteState(path, options = {}) {
    const parts = Array.isArray(path)
      ? path.map(String)
      : String(path).split(".").filter(Boolean);

    if (parts.length === 0) return false;

    let current = this.data;

    for (let index = 0; index < parts.length - 1; index += 1) {
      current = current?.[parts[index]];

      if (!current || typeof current !== "object") {
        return false;
      }
    }

    const key = parts[parts.length - 1];

    if (!Object.prototype.hasOwnProperty.call(current, key)) {
      return false;
    }

    const previous = current[key];
    delete current[key];

    this.commit({
      type: "delete",
      path: parts.join("."),
      previous: this.clone(previous),
      value: undefined,
      silent: options.silent === true
    });

    return true;
  }

  static patchState(path, patch, options = {}) {
    if (
      !patch ||
      typeof patch !== "object" ||
      Array.isArray(patch)
    ) {
      throw new TypeError("Patch must be an object");
    }

    const current = this.getState(path, {});
    const next = this.merge(
      current && typeof current === "object" && !Array.isArray(current)
        ? this.clone(current)
        : {},
      patch
    );

    this.setState(path, next, options);

    return next;
  }

  static replaceState(nextState, options = {}) {
    if (
      !nextState ||
      typeof nextState !== "object" ||
      Array.isArray(nextState)
    ) {
      throw new TypeError("State must be an object");
    }

    const previous = this.getSnapshot().data;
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
    const previous = this.getSnapshot().data;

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
    for (const listener of this.listeners) {
      try {
        listener(event, this.getSnapshot());
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static subscribe(listener, options = {}) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    if (options.immediate === true) {
      listener(
        {
          type: "snapshot",
          path: "",
          revision: this.revision,
          timestamp: Date.now()
        },
        this.getSnapshot()
      );
    }

    return () => this.listeners.delete(listener);
  }

  static subscribePath(path, listener, options = {}) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    const target = Array.isArray(path)
      ? path.join(".")
      : String(path);

    return this.subscribe((event, snapshot) => {
      const changed = event.path || "";

      if (
        changed === target ||
        changed.startsWith(`${target}.`) ||
        target.startsWith(`${changed}.`) ||
        changed === ""
      ) {
        listener(this.getState(target), event, snapshot);
      }
    }, options);
  }

  static on(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    if (!this.events.has(eventName)) {
      this.events.set(eventName, new Set());
    }

    this.events.get(eventName).add(listener);

    return () => this.off(eventName, listener);
  }

  static once(eventName, listener) {
    let unsubscribe;

    unsubscribe = this.on(eventName, (...args) => {
      unsubscribe();
      listener(...args);
    });

    return unsubscribe;
  }

  static off(eventName, listener) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) return false;

    const removed = callbacks.delete(listener);

    if (callbacks.size === 0) {
      this.events.delete(eventName);
    }

    return removed;
  }

  static emit(eventName, payload) {
    const callbacks = this.events.get(eventName);

    if (!callbacks) return;

    for (const callback of callbacks) {
      try {
        callback(payload);
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static async transaction(callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Transaction callback must be a function");
    }

    const execute = async () => {
      const before = this.getSnapshot().data;

      try {
        const result = await callback({
          get: (path, fallback) => this.getState(path, fallback),
          set: (path, value) =>
            this.setState(path, value, { silent: true }),
          update: (path, updater) =>
            this.updateState(path, updater, { silent: true }),
          patch: (path, patch) =>
            this.patchState(path, patch, { silent: true }),
          delete: path =>
            this.deleteState(path, { silent: true })
        });

        this.commit({
          type: "transaction",
          path: "",
          previous: before,
          value: this.getSnapshot().data,
          silent: false
        });

        return result;
      } catch (error) {
        this.data = before;
        this.revision += 1;
        this.lastError = error;

        this.emit("rollback", {
          error,
          revision: this.revision,
          timestamp: Date.now()
        });

        throw error;
      }
    };

    const operation = this.transactions.then(execute, execute);

    this.transactions = operation.catch(() => undefined);

    return operation;
  }

  static async persist(options = {}) {
    const storage =
      options.storage ||
      (typeof window !== "undefined" ? window.ChainStorage : null);

    if (!storage || typeof storage.set !== "function") {
      return false;
    }

    const key = options.key || "state";

    try {
      const success = await storage.set(key, {
        version: this.version,
        revision: this.revision,
        data: this.data
      });

      if (!success) {
        throw new Error("Unable to persist chain state");
      }

      this.emit("persisted", {
        key,
        revision: this.revision,
        timestamp: Date.now()
      });

      return true;
    } catch (error) {
      this.lastError = error;
      this.emit("error", {
        operation: "persist",
        error
      });

      return false;
    }
  }

  static async hydrate(options = {}) {
    const storage =
      options.storage ||
      (typeof window !== "undefined" ? window.ChainStorage : null);

    if (!storage || typeof storage.get !== "function") {
      return false;
    }

    const key = options.key || "state";

    try {
      const stored = await storage.get(key, null);

      if (!stored || typeof stored !== "object") {
        return false;
      }

      const restored =
        stored.version === this.version && stored.data
          ? stored.data
          : stored.data || stored;

      this.replaceState(restored);

      this.emit("hydrated", {
        key,
        revision: this.revision,
        timestamp: Date.now()
      });

      return true;
    } catch (error) {
      this.lastError = error;
      this.emit("error", {
        operation: "hydrate",
        error
      });

      return false;
    }
  }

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
      lastError: this.lastError
        ? String(this.lastError.message || this.lastError)
        : null
    };
  }

  static destroy() {
    this.listeners.clear();
    this.events.clear();
    this.initialized = false;
  }
}

if (typeof window !== "undefined") {
  window.ChainState = ChainState;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainState;
}
