
"use strict";

/**
 * BX-CHAIN Events System
 * Version: 4.2.0
 *
 * Features:
 * - Sync and async event dispatch
 * - Once and multiple subscriptions
 * - Abortable waitFor
 * - Bounded event history
 * - Listener error isolation
 * - Lifecycle management
 * - CommonJS and Browser support
 */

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

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  static validateEventName(eventName) {
    if (
      typeof eventName !== "string" ||
      !eventName.trim()
    ) {
      throw new TypeError(
        "Event name must be a non-empty string"
      );
    }

    return eventName.trim();
  }

  static validateCallback(callback) {
    if (typeof callback !== "function") {
      throw new TypeError(
        "Event callback must be a function"
      );
    }
  }

  static validateOptions(options) {
    if (
      options === null ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        "Options must be an object"
      );
    }
  }

  static assertActive() {
    if (this.destroyed) {
      throw new Error(
        "ChainEvents has been destroyed. Call reset() before subscribing."
      );
    }
  }

  static nextId() {
    if (
      !Number.isSafeInteger(this.sequence + 1)
    ) {
      throw new Error(
        "Event sequence limit exceeded"
      );
    }

    return ++this.sequence;
  }

  // --------------------------------------------------
  // SUBSCRIPTIONS
  // --------------------------------------------------

  static on(eventName, callback, options = {}) {
    const name = this.validateEventName(eventName);

    this.validateCallback(callback);
    this.validateOptions(options);
    this.assertActive();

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
      return this.removeEntry(name, entry);
    };
  }

  static once(eventName, callback) {
    return this.on(eventName, callback, {
      once: true
    });
  }

  static removeEntry(eventName, entry) {
    if (!entry.active) {
      return false;
    }

    entry.active = false;

    const entries = this.listeners.get(eventName);

    if (entries) {
      entries.delete(entry);

      if (entries.size === 0) {
        this.listeners.delete(eventName);
      }
    }

    return true;
  }

  static off(eventName, callback) {
    const name = this.validateEventName(eventName);

    this.validateCallback(callback);

    const entries = this.listeners.get(name);

    if (!entries) {
      return false;
    }

    let removed = false;

    for (const entry of [...entries]) {
      if (entry.callback === callback) {
        this.removeEntry(name, entry);
        removed = true;
      }
    }

    return removed;
  }

  static onMany(eventNames, callback, options = {}) {
    if (!Array.isArray(eventNames)) {
      throw new TypeError(
        "Event names must be an array"
      );
    }

    this.validateCallback(callback);
    this.validateOptions(options);
    this.assertActive();

    if (eventNames.length === 0) {
      return () => false;
    }

    const names = eventNames.map((name) =>
      this.validateEventName(name)
    );

    if (new Set(names).size !== names.length) {
      throw new Error(
        "Duplicate event names are not allowed"
      );
    }

    const unsubscribers = [];

    try {
      for (const name of names) {
        unsubscribers.push(
          this.on(name, callback, options)
        );
      }
    } catch (error) {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }

      throw error;
    }

    let active = true;

    return () => {
      if (!active) {
        return false;
      }

      active = false;

      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }

      return true;
    };
  }

  // --------------------------------------------------
  // EVENT CREATION
  // --------------------------------------------------

  static createEvent(eventName, payload) {
    return Object.freeze({
      id: this.nextId(),
      type: eventName,
      payload,
      timestamp: new Date().toISOString()
    });
  }

  // --------------------------------------------------
  // EVENT HISTORY
  // --------------------------------------------------

  static setMaxHistory(limit) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 0
    ) {
      throw new TypeError(
        "maxHistory must be a non-negative safe integer"
      );
    }

    this.maxHistory = limit;

    if (this.history.length > limit) {
      this.history.splice(
        0,
        this.history.length - limit
      );
    }

    return this.maxHistory;
  }

  static record(event) {
    if (this.maxHistory === 0) {
      return false;
    }

    this.history.push(event);

    const excess =
      this.history.length - this.maxHistory;

    if (excess > 0) {
      this.history.splice(0, excess);
    }

    return true;
  }

  static getHistory(options = {}) {
    this.validateOptions(options);

    const limit =
      options.limit ?? this.history.length;

    const eventName = options.event;
    const since = options.since;

    if (
      !Number.isSafeInteger(limit) ||
      limit < 0
    ) {
      throw new TypeError(
        "History limit must be a non-negative integer"
      );
    }

    if (limit === 0) {
      return [];
    }

    let events = [...this.history];

    if (eventName !== undefined) {
      const name = this.validateEventName(eventName);

      events = events.filter(
        (event) => event.type === name
      );
    }

    if (since !== undefined) {
      if (typeof since !== "string") {
        throw new TypeError(
          "History timestamp must be a string"
        );
      }

      const timestamp = Date.parse(since);

      if (!Number.isFinite(timestamp)) {
        throw new TypeError(
          "Invalid history start timestamp"
        );
      }

      events = events.filter(
        (event) =>
          Date.parse(event.timestamp) >= timestamp
      );
    }

    return events.slice(-limit);
  }

  static clearHistory() {
    const count = this.history.length;

    this.history = [];

    return count;
  }

  // --------------------------------------------------
  // SYNCHRONOUS DISPATCH
  // --------------------------------------------------

  static emit(
    eventName,
    payload = null,
    options = {}
  ) {
    const name = this.validateEventName(eventName);

    this.validateOptions(options);

    if (this.destroyed) {
      return {
        event: name,
        emitted: false,
        listeners: 0,
        id: null
      };
    }

    const event = this.createEvent(
      name,
      payload
    );

    if (options.record !== false) {
      this.record(event);
    }

    const entries = [
      ...(this.listeners.get(name) ?? [])
    ];

    let delivered = 0;
    let failed = 0;

    for (const entry of entries) {
      if (!entry.active) {
        continue;
      }

      // Remove once listener before execution.
      // This prevents recursive emit from invoking it twice.
      if (entry.once) {
        this.removeEntry(name, entry);
      }

      try {
        entry.callback(event);
        delivered++;
      } catch (error) {
        failed++;

        this.handleListenerError(error, name);
      }
    }

    return {
      event: name,
      emitted: true,
      listeners: delivered,
      failed,
      id: event.id
    };
  }

  // --------------------------------------------------
  // ASYNCHRONOUS DISPATCH
  // --------------------------------------------------

  static async emitAsync(
    eventName,
    payload = null,
    options = {}
  ) {
    const name = this.validateEventName(eventName);

    this.validateOptions(options);

    if (this.destroyed) {
      return {
        event: name,
        emitted: false,
        listeners: 0,
        failed: 0,
        results: []
      };
    }

    const event = this.createEvent(
      name,
      payload
    );

    if (options.record !== false) {
      this.record(event);
    }

    const entries = [
      ...(this.listeners.get(name) ?? [])
    ];

    const tasks = entries.map(async (entry) => {
      if (!entry.active) {
        return {
          status: "skipped"
        };
      }

      if (entry.once) {
        this.removeEntry(name, entry);
      }

      try {
        const value = await entry.callback(event);

        return {
          status: "fulfilled",
          value
        };
      } catch (error) {
        this.handleListenerError(error, name);

        return {
          status: "rejected",
          reason: error
        };
      }
    });

    const results = await Promise.all(tasks);

    return {
      event: name,
      emitted: true,
      listeners: results.filter(
        (result) => result.status !== "skipped"
      ).length,
      failed: results.filter(
        (result) => result.status === "rejected"
      ).length,
      results,
      id: event.id
    };
  }

  // --------------------------------------------------
  // ERROR MANAGEMENT
  // --------------------------------------------------

  static handleListenerError(error, sourceEvent) {
    this.recordError(error, sourceEvent);
  }

  static recordError(error, sourceEvent = null) {
    const payload = {
      message:
        error instanceof Error
          ? error.message
          : String(error),

      name:
        error instanceof Error
          ? error.name
          : "Error",

      sourceEvent
    };

    const event = this.createEvent(
      this.EVENTS.ERROR,
      payload
    );

    this.record(event);

    // Do not recursively emit errors when
    // an ERROR listener itself fails.
    if (sourceEvent === this.EVENTS.ERROR) {
      return event;
    }

    const entries = [
      ...(this.listeners.get(this.EVENTS.ERROR) ?? [])
    ];

    for (const entry of entries) {
      if (!entry.active) {
        continue;
      }

      if (entry.once) {
        this.removeEntry(
          this.EVENTS.ERROR,
          entry
        );
      }

      try {
        const result = entry.callback(event);

        // Sync error delivery must not silently
        // create unhandled promise rejections.
        if (
          result &&
          typeof result.then === "function"
        ) {
          Promise.resolve(result).catch(() => {});
        }
      } catch (handlerError) {
        this.logError(
          "Error listener failed",
          handlerError
        );
      }
    }

    return event;
  }

  static logError(message, error) {
    if (
      typeof console !== "undefined" &&
      typeof console.error === "function"
    ) {
      console.error(
        `[ChainEvents] ${message}:`,
        error
      );
    }
  }

  // --------------------------------------------------
  // WAIT FOR EVENT
  // --------------------------------------------------

  static waitFor(eventName, options = {}) {
    const name = this.validateEventName(eventName);

    this.validateOptions(options);
    this.assertActive();

    const timeout = options.timeout ?? 0;
    const signal = options.signal;

    if (
      timeout !== 0 &&
      (
        !Number.isFinite(timeout) ||
        timeout < 0
      )
    ) {
      return Promise.reject(
        new TypeError("Invalid timeout")
      );
    }

    if (
      signal !== undefined &&
      (
        typeof signal.aborted !== "boolean" ||
        typeof signal.addEventListener !== "function" ||
        typeof signal.removeEventListener !== "function"
      )
    ) {
      return Promise.reject(
        new TypeError("Invalid AbortSignal")
      );
    }

    if (signal?.aborted) {
      return Promise.reject(
        signal.reason ??
        new Error("Operation aborted")
      );
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let timeoutId = null;

      let unsubscribe = () => {};

      const cleanup = () => {
        unsubscribe();

        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }

        signal?.removeEventListener(
          "abort",
          onAbort
        );
      };

      const settle = (callback, value) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        callback(value);
      };

      const onAbort = () => {
        settle(
          reject,
          signal.reason ??
          new Error("Operation aborted")
        );
      };

      try {
        unsubscribe = this.once(
          name,
          (event) => {
            settle(resolve, event);
          }
        );
      } catch (error) {
        settle(reject, error);
        return;
      }

      if (timeout > 0) {
        timeoutId = setTimeout(() => {
          settle(
            reject,
            new Error(
              `Timed out waiting for event "${name}"`
            )
          );
        }, timeout);
      }

      if (signal) {
        signal.addEventListener(
          "abort",
          onAbort,
          { once: true }
        );

        // Protect against abort occurring
        // during listener registration.
        if (signal.aborted) {
          onAbort();
        }
      }
    });
  }

  // --------------------------------------------------
  // INSPECTION
  // --------------------------------------------------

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

  static getStats() {
    return {
      destroyed: this.destroyed,
      sequence: this.sequence,
      listenerCount: this.listenerCount(),
      eventTypes: this.listeners.size,
      historySize: this.history.length,
      maxHistory: this.maxHistory
    };
  }

  // --------------------------------------------------
  // LISTENER CLEANUP
  // --------------------------------------------------

  static removeAllListeners(eventName) {
    if (eventName !== undefined) {
      const name = this.validateEventName(eventName);

      const entries = this.listeners.get(name);

      if (!entries) {
        return 0;
      }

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

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  static reset(options = {}) {
    this.validateOptions(options);

    this.removeAllListeners();
    this.clearHistory();

    this.sequence = 0;
    this.destroyed = false;

    if (options.maxHistory !== undefined) {
      this.setMaxHistory(options.maxHistory);
    }

    return true;
  }

  static destroy() {
    if (this.destroyed) {
      return false;
    }

    this.removeAllListeners();
    this.clearHistory();

    this.destroyed = true;

    return true;
  }
}

// --------------------------------------------------
// GLOBAL EXPORT
// --------------------------------------------------

if (typeof window !== "undefined") {
  window.ChainEvents = ChainEvents;
}

// --------------------------------------------------
// COMMONJS EXPORT
// --------------------------------------------------

if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainEvents;
}
