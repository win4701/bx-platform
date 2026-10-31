
"use strict";

const ChainConfig = require("./config");
const ChainStorage = require("./storage");
const ChainState = require("./state");
const ChainEvents = require("./events");
const ChainRouter = require("./router");
const ChainAPI = require("./api");
const ChainBlockchain = require("./blockchain");
const ChainBlock = require("./block");
const ChainTransaction = require("./transaction");
const ChainMempool = require("./mempool");
const ChainValidator = require("./validator");
const ChainConsensus = require("./consensus");
const ChainGenesis = require("./genesis");
const ChainNetwork = require("./network");
const ChainSynchronization = require("./synchronization");
const ChainFork = require("./fork");
const ChainCheckpoint = require("./checkpoint");
const ChainStatistics = require("./statistics");
const ChainAnalytics = require("./analytics");
const ChainNotification = require("./notification");
const ChainValidation = require("./validation");
const ChainConstants = require("./constants");
const ChainHelpers = require("./helpers");

class BXChain {
  static version = "4.2.0";

  static initialized = false;
  static initializing = null;
  static destroyed = false;
  static shuttingDown = false;

  static lastError = null;
  static listeners = new Set();

  static refreshPromise = null;
  static refreshSequence = 0;
  static lifecycleSequence = 0;

  static lastRefresh = null;
  static lastInitializedAt = null;
  static lastDestroyedAt = null;

  static modules = Object.freeze({
    config: ChainConfig,
    storage: ChainStorage,
    state: ChainState,
    events: ChainEvents,
    router: ChainRouter,
    api: ChainAPI,
    blockchain: ChainBlockchain,
    block: ChainBlock,
    transaction: ChainTransaction,
    mempool: ChainMempool,
    validator: ChainValidator,
    consensus: ChainConsensus,
    genesis: ChainGenesis,
    network: ChainNetwork,
    synchronization: ChainSynchronization,
    fork: ChainFork,
    checkpoint: ChainCheckpoint,
    statistics: ChainStatistics,
    analytics: ChainAnalytics,
    notification: ChainNotification,
    validation: ChainValidation,
    constants: ChainConstants,
    helpers: ChainHelpers
  });

  static loaders = Object.freeze([
    ["blockchain", ChainBlockchain],
    ["blocks", ChainBlock],
    ["transactions", ChainTransaction],
    ["mempool", ChainMempool],
    ["validators", ChainValidator],
    ["consensus", ChainConsensus],
    ["genesis", ChainGenesis],
    ["network", ChainNetwork],
    ["synchronization", ChainSynchronization],
    ["forks", ChainFork],
    ["checkpoints", ChainCheckpoint],
    ["statistics", ChainStatistics],
    ["analytics", ChainAnalytics],
    ["notifications", ChainNotification]
  ]);

  static _isCurrentLifecycle(sequence) {
    return (
      sequence === this.lifecycleSequence &&
      !this.destroyed &&
      !this.shuttingDown
    );
  }

  static _errorMessage(error) {
    if (error && typeof error.message === "string") {
      return error.message;
    }

    return String(error || "Unknown error");
  }

  static _emitSafe(eventName, payload) {
    for (const entry of [...this.listeners]) {
      if (
        entry.eventName !== eventName &&
        entry.eventName !== "*"
      ) {
        continue;
      }

      try {
        const result = entry.listener(payload, eventName);

        if (result && typeof result.then === "function") {
          result.catch((error) => {
            this.lastError = error;
          });
        }
      } catch (error) {
        this.lastError = error;
      }
    }

    if (ChainEvents && typeof ChainEvents.emit === "function") {
      try {
        const result = ChainEvents.emit(eventName, payload);

        if (result && typeof result.then === "function") {
          result.catch((error) => {
            this.lastError = error;
          });
        }
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static on(eventName, listener) {
    if (
      typeof eventName !== "string" ||
      !eventName.trim()
    ) {
      throw new TypeError("eventName must be a non-empty string");
    }

    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    const entry = {
      eventName,
      listener
    };

    this.listeners.add(entry);

    return () => {
      this.listeners.delete(entry);
    };
  }

  static once(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    let unsubscribe = null;

    const wrapped = (payload, emittedEvent) => {
      if (unsubscribe) {
        unsubscribe();
      }

      return listener(payload, emittedEvent);
    };

    unsubscribe = this.on(eventName, wrapped);

    return unsubscribe;
  }

  static emit(eventName, payload) {
    this._emitSafe(eventName, payload);
    return true;
  }

  static async initialize(options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("initialize options must be an object");
    }

    if (this.shuttingDown) {
      throw new Error("BXChain is shutting down");
    }

    if (this.initialized && !this.destroyed) {
      return this.getStatus();
    }

    if (this.initializing) {
      return this.initializing;
    }

    const sequence = ++this.lifecycleSequence;

    this.destroyed = false;
    this.lastError = null;

    const promise = this.initializeInternal(options, sequence);

    this.initializing = promise;

    try {
      return await promise;
    } finally {
      if (this.initializing === promise) {
        this.initializing = null;
      }
    }
  }

  static async initializeInternal(options = {}, sequence) {
    let configStarted = false;
    let storageStarted = false;
    let stateStarted = false;
    let routesStarted = false;

    try {
      if (this.destroyed || sequence !== this.lifecycleSequence) {
        throw new Error("Initialization was cancelled");
      }

      // Restore the event bus after a previous destroy, if supported.
      if (
        typeof ChainEvents.reset === "function" &&
        this.lastDestroyedAt !== null
      ) {
        ChainEvents.reset();
      }

      ChainConfig.initialize(options.config || {});
      configStarted = true;

      if (options.storage !== false) {
        ChainStorage.initialize({
          namespace: ChainConfig.get("storage.namespace", "default"),
          prefix: ChainConfig.get("storage.prefix", "bx-chain:v3:")
        });

        storageStarted = true;
      }

      ChainState.initialize(options.initialState || {});
      stateStarted = true;

      if (options.hydrate === true) {
        if (typeof ChainState.hydrate !== "function") {
          throw new Error("ChainState.hydrate is not available");
        }

        if (!storageStarted) {
          throw new Error("Storage must be enabled to hydrate state");
        }

        await ChainState.hydrate({
          storage: ChainStorage,
          key: options.stateKey || "state"
        });
      }

      if (!this._isCurrentLifecycle(sequence)) {
        throw new Error("Initialization was cancelled");
      }

      if (options.registerRoutes === true) {
        if (typeof ChainRouter.configure !== "function") {
          throw new Error("ChainRouter.configure is not available");
        }

        ChainRouter.configure({
          basePath: ChainConfig.get("api.baseURL", "/api/chain")
        });

        routesStarted = true;
      }

      if (!this._isCurrentLifecycle(sequence)) {
        throw new Error("Initialization was cancelled");
      }

      this.initialized = true;
      this.lastInitializedAt = Date.now();

      this._emitSafe("initialized", this.getStatus());

      let refresh = null;

      if (options.refresh !== false) {
        refresh = await this.refresh({
          reason: "initialize"
        });
      }

      if (!this._isCurrentLifecycle(sequence)) {
        throw new Error("Initialization was cancelled");
      }

      return {
        ...this.getStatus(),
        refresh
      };
    } catch (error) {
      this.lastError = error;
      this.initialized = false;

      // Best-effort rollback. Cleanup failures must not hide the original error.
      if (routesStarted && typeof ChainRouter.stop === "function") {
        try {
          ChainRouter.stop();
        } catch {
          // Continue rollback.
        }
      }

      if (stateStarted && typeof ChainState.resetState === "function") {
        try {
          ChainState.resetState();
        } catch {
          // Continue rollback.
        }
      }

      if (storageStarted && options.clearStorageOnInitFailure === true) {
        try {
          await ChainStorage.clear();
        } catch {
          // Continue rollback.
        }
      }

      this._emitSafe("error", {
        phase: "initialize",
        message: this._errorMessage(error),
        configStarted,
        storageStarted,
        stateStarted,
        routesStarted
      });

      throw error;
    }
  }

  static async refresh(options = {}) {
    if (this.destroyed || this.shuttingDown) {
      throw new Error("BXChain is not active");
    }

    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("refresh options must be an object");
    }

    const force = options.force === true;

    if (this.refreshPromise && !force) {
      return this.refreshPromise;
    }

    const sequence = ++this.refreshSequence;
    const lifecycle = this.lifecycleSequence;

    const promise = this.refreshInternal({
      ...options,
      force: undefined
    }, sequence, lifecycle);

    if (!force) {
      this.refreshPromise = promise;
    }

    try {
      return await promise;
    } finally {
      if (this.refreshPromise === promise) {
        this.refreshPromise = null;
      }
    }
  }

  static async refreshInternal(options = {}, sequence, lifecycle) {
    if (this.destroyed || this.shuttingDown) {
      throw new Error("BXChain has been destroyed");
    }

    const startedAt = Date.now();

    const summary = {
      sequence,
      reason: options.reason || "manual",
      timestamp: startedAt,
      completedAt: null,
      durationMs: null,
      total: this.loaders.length,
      succeeded: 0,
      failed: 0,
      skipped: 0,
      modules: {},
      persistence: {
        attempted: false,
        success: null,
        error: null
      }
    };

    this._emitSafe("refresh:start", {
      sequence,
      reason: summary.reason,
      timestamp: startedAt
    });

    const results = await Promise.allSettled(
      this.loaders.map(async ([name, module]) => {
        if (!module || typeof module.load !== "function") {
          return {
            name,
            skipped: true
          };
        }

        const data = await module.load();

        return {
          name,
          data
        };
      })
    );

    if (
      this.destroyed ||
      this.shuttingDown ||
      lifecycle !== this.lifecycleSequence
    ) {
      throw new Error("Refresh result is stale because BXChain lifecycle changed");
    }

    results.forEach((result, index) => {
      const name = this.loaders[index][0];

      if (result.status === "rejected") {
        summary.failed += 1;

        summary.modules[name] = {
          success: false,
          error: this._errorMessage(result.reason)
        };

        return;
      }

      if (result.value.skipped) {
        summary.skipped += 1;

        summary.modules[name] = {
          success: true,
          skipped: true
        };

        return;
      }

      summary.succeeded += 1;

      summary.modules[name] = {
        success: true,
        data: result.value.data
      };
    });

    if (
      ChainConfig.get("storage.persistState", false) &&
      typeof ChainState.persist === "function"
    ) {
      summary.persistence.attempted = true;

      try {
        await ChainState.persist({
          storage: ChainStorage,
          key: "state"
        });

        summary.persistence.success = true;
      } catch (error) {
        summary.persistence.success = false;
        summary.persistence.error = this._errorMessage(error);
      }
    }

    if (
      this.destroyed ||
      this.shuttingDown ||
      lifecycle !== this.lifecycleSequence
    ) {
      throw new Error("Refresh was cancelled");
    }

    summary.completedAt = Date.now();
    summary.durationMs = summary.completedAt - startedAt;

    this.lastRefresh = summary;

    this._emitSafe("refresh:complete", summary);

    if (summary.failed > 0 || summary.persistence.success === false) {
      this._emitSafe("refresh:partial", summary);
    }

    if (sequence === this.refreshSequence) {
      this._emitSafe("refresh:latest", summary);
    }

    return summary;
  }

  static getModule(name) {
    if (typeof name !== "string") {
      return null;
    }

    return this.modules[name] || null;
  }

  static getModules() {
    return { ...this.modules };
  }

  static getStatus() {
    return {
      name: "BXChain",
      version: this.version,

      initialized: this.initialized,
      initializing: Boolean(this.initializing),
      destroyed: this.destroyed,
      shuttingDown: this.shuttingDown,

      moduleCount: Object.keys(this.modules).length,
      modules: Object.keys(this.modules),

      lastError: this.lastError
        ? this._errorMessage(this.lastError)
        : null,

      lastInitializedAt: this.lastInitializedAt,
      lastDestroyedAt: this.lastDestroyedAt,

      lastRefresh: this.lastRefresh
        ? {
            timestamp: this.lastRefresh.timestamp,
            completedAt: this.lastRefresh.completedAt,
            durationMs: this.lastRefresh.durationMs,
            succeeded: this.lastRefresh.succeeded,
            failed: this.lastRefresh.failed,
            skipped: this.lastRefresh.skipped
          }
        : null,

      state: typeof ChainState.getStatus === "function"
        ? ChainState.getStatus()
        : null,

      config: typeof ChainConfig.getStatus === "function"
        ? ChainConfig.getStatus()
        : null
    };
  }

  static async destroy(options = {}) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("destroy options must be an object");
    }

    if (this.shuttingDown) {
      return false;
    }

    if (this.destroyed && !this.initialized) {
      return true;
    }

    this.shuttingDown = true;
    this.destroyed = true;
    this.initialized = false;

    // Invalidate work started under the previous lifecycle.
    ++this.lifecycleSequence;
    ++this.refreshSequence;

    const preserveState = options.preserveState !== false;
    const preserveStorage = options.preserveStorage !== false;

    const cleanupErrors = [];

    const cleanup = async (name, callback) => {
      try {
        await callback();
      } catch (error) {
        cleanupErrors.push({
          name,
          message: this._errorMessage(error)
        });
      }
    };

    // Stop new routes and cancel in-flight API requests first.
    if (typeof ChainRouter.stop === "function") {
      await cleanup("router", () => ChainRouter.stop());
    }

    if (typeof ChainAPI.abortAll === "function") {
      await cleanup("api", () => ChainAPI.abortAll());
    }

    // Wait for initialization to settle before final cleanup.
    const pendingInitialization = this.initializing;

    if (pendingInitialization) {
      try {
        await pendingInitialization;
      } catch {
        // Initialization failure is already reported.
      }
    }

    // Notify listeners before destroying the event bus.
    this._emitSafe("destroyed", {
      timestamp: Date.now()
    });

    if (typeof ChainEvents.destroy === "function") {
      await cleanup("events", () => ChainEvents.destroy());
    }

    if (!preserveState && typeof ChainState.resetState === "function") {
      await cleanup("state", () => ChainState.resetState());
    }

    if (!preserveStorage && typeof ChainStorage.clear === "function") {
      await cleanup("storage", () => ChainStorage.clear());
    }

    this.lastDestroyedAt = Date.now();
    this.lastError = cleanupErrors.length
      ? new Error("One or more cleanup operations failed")
      : this.lastError;

    this.shuttingDown = false;

    // Preserve the local event listeners only when explicitly requested.
    if (options.preserveListeners !== true) {
      this.listeners.clear();
    }

    return {
      success: cleanupErrors.length === 0,
      destroyed: true,
      cleanupErrors
    };
  }

  static async reset(options = {}) {
    const preserveStorage = options.preserveStorage === true;

    await this.destroy({
      preserveState: false,
      preserveStorage,
      preserveListeners: options.preserveListeners === true
    });

    this.lastError = null;
    this.lastRefresh = null;
    this.refreshPromise = null;
    this.initializing = null;

    if (options.clearStorage === true) {
      if (typeof ChainStorage.clear === "function") {
        await ChainStorage.clear();
      }
    }

    this.destroyed = false;
    this.shuttingDown = false;

    if (options.reinitialize === true) {
      return this.initialize(options.initializeOptions || {});
    }

    return this.getStatus();
  }
}

// Browser global.
if (typeof window !== "undefined") {
  window.BXChain = BXChain;

  Object.assign(window, {
    ChainConfig,
    ChainStorage,
    ChainState,
    ChainEvents,
    ChainRouter,
    ChainAPI,
    ChainBlockchain,
    ChainBlock,
    ChainTransaction,
    ChainMempool,
    ChainValidator,
    ChainConsensus,
    ChainGenesis,
    ChainNetwork,
    ChainSynchronization,
    ChainFork,
    ChainCheckpoint,
    ChainStatistics,
    ChainAnalytics,
    ChainNotification,
    ChainValidation,
    ChainConstants,
    ChainHelpers
  });
}

// CommonJS.
if (typeof module !== "undefined" && module.exports) {
  module.exports = BXChain;
}
