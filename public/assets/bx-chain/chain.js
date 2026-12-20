
"use strict";

/**
 * BX-CHAIN Application Manager
 * Version: 4.2.0
 *
 * Coordinates application initialization, module refresh,
 * browser events, UI bindings and lifecycle cleanup.
 *
 * This module does not implement blockchain consensus
 * or cryptographic verification.
 */

class BXChainApp {
  static version = "4.2.0";

  static initialized = false;
  static initializing = null;
  static refreshing = null;
  static destroyed = false;

  static refreshTimer = null;
  static domListeners = [];
  static subscriptions = [];
  static listeners = new Set();

  static lastError = null;
  static _lifecycleGeneration = 0;
  static _refreshGeneration = 0;
  static _destroyPromise = null;

  static config = {
    autoRefresh: true,
    refreshInterval: 15000,
    refreshOnVisibility: true,
    refreshOnOnline: true,
    hydrateState: false,
    persistState: false,
    debug: false,

    rootSelector: "[data-bx-chain]",
    errorSelector: "[data-chain-error]",
    loadingSelector: "[data-chain-loading]",

    stateKey: "state",
    chainConfig: {},
    storageOptions: {}
  };

  static modules = {
    blockchain: "ChainBlockchain",
    blocks: "ChainBlock",
    transactions: "ChainTransaction",
    mempool: "ChainMempool",
    validators: "ChainValidator",
    consensus: "ChainConsensus",
    genesis: "ChainGenesis",
    network: "ChainNetwork",
    synchronization: "ChainSynchronization",
    forks: "ChainFork",
    checkpoints: "ChainCheckpoint",
    statistics: "ChainStatistics",
    analytics: "ChainAnalytics",
    notifications: "ChainNotification"
  };

  // --------------------------------------------------
  // CONFIGURATION
  // --------------------------------------------------

  static configure(options = {}) {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Application options must be an object"
      );
    }

    if (this.initialized || this.initializing) {
      throw new Error(
        "Cannot configure while application is active"
      );
    }

    const next = {
      ...this.config,
      ...options
    };

    if (
      typeof next.autoRefresh !== "boolean" ||
      typeof next.refreshOnVisibility !== "boolean" ||
      typeof next.refreshOnOnline !== "boolean" ||
      typeof next.hydrateState !== "boolean" ||
      typeof next.persistState !== "boolean" ||
      typeof next.debug !== "boolean"
    ) {
      throw new TypeError(
        "Invalid boolean application option"
      );
    }

    if (
      !Number.isFinite(next.refreshInterval) ||
      next.refreshInterval < 1000
    ) {
      throw new RangeError(
        "refreshInterval must be at least 1000ms"
      );
    }

    for (const key of [
      "rootSelector",
      "errorSelector",
      "loadingSelector"
    ]) {
      if (
        typeof next[key] !== "string" ||
        !next[key].trim()
      ) {
        throw new TypeError(
          `${key} must be a non-empty selector`
        );
      }
    }

    for (const key of [
      "chainConfig",
      "storageOptions"
    ]) {
      if (
        !next[key] ||
        typeof next[key] !== "object" ||
        Array.isArray(next[key])
      ) {
        throw new TypeError(
          `${key} must be an object`
        );
      }
    }

    this.config = next;

    return this.getStatus();
  }

  // --------------------------------------------------
  // GLOBAL MODULE ACCESS
  // --------------------------------------------------

  static getGlobal(name) {
    if (typeof name !== "string" || !name) {
      return null;
    }

    if (
      typeof window !== "undefined" &&
      window[name] != null
    ) {
      return window[name];
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis[name] != null
    ) {
      return globalThis[name];
    }

    return null;
  }

  static getModule(name) {
    const globalName = this.modules[name];

    return globalName
      ? this.getGlobal(globalName)
      : null;
  }

  static getModules() {
    return Object.fromEntries(
      Object.entries(this.modules).map(
        ([name, globalName]) => [
          name,
          this.getGlobal(globalName)
        ]
      )
    );
  }

  // --------------------------------------------------
  // LOGGING
  // --------------------------------------------------

  static log(level, message, details = null) {
    if (
      level === "debug" &&
      !this.config.debug
    ) {
      return;
    }

    const logger =
      typeof console !== "undefined" &&
      typeof console[level] === "function"
        ? console[level]
        : console?.log;

    if (typeof logger !== "function") {
      return;
    }

    const prefix = "[BXChain]";

    if (details === null) {
      logger.call(console, prefix, message);
    } else {
      logger.call(console, prefix, message, details);
    }
  }

  // --------------------------------------------------
  // LOCAL EVENTS
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError(
        "Listener must be a function"
      );
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  static _notify(eventName, payload) {
    const event = {
      name: eventName,
      payload,
      timestamp: Date.now()
    };

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        this.log(
          "error",
          "Local event listener failed.",
          error
        );
      }
    }
  }

  // --------------------------------------------------
  // EXTERNAL EVENT BUS
  // --------------------------------------------------

  static on(eventName, listener) {
    if (
      typeof eventName !== "string" ||
      !eventName ||
      typeof listener !== "function"
    ) {
      throw new TypeError(
        "Invalid event subscription"
      );
    }

    const events = this.getGlobal("ChainEvents");

    if (!events || typeof events.on !== "function") {
      return () => {};
    }

    const result = events.on(
      eventName,
      listener
    );

    const unsubscribe =
      typeof result === "function"
        ? result
        : () => {
            if (typeof events.off === "function") {
              events.off(eventName, listener);
            } else if (
              typeof events.removeListener === "function"
            ) {
              events.removeListener(
                eventName,
                listener
              );
            }
          };

    this.subscriptions.push(unsubscribe);

    return () => {
      const index =
        this.subscriptions.indexOf(unsubscribe);

      if (index !== -1) {
        this.subscriptions.splice(index, 1);
      }

      unsubscribe();
    };
  }

  static emit(eventName, payload) {
    if (
      typeof eventName !== "string" ||
      !eventName
    ) {
      throw new TypeError(
        "Event name is required"
      );
    }

    this._notify(eventName, payload);

    const events = this.getGlobal("ChainEvents");

    if (events && typeof events.emit === "function") {
      try {
        events.emit(eventName, payload);
      } catch (error) {
        this.log(
          "error",
          "External event dispatch failed.",
          error
        );
      }
    }
  }

  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  static async initialize(options = {}) {
    if (this.initialized) {
      return this.getStatus();
    }

    if (this.initializing) {
      return this.initializing;
    }

    if (this.destroyed) {
      this.destroyed = false;
    }

    this.configure(options);

    const generation =
      ++this._lifecycleGeneration;

    const promise = this.initializeInternal(
      generation
    );

    this.initializing = promise;

    try {
      return await promise;
    } finally {
      if (this.initializing === promise) {
        this.initializing = null;
      }
    }
  }

  static async initializeInternal(generation) {
    this.lastError = null;

    try {
      const config = this.getGlobal("ChainConfig");

      if (
        config &&
        typeof config.initialize === "function"
      ) {
        await config.initialize({
          ...(
            typeof config.getAll === "function"
              ? config.getAll()
              : {}
          ),
          ...this.config.chainConfig
        });
      }

      this._assertLifecycle(generation);

      const storage = this.getGlobal("ChainStorage");

      if (
        storage &&
        typeof storage.initialize === "function"
      ) {
        await storage.initialize(
          this.config.storageOptions
        );
      }

      this._assertLifecycle(generation);

      const state = this.getGlobal("ChainState");

      if (
        state &&
        typeof state.initialize === "function"
      ) {
        await state.initialize();
      }

      this._assertLifecycle(generation);

      if (
        this.config.hydrateState &&
        state &&
        typeof state.hydrate === "function"
      ) {
        await state.hydrate({
          storage,
          key: this.config.stateKey
        });
      }

      this._assertLifecycle(generation);

      this.bindEvents();
      this.bindDOM();

      this.initialized = true;

      this.renderStatus("ready");

      this.emit(
        "initialized",
        this.getStatus()
      );

      this.log(
        "info",
        "Application initialized."
      );

      if (this.config.autoRefresh) {
        try {
          await this.refresh();

          this._assertLifecycle(generation);
        } catch (error) {
          this.log(
            "error",
            "Initial refresh failed.",
            error
          );
        }

        this._assertLifecycle(generation);

        this.startAutoRefresh();
      }

      return this.getStatus();

    } catch (error) {
      this.lastError = error;

      this.initialized = false;

      this.stopAutoRefresh();
      this.unbindDOM();

      this.renderError(error);
      this.renderStatus("error");

      this.emit("error", {
        phase: "initialize",
        error
      });

      this.log(
        "error",
        "Initialization failed.",
        error
      );

      throw error;
    }
  }

  static _assertLifecycle(generation) {
    if (
      this.destroyed ||
      generation !== this._lifecycleGeneration
    ) {
      throw new Error(
        "Application lifecycle changed during operation"
      );
    }
  }

  // --------------------------------------------------
  // REFRESH
  // --------------------------------------------------

  static async refresh(options = {}) {
    if (this.destroyed) {
      throw new Error(
        "BXChain application has been destroyed"
      );
    }

    if (!this.initialized) {
      throw new Error(
        "BXChain application is not initialized"
      );
    }

    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Refresh options must be an object"
      );
    }

    if (this.refreshing && !options.force) {
      return this.refreshing;
    }

    const generation =
      ++this._refreshGeneration;

    const promise = this.refreshInternal(
      options,
      generation
    );

    this.refreshing = promise;

    try {
      return await promise;
    } finally {
      if (this.refreshing === promise) {
        this.refreshing = null;
      }
    }
  }

  static async refreshInternal(options, generation) {
    const startedAt = Date.now();

    this.renderStatus("loading");

    this.emit("refresh:start", {
      timestamp: startedAt
    });

    const entries = Object.entries(this.modules);

    const results = await Promise.allSettled(
      entries.map(async ([name, globalName]) => {
        if (this.destroyed) {
          throw new Error(
            "Application destroyed"
          );
        }

        const module = this.getGlobal(globalName);

        if (
          !module ||
          typeof module.load !== "function"
        ) {
          return {
            name,
            skipped: true,
            reason: "Module unavailable"
          };
        }

        const data = await module.load(
          options.moduleOptions?.[name] || {}
        );

        return {
          name,
          data
        };
      })
    );

    if (
      this.destroyed ||
      generation !== this._refreshGeneration
    ) {
      return {
        cancelled: true,
        startedAt,
        completedAt: Date.now()
      };
    }

    const modules = {};

    let succeeded = 0;
    let failed = 0;
    let skipped = 0;

    results.forEach((result, index) => {
      const [name] = entries[index];

      if (result.status === "rejected") {
        failed++;

        modules[name] = {
          success: false,
          error:
            result.reason?.message ||
            String(result.reason)
        };

        return;
      }

      if (result.value.skipped) {
        skipped++;

        modules[name] = {
          success: false,
          skipped: true,
          reason: result.value.reason
        };

        return;
      }

      succeeded++;

      modules[name] = {
        success: true,
        data: result.value.data
      };
    });

    const summary = {
      startedAt,
      completedAt: Date.now(),
      duration: Date.now() - startedAt,
      total: entries.length,
      succeeded,
      failed,
      skipped,
      modules
    };

    this.lastError = failed > 0
      ? new Error(
          `${failed} module(s) failed to refresh`
        )
      : null;

    try {
      if (this.config.persistState) {
        const state = this.getGlobal("ChainState");

        if (state && typeof state.persist === "function") {
          await state.persist({
            key: this.config.stateKey
          });
        }
      }
    } catch (error) {
      summary.persistenceError =
        error?.message || String(error);

      this.lastError = error;
    }

    if (
      this.destroyed ||
      generation !== this._refreshGeneration
    ) {
      return {
        ...summary,
        cancelled: true
      };
    }

    const hasError =
      failed > 0 ||
      Boolean(summary.persistenceError);

    this.renderStatus(
      hasError ? "partial" : "ready"
    );

    if (this.lastError) {
      this.renderError(this.lastError);
    } else {
      this.clearError();
    }

    this.emit("refresh:complete", summary);

    this.log(
      "debug",
      "Refresh completed.",
      summary
    );

    if (options.throwOnError && hasError) {
      throw this.lastError ||
        new Error("Refresh failed");
    }

    return summary;
  }

  // --------------------------------------------------
  // AUTO REFRESH
  // --------------------------------------------------

  static startAutoRefresh() {
    this.stopAutoRefresh();

    if (
      !this.config.autoRefresh ||
      this.destroyed ||
      !this.initialized
    ) {
      return false;
    }

    this.refreshTimer = setInterval(() => {
      if (this.destroyed || !this.initialized) {
        return;
      }

      if (
        this.config.refreshOnVisibility &&
        typeof document !== "undefined" &&
        document.hidden
      ) {
        return;
      }

      this.refresh().catch(error => {
        this.log(
          "error",
          "Background refresh failed.",
          error
        );
      });
    }, this.config.refreshInterval);

    return true;
  }

  static stopAutoRefresh() {
    if (this.refreshTimer !== null) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  // --------------------------------------------------
  // DOM EVENTS
  // --------------------------------------------------

  static _addDOMListener(target, eventName, handler) {
    target.addEventListener(eventName, handler);

    this.domListeners.push([
      target,
      eventName,
      handler
    ]);
  }

  static bindEvents() {
    if (typeof document === "undefined") {
      return;
    }

    const onVisibilityChange = () => {
      if (
        this.config.refreshOnVisibility &&
        !document.hidden &&
        this.initialized &&
        !this.destroyed
      ) {
        this.refresh().catch(error => {
          this.log(
            "error",
            "Visibility refresh failed.",
            error
          );
        });
      }
    };

    const onOnline = () => {
      if (
        this.config.refreshOnOnline &&
        this.initialized &&
        !this.destroyed
      ) {
        this.refresh().catch(error => {
          this.log(
            "error",
            "Reconnect refresh failed.",
            error
          );
        });
      }
    };

    this._addDOMListener(
      document,
      "visibilitychange",
      onVisibilityChange
    );

    if (typeof window !== "undefined") {
      this._addDOMListener(
        window,
        "online",
        onOnline
      );
    }
  }

  static bindDOM() {
    if (typeof document === "undefined") {
      return;
    }

    document
      .querySelectorAll("[data-chain-refresh]")
      .forEach(button => {
        const handler = event => {
          event.preventDefault();

          this.refresh().catch(error => {
            this.log(
              "error",
              "Manual refresh failed.",
              error
            );
          });
        };

        this._addDOMListener(
          button,
          "click",
          handler
        );
      });

    document
      .querySelectorAll("[data-chain-tab]")
      .forEach(button => {
        const handler = () => {
          this.setActiveTab(
            button.dataset.chainTab
          );
        };

        this._addDOMListener(
          button,
          "click",
          handler
        );
      });
  }

  static unbindDOM() {
    for (
      const [target, eventName, handler]
      of this.domListeners
    ) {
      target.removeEventListener(
        eventName,
        handler
      );
    }

    this.domListeners = [];
  }

  // --------------------------------------------------
  // TABS
  // --------------------------------------------------

  static setActiveTab(tabName) {
    if (
      typeof tabName !== "string" ||
      !tabName.trim() ||
      typeof document === "undefined"
    ) {
      return false;
    }

    document
      .querySelectorAll("[data-chain-tab]")
      .forEach(button => {
        const active =
          button.dataset.chainTab === tabName;

        button.setAttribute(
          "aria-selected",
          String(active)
        );

        button.classList.toggle(
          "active",
          active
        );
      });

    document
      .querySelectorAll("[data-chain-panel]")
      .forEach(panel => {
        const active =
          panel.dataset.chainPanel === tabName;

        panel.hidden = !active;

        panel.classList.toggle(
          "active",
          active
        );
      });

    const state = this.getGlobal("ChainState");

    if (state && typeof state.setState === "function") {
      state.setState(
        "ui.activeTab",
        tabName
      );
    }

    this.emit("tab:change", {
      tab: tabName
    });

    return true;
  }

  // --------------------------------------------------
  // UI RENDERING
  // --------------------------------------------------

  static renderStatus(status) {
    if (typeof document === "undefined") {
      return;
    }

    document
      .querySelectorAll("[data-chain-status]")
      .forEach(element => {
        element.dataset.chainStatus = status;
        element.setAttribute(
          "aria-live",
          "polite"
        );
        element.textContent = status;
      });

    document
      .querySelectorAll(this.config.loadingSelector)
      .forEach(element => {
        element.hidden = status !== "loading";
      });

    document
      .querySelectorAll(this.config.rootSelector)
      .forEach(element => {
        element.dataset.chainAppStatus = status;
      });
  }

  static renderError(error) {
    if (typeof document === "undefined") {
      return;
    }

    const message =
      error?.message ||
      String(error || "Unknown error");

    document
      .querySelectorAll(this.config.errorSelector)
      .forEach(element => {
        element.textContent = message;
        element.hidden = false;
        element.setAttribute("role", "alert");
      });
  }

  static clearError() {
    if (typeof document === "undefined") {
      return;
    }

    document
      .querySelectorAll(this.config.errorSelector)
      .forEach(element => {
        element.textContent = "";
        element.hidden = true;
      });
  }

  // --------------------------------------------------
  // STATUS
  // --------------------------------------------------

  static getStatus() {
    const modules = {};

    for (
      const [name, globalName]
      of Object.entries(this.modules)
    ) {
      const module = this.getGlobal(globalName);

      modules[name] = {
        available: Boolean(module),

        loading: Boolean(
          module?.state?.loading ??
          module?.loading
        ),

        error:
          module?.state?.error?.message ??
          module?.error?.message ??
          null
      };
    }

    return {
      name: "BXChain",
      version: this.version,
      initialized: this.initialized,
      initializing: Boolean(this.initializing),
      destroyed: this.destroyed,
      refreshing: Boolean(this.refreshing),
      autoRefresh: this.refreshTimer !== null,
      modules,
      lastError:
        this.lastError?.message || null
    };
  }

  // --------------------------------------------------
  // DESTROY
  // --------------------------------------------------

  static async destroy(options = {}) {
    if (this._destroyPromise) {
      return this._destroyPromise;
    }

    const operation = (async () => {
      this.destroyed = true;

      // Invalidate in-flight lifecycle operations.
      this._lifecycleGeneration++;
      this._refreshGeneration++;

      this.stopAutoRefresh();
      this.unbindDOM();

      for (const unsubscribe of this.subscriptions) {
        try {
          unsubscribe();
        } catch (error) {
          this.log(
            "error",
            "Subscription cleanup failed.",
            error
          );
        }
      }

      this.subscriptions = [];

      if (options.destroyCore === true) {
        const core = this.getGlobal("BXChain");

        if (
          core &&
          typeof core.destroy === "function"
        ) {
          await core.destroy(options);
        }
      }

      this.initialized = false;
      this.initializing = null;
      this.refreshing = null;

      this.emit("destroyed", {
        timestamp: Date.now()
      });

      return true;
    })();

    this._destroyPromise = operation;

    try {
      return await operation;
    } finally {
      if (this._destroyPromise === operation) {
        this._destroyPromise = null;
      }
    }
  }

  // --------------------------------------------------
  // RESTART
  // --------------------------------------------------

  static async restart(options = {}) {
    await this.destroy();

    this.destroyed = false;
    this.initialized = false;

    return this.initialize({
      ...this.config,
      ...options
    });
  }
}

// --------------------------------------------------
// BROWSER EXPORT / AUTOSTART
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.BXChainApp = BXChainApp;

  const autoStart = () => {
    if (typeof document === "undefined") {
      return;
    }

    const root = document.querySelector(
      BXChainApp.config.rootSelector
    );

    const disabled =
      document.documentElement.dataset
        .bxChainAutostart === "false";

    if (root && !disabled) {
      BXChainApp.initialize().catch(error => {
        BXChainApp.log(
          "error",
          "Autostart failed.",
          error
        );
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      autoStart,
      { once: true }
    );
  } else {
    autoStart();
  }
}

// --------------------------------------------------
// COMMONJS EXPORT
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = BXChainApp;
}
