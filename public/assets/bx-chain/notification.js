
"use strict";

class ChainNotification {
  static version = "4.2.0";

  static notifications = [];
  static notificationIndex = new Map();

  static loading = false;
  static error = null;
  static lastUpdated = null;

  static listeners = new Set();

  static maxNotifications = 500;
  static unreadIds = new Set();

  static requestSequence = 0;
  static activeRequest = null;
  static destroyed = false;

  // --------------------------------------------------
  // API
  // --------------------------------------------------

  static API() {
    if (
      typeof window !== "undefined" &&
      window.ChainAPI
    ) {
      return window.ChainAPI;
    }

    if (
      typeof globalThis !== "undefined" &&
      globalThis.ChainAPI
    ) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  // --------------------------------------------------
  // Utilities
  // --------------------------------------------------

  static isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  static clone(value) {
    if (Array.isArray(value)) {
      return value.map((item) => this.clone(item));
    }

    if (this.isObject(value)) {
      const result = {};

      for (const key of Object.keys(value)) {
        result[key] = this.clone(value[key]);
      }

      return result;
    }

    return value;
  }

  static getErrorMessage(error) {
    return error && typeof error.message === "string"
      ? error.message
      : String(error || "Unknown error");
  }

  static normalizeId(value) {
    if (value === undefined || value === null) {
      return null;
    }

    const id = String(value).trim();

    return id.length > 0 ? id : null;
  }

  static createId() {
    if (
      typeof globalThis !== "undefined" &&
      globalThis.crypto &&
      typeof globalThis.crypto.randomUUID === "function"
    ) {
      return globalThis.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}-${Math.random()
      .toString(36)
      .slice(2)}`;
  }

  // --------------------------------------------------
  // Normalization
  // --------------------------------------------------

  static normalize(notification) {
    if (!this.isObject(notification)) {
      throw new TypeError("Invalid notification data");
    }

    let source = notification;

    if (this.isObject(source.notification)) {
      source = source.notification;
    } else if (this.isObject(source.data)) {
      source = source.data;
    }

    const id = this.normalizeId(
      source.id ??
      source.notificationId ??
      source.notification_id ??
      source.hash
    ) || this.createId();

    const read =
      typeof source.read === "boolean"
        ? source.read
        : typeof source.isRead === "boolean"
          ? source.isRead
          : String(source.status || "").toLowerCase() === "read";

    return {
      ...this.clone(source),

      id,

      type:
        source.type ??
        source.category ??
        "info",

      title:
        source.title ??
        "Blockchain Notification",

      message:
        source.message ??
        source.description ??
        "",

      severity:
        source.severity ??
        source.level ??
        "info",

      status: read
        ? "read"
        : source.status ?? "new",

      read,

      timestamp:
        source.timestamp ??
        source.createdAt ??
        source.created_at ??
        new Date().toISOString(),

      metadata: this.isObject(source.metadata)
        ? this.clone(source.metadata)
        : {},

      link:
        source.link ??
        source.url ??
        null
    };
  }

  // --------------------------------------------------
  // Response extraction
  // --------------------------------------------------

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!this.isObject(response)) {
      return [];
    }

    const keys = [
      "notifications",
      "items",
      "data",
      "results"
    ];

    for (const key of keys) {
      const value = response[key];

      if (Array.isArray(value)) {
        return value;
      }

      if (this.isObject(value)) {
        const nested = this.extractList(value);

        if (nested.length > 0) {
          return nested;
        }
      }
    }

    return [];
  }

  // --------------------------------------------------
  // Internal index
  // --------------------------------------------------

  static rebuildIndex() {
    this.notificationIndex.clear();
    this.unreadIds.clear();

    for (const notification of this.notifications) {
      this.notificationIndex.set(
        notification.id,
        notification
      );

      if (!notification.read) {
        this.unreadIds.add(notification.id);
      }
    }
  }

  static sort() {
    this.notifications.sort((a, b) => {
      const aTime = Date.parse(a.timestamp);
      const bTime = Date.parse(b.timestamp);

      const safeA = Number.isFinite(aTime) ? aTime : 0;
      const safeB = Number.isFinite(bTime) ? bTime : 0;

      return safeB - safeA;
    });
  }

  // --------------------------------------------------
  // Upsert
  // --------------------------------------------------

  static upsert(notification, options = {}) {
    const item = this.normalize(notification);

    const existing = this.notificationIndex.get(item.id);

    if (existing) {
      const merged = {
        ...existing,
        ...item
      };

      // Preserve local read state unless the caller explicitly
      // requests that the incoming server state be authoritative.
      if (options.authoritativeRead !== true) {
        merged.read = existing.read;
      }

      merged.status = merged.read
        ? "read"
        : item.status;

      const index = this.notifications.findIndex(
        (current) => current.id === item.id
      );

      if (index !== -1) {
        this.notifications[index] = merged;
      }

      this.notificationIndex.set(item.id, merged);
      this.syncUnread(item.id);

      this.trim();

      return this.clone(merged);
    }

    this.notifications.unshift(item);

    this.notificationIndex.set(item.id, item);

    this.syncUnread(item.id);
    this.trim();

    return this.clone(item);
  }

  static syncUnread(id) {
    const key = String(id);

    const notification = this.notificationIndex.get(key);

    if (!notification || notification.read) {
      this.unreadIds.delete(key);
    } else {
      this.unreadIds.add(key);
    }
  }

  // --------------------------------------------------
  // Cache limit
  // --------------------------------------------------

  static setMaxNotifications(limit) {
    const value = Number(limit);

    if (
      !Number.isSafeInteger(value) ||
      value < 1
    ) {
      throw new RangeError(
        "maxNotifications must be a positive safe integer"
      );
    }

    this.maxNotifications = value;
    this.trim();

    this.emit();

    return this.maxNotifications;
  }

  static trim() {
    if (
      this.notifications.length <= this.maxNotifications
    ) {
      return;
    }

    const removed = this.notifications.splice(
      this.maxNotifications
    );

    for (const notification of removed) {
      this.notificationIndex.delete(notification.id);
      this.unreadIds.delete(notification.id);
    }
  }

  // --------------------------------------------------
  // Events
  // --------------------------------------------------

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  static emit() {
    const state = this.getState();

    for (const listener of [...this.listeners]) {
      try {
        const result = listener(state);

        if (
          result &&
          typeof result.then === "function"
        ) {
          result.catch((error) => {
            this.error = error;
          });
        }
      } catch (error) {
        this.error = error;
      }
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  static getState() {
    return {
      notifications: this.getAll(),
      unreadCount: this.unreadIds.size,
      readCount: this.notifications.length - this.unreadIds.size,
      total: this.notifications.length,

      loading: this.loading,

      error: this.error
        ? this.getErrorMessage(this.error)
        : null,

      lastUpdated: this.lastUpdated
    };
  }

  // --------------------------------------------------
  // Load
  // --------------------------------------------------

  static async load(options = {}) {
    if (!this.isObject(options)) {
      throw new TypeError("Load options must be an object");
    }

    if (this.destroyed) {
      this.destroyed = false;
    }

    const force = options.force === true;

    if (this.activeRequest && !force) {
      return this.activeRequest.promise;
    }

    const sequence = ++this.requestSequence;

    const apiOptions = { ...options };
    delete apiOptions.force;

    const request = {
      sequence,
      promise: null
    };

    this.loading = true;
    this.error = null;
    this.emit();

    request.promise = this.loadInternal(
      apiOptions,
      sequence
    );

    this.activeRequest = request;

    try {
      return await request.promise;
    } finally {
      if (this.activeRequest === request) {
        this.activeRequest = null;
        this.loading = false;
        this.emit();
      }
    }
  }

  static async loadInternal(options, sequence) {
    try {
      const api = this.API();

      if (typeof api.getNotifications !== "function") {
        throw new Error(
          "ChainAPI must implement getNotifications()"
        );
      }

      const response = await api.getNotifications(options);

      if (
        sequence !== this.requestSequence ||
        this.destroyed
      ) {
        throw new Error(
          "Notification request was superseded"
        );
      }

      const items = this.extractList(response);

      // Normalize before modifying current state.
      const normalized = items.map((item) =>
        this.normalize(item)
      );

      for (const item of normalized) {
        this.upsert(item, {
          authoritativeRead: options.authoritativeRead === true
        });
      }

      this.sort();
      this.rebuildIndex();

      this.lastUpdated = new Date().toISOString();
      this.error = null;

      this.emit();

      return this.getAll();
    } catch (error) {
      if (sequence === this.requestSequence) {
        this.error = error;
        this.emit();
      }

      throw error;
    }
  }

  static async refresh(options = {}) {
    return this.load({
      ...options,
      force: true
    });
  }

  // --------------------------------------------------
  // Add
  // --------------------------------------------------

  static add(notification) {
    const item = this.upsert(notification);

    this.sort();

    this.lastUpdated = new Date().toISOString();

    this.emit();

    return item;
  }

  // --------------------------------------------------
  // Read accessors
  // --------------------------------------------------

  static getAll() {
    return this.notifications.map((item) =>
      this.clone(item)
    );
  }

  static get(id) {
    const key = this.normalizeId(id);

    if (!key) {
      return null;
    }

    const notification = this.notificationIndex.get(key);

    return notification
      ? this.clone(notification)
      : null;
  }

  static getUnread() {
    return this.notifications
      .filter((item) => !item.read)
      .map((item) => this.clone(item));
  }

  static getRead() {
    return this.notifications
      .filter((item) => item.read)
      .map((item) => this.clone(item));
  }

  static getUnreadCount() {
    return this.unreadIds.size;
  }

  static getReadCount() {
    return this.notifications.length - this.unreadIds.size;
  }

  static getByType(type) {
    if (
      typeof type !== "string" ||
      !type.trim()
    ) {
      throw new TypeError("Notification type is required");
    }

    const target = type.trim().toLowerCase();

    return this.notifications
      .filter(
        (item) =>
          String(item.type).toLowerCase() === target
      )
      .map((item) => this.clone(item));
  }

  static getBySeverity(severity) {
    if (
      typeof severity !== "string" ||
      !severity.trim()
    ) {
      throw new TypeError("Notification severity is required");
    }

    const target = severity.trim().toLowerCase();

    return this.notifications
      .filter(
        (item) =>
          String(item.severity).toLowerCase() === target
      )
      .map((item) => this.clone(item));
  }

  static search(query) {
    if (
      typeof query !== "string" ||
      !query.trim()
    ) {
      return [];
    }

    const target = query.trim().toLowerCase();

    return this.notifications
      .filter((item) => {
        return [
          item.id,
          item.title,
          item.message,
          item.type,
          item.severity
        ].some((value) =>
          String(value ?? "").toLowerCase().includes(target)
        );
      })
      .map((item) => this.clone(item));
  }

  static getPage(options = {}) {
    const page = Number(options.page ?? 1);
    const limit = Number(options.limit ?? 20);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > this.maxNotifications
    ) {
      throw new RangeError("Invalid pagination options");
    }

    const start = (page - 1) * limit;
    const items = this.notifications.slice(start, start + limit);

    return {
      page,
      limit,
      total: this.notifications.length,
      totalPages: Math.ceil(this.notifications.length / limit),
      items: items.map((item) => this.clone(item))
    };
  }

  // --------------------------------------------------
  // Mark one notification as read
  // --------------------------------------------------

  static async markRead(id) {
    const key = this.normalizeId(id);

    if (!key) {
      return false;
    }

    const notification = this.notificationIndex.get(key);

    if (!notification) {
      return false;
    }

    if (notification.read) {
      return true;
    }

    const api = this.API();

    // Update server first when supported.
    if (typeof api.markNotificationRead === "function") {
      await api.markNotificationRead(key);
    }

    const current = this.notificationIndex.get(key);

    if (!current) {
      return false;
    }

    current.read = true;
    current.status = "read";

    this.syncUnread(key);
    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Mark one notification as unread
  // --------------------------------------------------

  static async markUnread(id) {
    const key = this.normalizeId(id);

    if (!key) {
      return false;
    }

    const notification = this.notificationIndex.get(key);

    if (!notification) {
      return false;
    }

    // This operation is local because the existing API contract
    // does not define a markNotificationUnread endpoint.
    notification.read = false;
    notification.status = "new";

    this.syncUnread(key);
    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Mark all as read
  // --------------------------------------------------

  static async markAllRead() {
    const api = this.API();

    if (typeof api.markAllNotificationsRead === "function") {
      await api.markAllNotificationsRead();
    }

    for (const notification of this.notifications) {
      notification.read = true;
      notification.status = "read";
    }

    this.unreadIds.clear();

    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Remove
  // --------------------------------------------------

  static remove(id) {
    const key = this.normalizeId(id);

    if (!key) {
      return false;
    }

    const index = this.notifications.findIndex(
      (item) => item.id === key
    );

    if (index === -1) {
      return false;
    }

    this.notifications.splice(index, 1);

    this.notificationIndex.delete(key);
    this.unreadIds.delete(key);

    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Clear
  // --------------------------------------------------

  static clearRead() {
    this.notifications = this.notifications.filter(
      (item) => !item.read
    );

    this.rebuildIndex();
    this.emit();

    return true;
  }

  static clearAll() {
    // Prevent in-flight responses from restoring old data.
    ++this.requestSequence;

    this.activeRequest = null;
    this.loading = false;

    this.notifications = [];
    this.notificationIndex.clear();
    this.unreadIds.clear();

    this.error = null;
    this.lastUpdated = null;

    this.emit();

    return true;
  }

  // --------------------------------------------------
  // Status
  // --------------------------------------------------

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getError() {
    return this.error;
  }

  static isLoading() {
    return this.loading;
  }

  static getInfo() {
    return {
      version: this.version,

      total: this.notifications.length,
      unread: this.unreadIds.size,
      read: this.getReadCount(),

      maxNotifications: this.maxNotifications,

      loading: this.loading,
      hasError: Boolean(this.error),

      activeRequest: Boolean(this.activeRequest),

      lastUpdated: this.lastUpdated,

      listeners: this.listeners.size,
      destroyed: this.destroyed
    };
  }

  // --------------------------------------------------
  // Reset / Destroy
  // --------------------------------------------------

  static reset() {
    this.clearAll();

    this.destroyed = false;

    return true;
  }

  static destroy(options = {}) {
    this.clearAll();

    this.destroyed = true;

    if (options.preserveListeners !== true) {
      this.listeners.clear();
    }

    return true;
  }
}

// Browser global.
if (typeof window !== "undefined") {
  window.ChainNotification = ChainNotification;
}

// CommonJS.
if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainNotification;
}
