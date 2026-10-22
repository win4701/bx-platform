
"use strict";

class ChainEvents {
  static listeners = new Map();
  static history = [];
  static maxHistory = 500;
  static sequence = 0;
  static destroyed = false;

  static EVENTS = Object.freeze({
    BLOCK_ADDED: "chain:block:added",
    BLOCK_UPDATED: "chain:block:updated",
    BLOCK_REMOVED: "chain:block:removed",

    TRANSACTION_ADDED: "chain:transaction:added",
    TRANSACTION_UPDATED: "chain:transaction:updated",
    TRANSACTION_CONFIRMED: "chain:transaction:confirmed",
    TRANSACTION_FAILED: "chain:transaction:failed",

    MEMPOOL_UPDATED: "chain:mempool:updated",

    VALIDATOR_ADDED: "chain:validator:added",
    VALIDATOR_UPDATED: "chain:validator:updated",
    VALIDATOR_REMOVED: "chain:validator:removed",

    CONSENSUS_UPDATED: "chain:consensus:updated",
    NETWORK_UPDATED: "chain:network:updated",
    PEER_CONNECTED: "chain:peer:connected",
    PEER_DISCONNECTED: "chain:peer:disconnected",

    SYNC_STARTED: "chain:sync:started",
    SYNC_PROGRESS: "chain:sync:progress",
    SYNC_COMPLETED: "chain:sync:completed",
    SYNC_FAILED: "chain:sync:failed",

    FORK_DETECTED: "chain:fork:detected",
    FORK_RESOLVED: "chain:fork:resolved",

    CHECKPOINT_CREATED: "chain:checkpoint:created",
    CHECKPOINT_FINALIZED: "chain:checkpoint:finalized",

    STATISTICS_UPDATED: "chain:statistics:updated",
    ANALYTICS_UPDATED: "chain:analytics:updated",

    NOTIFICATION: "chain:notification",
    ERROR: "chain:error",
    WARNING: "chain:warning",

    INITIALIZED: "chain:initialized",
    STARTED: "chain:started",
    STOPPED: "chain:stopped",
    RESTARTED: "chain:restarted",
    REFRESHED: "chain:refreshed",
    STATE_CHANGED: "chain:state:changed"
  });

  static validateEventName(eventName) {
    if (typeof eventName !== "string" || !eventName.trim()) {
      throw new TypeError("Event name must be a non-empty string");
    }

    return eventName.trim();
  }

  static on(eventName, callback, options = {}) {
    const name = this.validateEventName(eventName);

    if (typeof callback !== "function") {
      throw new TypeError("Event callback must be a function");
    }

    if (this.destroyed) {
      throw new Error("ChainEvents has been destroyed");
    }

    if (!this.listeners.has(name)) {
      this.listeners.set(name, new Set());
    }

    const entry = {
      callback,
      once: options.once === true,
      active: true
    };

    this.listeners.get(name).add(entry);

    return () => {
      if (!entry.active) return;

      entry.active = false;
      this.listeners.get(name)?.delete(entry);

      if (this.listeners.get(name)?.size === 0) {
        this.listeners.delete(name);
      }
    };
  }

  static once(eventName, callback) {
    return this.on(eventName, callback, { once: true });
  }

  static off(eventName, callback) {
    const name = this.validateEventName(eventName);
    const entries = this.listeners.get(name);

    if (!entries) return false;

    let removed = false;

    for (const entry of entries) {
      if (entry.callback === callback) {
        entry.active = false;
        entries.delete(entry);
        removed = true;
      }
    }

    if (entries.size === 0) {
      this.listeners.delete(name);
    }

    return removed;
  }

  static emit(eventName, payload = null, options = {}) {
    const name = this.validateEventName(eventName);

    if (this.destroyed) {
      return {
        event: name,
        emitted: false,
        listeners: 0
      };
    }

    const event = Object.freeze({
      id: ++this.sequence,
      type: name,
      payload,
      timestamp: new Date().toISOString()
    });

    if (options.record !== false) {
      this.record(event);
    }

    const entries = [...(this.listeners.get(name) ?? [])];
    let delivered = 0;

    for (const entry of entries) {
      if (!entry.active) continue;

      if (entry.once) {
        entry.active = false;
        this.listeners.get(name)?.delete(entry);
      }

      try {
        entry.callback(event);
        delivered++;
      } catch (error) {
        console.error(`[ChainEvents] Handler failed for "${name}":`, error);

        if (name !== this.EVENTS.ERROR) {
          this.recordError(error, name);
        }
      }
    }

    if (this.listeners.get(name)?.size === 0) {
      this.listeners.delete(name);
    }

    return {
      event: name,
      emitted: true,
      listeners: delivered,
      id: event.id
    };
  }

  static emitAsync(eventName, payload = null, options = {}) {
    const name = this.validateEventName(eventName);

    if (this.destroyed) {
      return Promise.resolve({
        event: name,
        emitted: false,
        listeners: 0,
        results: []
      });
    }

    const event = Object.freeze({
      id: ++this.sequence,
      type: name,
      payload,
      timestamp: new Date().toISOString()
    });

    if (options.record !== false) {
      this.record(event);
    }

    const entries = [...(this.listeners.get(name) ?? [])];

    const tasks = entries.map(async (entry) => {
      if (!entry.active) return { status: "skipped" };

      if (entry.once) {
        entry.active = false;
        this.listeners.get(name)?.delete(entry);
      }

      try {
        const value = await entry.callback(event);
        return { status: "fulfilled", value };
      } catch (error) {
        console.error(`[ChainEvents] Async handler failed for "${name}":`, error);
        return { status: "rejected", reason: error };
      }
    });

    return Promise.all(tasks).then((results) => {
      if (this.listeners.get(name)?.size === 0) {
        this.listeners.delete(name);
      }

      return {
        event: name,
        emitted: true,
        listeners: results.filter(
          (result) => result.status !== "skipped"
        ).length,
        results
      };
    });
  }

  static record(event) {
    this.history.push(event);

    if (this.history.length > this.maxHistory) {
      this.history.splice(0, this.history.length - this.maxHistory);
    }
  }

  static recordError(error, sourceEvent = null) {
    const payload = {
      message:
        error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : "Error",
      sourceEvent
    };

    const event = Object.freeze({
      id: ++this.sequence,
      type: this.EVENTS.ERROR,
      payload,
      timestamp: new Date().toISOString()
    });

    this.record(event);

    for (const entry of [...(this.listeners.get(this.EVENTS.ERROR) ?? [])]) {
      if (!entry.active) continue;

      if (entry.once) {
        entry.active = false;
        this.listeners.get(this.EVENTS.ERROR)?.delete(entry);
      }

      try {
        entry.callback(event);
      } catch (handlerError) {
        console.error("[ChainEvents] Error listener failed:", handlerError);
      }
    }
  }

  static onMany(eventNames, callback, options = {}) {
    if (!Array.isArray(eventNames)) {
      throw new TypeError("Event names must be an array");
    }

    const unsubscribeFunctions = eventNames.map((name) =>
      this.on(name, callback, options)
    );

    let active = true;

    return () => {
      if (!active) return;
      active = false;

      for (const unsubscribe of unsubscribeFunctions) {
        unsubscribe();
      }
    };
  }

  static waitFor(eventName, options = {}) {
    const name = this.validateEventName(eventName);
    const timeout = options.timeout ?? 0;
    const signal = options.signal;

    if (timeout !== 0 && (!Number.isFinite(timeout) || timeout < 0)) {
      return Promise.reject(new TypeError("Invalid timeout"));
    }

    if (signal?.aborted) {
      return Promise.reject(
        signal.reason ?? new Error("Operation aborted")
      );
    }

    return new Promise((resolve, reject) => {
      let timeoutId = null;
      let unsubscribe = () => {};

      const cleanup = () => {
        unsubscribe();

        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }

        signal?.removeEventListener("abort", onAbort);
      };

      const onAbort = () => {
        cleanup();
        reject(signal.reason ?? new Error("Operation aborted"));
      };

      unsubscribe = this.once(name, (event) => {
        cleanup();
        resolve(event);
      });

      if (timeout > 0) {
        timeoutId = setTimeout(() => {
          cleanup();
          reject(new Error(`Timed out waiting for event "${name}"`));
        }, timeout);
      }

      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  static listenerCount(eventName) {
    if (eventName !== undefined) {
      const name = this.validateEventName(eventName);
      return this.listeners.get(name)?.size ?? 0;
    }

    let total = 0;

    for (const entries of this.listeners.values()) {
      total += entries.size;
    }

    return total;
  }

  static eventNames() {
    return [...this.listeners.keys()];
  }

  static getHistory(options = {}) {
    const limit = options.limit ?? this.history.length;
    const eventName = options.event;
    const since = options.since;

    if (!Number.isSafeInteger(limit) || limit < 0) {
      throw new TypeError("History limit must be a non-negative integer");
    }

    let events = [...this.history];

    if (eventName !== undefined) {
      const name = this.validateEventName(eventName);
      events = events.filter((event) => event.type === name);
    }

    if (since !== undefined) {
      const timestamp = Date.parse(since);

      if (!Number.isFinite(timestamp)) {
        throw new TypeError("Invalid history start timestamp");
      }

      events = events.filter(
        (event) => Date.parse(event.timestamp) >= timestamp
      );
    }

    return events.slice(-limit);
  }

  static clearHistory() {
    this.history = [];
  }

  static removeAllListeners(eventName) {
    if (eventName !== undefined) {
      const name = this.validateEventName(eventName);
      const entries = this.listeners.get(name);

      if (!entries) return 0;

      const count = entries.size;

      for (const entry of entries) {
        entry.active = false;
      }

      this.listeners.delete(name);
      return count;
    }

    const count = this.listenerCount();

    for (const entries of this.listeners.values()) {
      for (const entry of entries) {
        entry.active = false;
      }
    }

    this.listeners.clear();
    return count;
  }

  static reset() {
    this.removeAllListeners();
    this.clearHistory();
    this.sequence = 0;
    this.destroyed = false;
  }

  static destroy() {
    this.removeAllListeners();
    this.clearHistory();
    this.destroyed = true;
  }
}

if (typeof window !== "undefined") {
  window.ChainEvents = ChainEvents;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainEvents;
}
