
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
  static version = "3.0.0";
  static initialized = false;
  static initializing = null;
  static destroyed = false;
  static lastError = null;
  static listeners = new Set();
  static refreshPromise = null;

  static modules = {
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
  };

  static async initialize(options = {}) {
    if (this.initialized) {
      return this.getStatus();
    }

    if (this.initializing) {
      return this.initializing;
    }

    this.destroyed = false;

    this.initializing = this.initializeInternal(options);

    try {
      return await this.initializing;
    } finally {
      this.initializing = null;
    }
  }

  static async initializeInternal(options = {}) {
    try {
      ChainConfig.initialize(options.config || {});

      if (options.storage !== false) {
        ChainStorage.initialize({
          namespace: ChainConfig.get("storage.namespace", "default"),
          prefix: ChainConfig.get("storage.prefix", "bx-chain:v3:")
        });
      }

      ChainState.initialize(options.initialState || {});

      if (options.hydrate === true) {
        await ChainState.hydrate({
          storage: ChainStorage,
          key: options.stateKey || "state"
        });
      }

      if (typeof ChainEvents.reset === "function") {
        ChainEvents.reset();
      }

      if (options.registerRoutes === true) {
        ChainRouter.configure({
          basePath: ChainConfig.get("api.baseURL", "/api/chain")
        });
      }

      this.initialized = true;
      this.lastError = null;

      this.emit("initialized", this.getStatus());

      if (options.refresh !== false) {
        await this.refresh();
      }

      return this.getStatus();
    } catch (error) {
      this.lastError = error;
      this.emit("error", {
        phase: "initialize",
        message: error.message
      });

      throw error;
    }
  }

  static async refresh() {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.refreshInternal();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  static async refreshInternal() {
    if (this.destroyed) {
      throw new Error("BXChain has been destroyed");
    }

    const loaders = [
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
    ];

    this.emit("refresh:start", {
      timestamp: Date.now()
    });

    const results = await Promise.allSettled(
      loaders.map(async ([name, module]) => {
        if (!module || typeof module.load !== "function") {
          return {
            name,
            skipped: true
          };
        }

        return {
          name,
          data: await module.load()
        };
      })
    );

    const summary = {
      timestamp: Date.now(),
      total: results.length,
      succeeded: 0,
      failed: 0,
      modules: {}
    };

    results.forEach((result, index) => {
      const name = loaders[index][0];

      if (result.status === "fulfilled") {
        summary.succeeded += 1;
        summary.modules[name] = {
          success: true,
          data: result.value.data
        };
      } else {
        summary.failed += 1;
        summary.modules[name] = {
          success: false,
          error: result.reason?.message || String(result.reason)
        };
      }
    });

    this.emit("refresh:complete", summary);

    if (summary.failed > 0) {
      this.emit("refresh:partial", summary);
    }

    if (ChainConfig.get("storage.persistState", false)) {
      await ChainState.persist({
        storage: ChainStorage,
        key: "state"
      });
    }

    return summary;
  }

  static getModule(name) {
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
      destroyed: this.destroyed,
      moduleCount: Object.keys(this.modules).length,
      modules: Object.keys(this.modules),
      lastError: this.lastError
        ? String(this.lastError.message || this.lastError)
        : null,
      state: typeof ChainState.getStatus === "function"
        ? ChainState.getStatus()
        : null,
      config: typeof ChainConfig.getStatus === "function"
        ? ChainConfig.getStatus()
        : null
    };
  }

  static on(eventName, listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add({ eventName, listener });

    return () => {
      for (const entry of this.listeners) {
        if (
          entry.eventName === eventName &&
          entry.listener === listener
        ) {
          this.listeners.delete(entry);
        }
      }
    };
  }

  static emit(eventName, payload) {
    for (const entry of this.listeners) {
      if (entry.eventName !== eventName && entry.eventName !== "*") {
        continue;
      }

      try {
        entry.listener(payload, eventName);
      } catch (error) {
        this.lastError = error;
      }
    }

    if (ChainEvents && typeof ChainEvents.emit === "function") {
      try {
        ChainEvents.emit(eventName, payload);
      } catch (error) {
        this.lastError = error;
      }
    }
  }

  static async destroy(options = {}) {
    this.destroyed = true;
    this.initialized = false;

    const preserveState = options.preserveState !== false;
    const preserveStorage = options.preserveStorage !== false;

    if (!preserveState && typeof ChainState.resetState === "function") {
      ChainState.resetState();
    }

    if (typeof ChainRouter.stop === "function") {
      ChainRouter.stop();
    }

    if (typeof ChainAPI.abortAll === "function") {
      try {
        ChainAPI.abortAll();
      } catch {
        // Cleanup should continue even if API cancellation fails.
      }
    }

    if (typeof ChainEvents.destroy === "function") {
      ChainEvents.destroy();
    }

    if (!preserveStorage && typeof ChainStorage.clear === "function") {
      await ChainStorage.clear();
    }

    this.emit("destroyed", {
      timestamp: Date.now()
    });

    this.listeners.clear();

    return true;
  }

  static async reset(options = {}) {
    await this.destroy({
      preserveState: false,
      preserveStorage: options.preserveStorage === true
    });

    this.lastError = null;
    this.refreshPromise = null;
    this.initializing = null;

    if (options.clearStorage === true) {
      await ChainStorage.clear();
    }

    this.destroyed = false;

    if (options.reinitialize === true) {
      return this.initialize(options.initializeOptions || {});
    }

    return this.getStatus();
  }
}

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

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXChain;
}
