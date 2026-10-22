
"use strict";

class BXChainApp {
  static version = "3.0.0";
  static initialized = false;
  static initializing = null;
  static refreshing = null;
  static destroyed = false;
  static refreshTimer = null;
  static domListeners = [];
  static subscriptions = [];
  static lastError = null;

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
    loadingSelector: "[data-chain-loading]"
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

  static getGlobal(name) {
    if (typeof window !== "undefined" && window[name]) {
      return window[name];
    }

    if (typeof globalThis !== "undefined" && globalThis[name]) {
      return globalThis[name];
    }

    return null;
  }

  static log(level, message, details = null) {
    if (
      level === "debug" &&
      !this.config.debug
    ) {
      return;
    }

    const logger = console[level] || console.log;

    if (details === null) {
      logger.call(console, `[BXChain] ${message}`);
    } else {
      logger.call(console, `[BXChain] ${message}`, details);
    }
  }

  static async initialize(options = {}) {
    if (this.initialized) {
      return this.getStatus();
    }

    if (this.initializing) {
      return this.initializing;
    }

    this.config = {
      ...this.config,
      ...options
    };

    this.initializing = this.initializeInternal();

    try {
      return await this.initializing;
    } finally {
      this.initializing = null;
    }
  }

  static async initializeInternal() {
    this.destroyed = false;
    this.lastError = null;

    try {
      const config = this.getGlobal("ChainConfig");

      if (config && typeof config.initialize === "function") {
        config.initialize({
          ...(config.getAll ? config.getAll() : {}),
          ...(this.config.chainConfig || {})
        });
      }

      const storage = this.getGlobal("ChainStorage");

      if (storage && typeof storage.initialize === "function") {
        storage.initialize(
          this.config.storageOptions || {}
        );
      }

      const state = this.getGlobal("ChainState");

      if (state && typeof state.initialize === "function") {
        state.initialize();
      }

      if (this.config.hydrateState && state?.hydrate) {
        await state.hydrate({
          storage,
          key: this.config.stateKey || "state"
        });
      }

      this.bindEvents();
      this.bindDOM();

      this.initialized = true;

      this.renderStatus("ready");

      this.log("info", "Application initialized.");

      if (this.config.autoRefresh) {
        await this.refresh();
        this.startAutoRefresh();
      }

      this.emit("initialized", this.getStatus());

      return this.getStatus();
    } catch (error) {
      this.lastError = error;
      this.renderError(error);
      this.log("error", "Initialization failed.", error);

      this.emit("error", {
        phase: "initialize",
        error
      });

      throw error;
    }
  }

  static async refresh(options = {}) {
    if (this.destroyed) {
      throw new Error("BXChain application has been destroyed");
    }

    if (this.refreshing) {
      return this.refreshing;
    }

    this.refreshing = this.refreshInternal(options);

    try {
      return await this.refreshing;
    } finally {
      this.refreshing = null;
    }
  }

  static async refreshInternal(options = {}) {
    const startedAt = Date.now();

    this.renderStatus("loading");
    this.emit("refresh:start", { timestamp: startedAt });

    const entries = Object.entries(this.modules);

    const results = await Promise.allSettled(
      entries.map(async ([name, globalName]) => {
        const module = this.getGlobal(globalName);

        if (!module || typeof module.load !== "function") {
          return {
            name,
            skipped: true,
            reason: "Module unavailable"
          };
        }

        return {
          name,
          data: await module.load()
        };
      })
    );

    const modules = {};
    let succeeded = 0;
    let failed = 0;
    let skipped = 0;

    results.forEach((result, index) => {
      const [name] = entries[index];

      if (result.status === "rejected") {
        failed += 1;

        modules[name] = {
          success: false,
          error: result.reason?.message || String(result.reason)
        };

        return;
      }

      if (result.value.skipped) {
        skipped += 1;

        modules[name] = {
          success: false,
          skipped: true,
          reason: result.value.reason
        };

        return;
      }

      succeeded += 1;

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
      ? new Error(`${failed} module(s) failed to refresh`)
      : null;

    if (this.config.persistState) {
      const state = this.getGlobal("ChainState");

      if (state?.persist) {
        await state.persist({
          key: this.config.stateKey || "state"
        });
      }
    }

    this.renderStatus(failed > 0 ? "partial" : "ready");

    if (failed > 0) {
      this.renderError(this.lastError);
    } else {
      this.clearError();
    }

    this.emit("refresh:complete", summary);

    this.log("debug", "Refresh completed.", summary);

    if (options.throwOnError && failed > 0) {
      throw this.lastError;
    }

    return summary;
  }

  static startAutoRefresh() {
    this.stopAutoRefresh();

    if (
      !this.config.autoRefresh ||
      !Number.isFinite(this.config.refreshInterval) ||
      this.config.refreshInterval < 1000
    ) {
      return false;
    }

    this.refreshTimer = setInterval(() => {
      if (this.destroyed) return;

      if (
        this.config.refreshOnVisibility &&
        typeof document !== "undefined" &&
        document.hidden
      ) {
        return;
      }

      this.refresh().catch(error => {
        this.log("error", "Background refresh failed.", error);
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

  static bindEvents() {
    if (typeof document === "undefined") return;

    const onVisibilityChange = () => {
      if (
        this.config.refreshOnVisibility &&
        !document.hidden &&
        this.initialized &&
        !this.destroyed
      ) {
        this.refresh().catch(error => {
          this.log("error", "Visibility refresh failed.", error);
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
          this.log("error", "Reconnect refresh failed.", error);
        });
      }
    };

    document.addEventListener(
      "visibilitychange",
      onVisibilityChange
    );

    this.domListeners.push([
      document,
      "visibilitychange",
      onVisibilityChange
    ]);

    if (typeof window !== "undefined") {
      window.addEventListener("online", onOnline);

      this.domListeners.push([
        window,
        "online",
        onOnline
      ]);
    }
  }

  static bindDOM() {
    if (typeof document === "undefined") return;

    const refreshButtons = document.querySelectorAll(
      "[data-chain-refresh]"
    );

    refreshButtons.forEach(button => {
      const handler = event => {
        event.preventDefault();

        this.refresh().catch(error => {
          this.log("error", "Manual refresh failed.", error);
        });
      };

      button.addEventListener("click", handler);

      this.domListeners.push([
        button,
        "click",
        handler
      ]);
    });

    const tabButtons = document.querySelectorAll(
      "[data-chain-tab]"
    );

    tabButtons.forEach(button => {
      const handler = () => {
        this.setActiveTab(button.dataset.chainTab);
      };

      button.addEventListener("click", handler);

      this.domListeners.push([
        button,
        "click",
        handler
      ]);
    });
  }

  static setActiveTab(tabName) {
    if (!tabName || typeof document === "undefined") {
      return false;
    }

    document.querySelectorAll("[data-chain-tab]").forEach(button => {
      const active = button.dataset.chainTab === tabName;

      button.setAttribute("aria-selected", String(active));
      button.classList.toggle("active", active);
    });

    document.querySelectorAll("[data-chain-panel]").forEach(panel => {
      const active = panel.dataset.chainPanel === tabName;

      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });

    const state = this.getGlobal("ChainState");

    if (state?.setState) {
      state.setState("ui.activeTab", tabName);
    }

    this.emit("tab:change", { tab: tabName });

    return true;
  }

  static renderStatus(status) {
    if (typeof document === "undefined") return;

    document.querySelectorAll("[data-chain-status]").forEach(element => {
      element.dataset.chainStatus = status;
      element.setAttribute("aria-live", "polite");
      element.textContent = status;
    });

    document.querySelectorAll(this.config.loadingSelector).forEach(element => {
      element.hidden = status !== "loading";
    });

    document.querySelectorAll(this.config.rootSelector).forEach(element => {
      element.dataset.chainAppStatus = status;
    });
  }

  static renderError(error) {
    if (typeof document === "undefined") return;

    const message = error?.message || String(error || "Unknown error");

    document.querySelectorAll(this.config.errorSelector).forEach(element => {
      element.textContent = message;
      element.hidden = false;
      element.setAttribute("role", "alert");
    });
  }

  static clearError() {
    if (typeof document === "undefined") return;

    document.querySelectorAll(this.config.errorSelector).forEach(element => {
      element.textContent = "";
      element.hidden = true;
    });
  }

  static getModule(name) {
    const globalName = this.modules[name];

    return globalName ? this.getGlobal(globalName) : null;
  }

  static getModules() {
    return Object.fromEntries(
      Object.entries(this.modules).map(([name, globalName]) => [
        name,
        this.getGlobal(globalName)
      ])
    );
  }

  static getStatus() {
    const modules = {};

    for (const [name, globalName] of Object.entries(this.modules)) {
      const module = this.getGlobal(globalName);

      modules[name] = {
        available: Boolean(module),
        loading: Boolean(module?.state?.loading ?? module?.loading),
        error: module?.state?.error?.message ??
          module?.error?.message ??
          null
      };
    }

    return {
      name: "BXChain",
      version: this.version,
      initialized: this.initialized,
      destroyed: this.destroyed,
      refreshing: Boolean(this.refreshing),
      autoRefresh: Boolean(this.refreshTimer),
      modules,
      lastError: this.lastError?.message || null
    };
  }

  static on(eventName, listener) {
    const events = this.getGlobal("ChainEvents");

    if (events?.on) {
      const unsubscribe = events.on(eventName, listener);

      this.subscriptions.push(unsubscribe);

      return unsubscribe;
    }

    return () => {};
  }

  static emit(eventName, payload) {
    const events = this.getGlobal("ChainEvents");

    if (events?.emit) {
      try {
        events.emit(eventName, payload);
      } catch (error) {
        this.log("error", "Event dispatch failed.", error);
      }
    }
  }

  static async destroy(options = {}) {
    this.destroyed = true;
    this.stopAutoRefresh();

    for (const [target, eventName, handler] of this.domListeners) {
      target.removeEventListener(eventName, handler);
    }

    this.domListeners = [];

    for (const unsubscribe of this.subscriptions) {
      try {
        if (typeof unsubscribe === "function") {
          unsubscribe();
        }
      } catch {
        // Continue cleanup.
      }
    }

    this.subscriptions = [];

    if (options.destroyCore === true) {
      const core = this.getGlobal("BXChain");

      if (core?.destroy) {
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
  }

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

if (typeof window !== "undefined") {
  window.BXChainApp = BXChainApp;

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        if (
          document.querySelector(BXChainApp.config.rootSelector) &&
          document.documentElement.dataset.bxChainAutostart !== "false"
        ) {
          BXChainApp.initialize().catch(error => {
            BXChainApp.log("error", "Autostart failed.", error);
          });
        }
      },
      { once: true }
    );
  } else if (
    document.querySelector(BXChainApp.config.rootSelector) &&
    document.documentElement.dataset.bxChainAutostart !== "false"
  ) {
    BXChainApp.initialize().catch(error => {
      BXChainApp.log("error", "Autostart failed.", error);
    });
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = BXChainApp;
}
