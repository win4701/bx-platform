
"use strict";

class ChainNotification {
  static notifications = [];
  static loading = false;
  static error = null;
  static lastUpdated = null;
  static listeners = new Set();
  static maxNotifications = 500;
  static unreadIds = new Set();

  static API() {
    if (typeof window !== "undefined" && window.ChainAPI) {
      return window.ChainAPI;
    }

    if (typeof globalThis !== "undefined" && globalThis.ChainAPI) {
      return globalThis.ChainAPI;
    }

    throw new Error("ChainAPI is not initialized");
  }

  static subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Listener must be a function");
    }

    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  static emit() {
    const state = this.getState();

    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (error) {
        console.error("[ChainNotification] Listener error:", error);
      }
    }
  }

  static getState() {
    return {
      notifications: [...this.notifications],
      unreadCount: this.unreadIds.size,
      loading: this.loading,
      error: this.error,
      lastUpdated: this.lastUpdated
    };
  }

  static normalize(notification) {
    if (!notification || typeof notification !== "object") {
      throw new TypeError("Invalid notification data");
    }

    const source = notification.notification ?? notification.data ?? notification;

    const id =
      source.id ??
      source.notificationId ??
      source.notification_id ??
      source.hash ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    return {
      ...source,
      id: String(id),
      type: source.type ?? source.category ?? "info",
      title: source.title ?? "Blockchain Notification",
      message: source.message ?? source.description ?? "",
      severity: source.severity ?? source.level ?? "info",
      status: source.status ?? "new",
      read:
        typeof source.read === "boolean"
          ? source.read
          : typeof source.isRead === "boolean"
            ? source.isRead
            : false,
      timestamp:
        source.timestamp ??
        source.createdAt ??
        source.created_at ??
        new Date().toISOString(),
      metadata: source.metadata ?? {},
      link: source.link ?? source.url ?? null
    };
  }

  static extractList(response) {
    if (Array.isArray(response)) {
      return response;
    }

    if (!response || typeof response !== "object") {
      return [];
    }

    for (const key of ["notifications", "items", "data", "results"]) {
      if (Array.isArray(response[key])) {
        return response[key];
      }
    }

    return [];
  }

  static upsert(notification) {
    const item = this.normalize(notification);
    const existingIndex = this.notifications.findIndex(
      (current) => current.id === item.id
    );

    if (existingIndex !== -1) {
      const existing = this.notifications[existingIndex];

      this.notifications[existingIndex] = {
        ...existing,
        ...item,
        read: existing.read || item.read
      };
    } else {
      this.notifications.unshift(item);

      if (!item.read) {
        this.unreadIds.add(item.id);
      }
    }

    this.syncUnread(item.id);
    this.trim();
    return item;
  }

  static syncUnread(id) {
    const notification = this.notifications.find(
      (item) => item.id === String(id)
    );

    if (!notification || notification.read) {
      this.unreadIds.delete(String(id));
    } else {
      this.unreadIds.add(String(id));
    }
  }

  static trim() {
    if (this.notifications.length <= this.maxNotifications) {
      return;
    }

    const removed = this.notifications.splice(this.maxNotifications);

    for (const notification of removed) {
      this.unreadIds.delete(notification.id);
    }
  }

  static async load(options = {}) {
    if (this.loading && !options.force) {
      return [...this.notifications];
    }

    this.loading = true;
    this.error = null;
    this.emit();

    try {
      const api = this.API();

      if (typeof api.getNotifications !== "function") {
        throw new Error("ChainAPI must implement getNotifications()");
      }

      const response = await api.getNotifications(options);
      const items = this.extractList(response);

      for (const item of items) {
        this.upsert(item);
      }

      this.notifications.sort((a, b) => {
        const aTime = Date.parse(a.timestamp) || 0;
        const bTime = Date.parse(b.timestamp) || 0;
        return bTime - aTime;
      });

      this.lastUpdated = new Date().toISOString();

      return [...this.notifications];
    } catch (error) {
      this.error = error;
      throw error;
    } finally {
      this.loading = false;
      this.emit();
    }
  }

  static async refresh(options = {}) {
    return this.load({ ...options, force: true });
  }

  static add(notification) {
    const item = this.upsert(notification);
    this.lastUpdated = new Date().toISOString();
    this.emit();
    return item;
  }

  static getAll() {
    return [...this.notifications];
  }

  static get(id) {
    if (id === undefined || id === null) {
      return null;
    }

    return (
      this.notifications.find((item) => item.id === String(id)) ?? null
    );
  }

  static getUnread() {
    return this.notifications.filter((item) => !item.read);
  }

  static getUnreadCount() {
    return this.unreadIds.size;
  }

  static getByType(type) {
    if (typeof type !== "string" || !type.trim()) {
      throw new TypeError("Notification type is required");
    }

    const target = type.trim().toLowerCase();

    return this.notifications.filter(
      (item) => String(item.type).toLowerCase() === target
    );
  }

  static getBySeverity(severity) {
    if (typeof severity !== "string" || !severity.trim()) {
      throw new TypeError("Notification severity is required");
    }

    const target = severity.trim().toLowerCase();

    return this.notifications.filter(
      (item) => String(item.severity).toLowerCase() === target
    );
  }

  static async markRead(id) {
    const notification = this.get(id);

    if (!notification) {
      return false;
    }

    const api = this.API();

    if (typeof api.markNotificationRead === "function") {
      await api.markNotificationRead(notification.id);
    }

    notification.read = true;
    notification.status = "read";
    this.unreadIds.delete(notification.id);
    this.emit();

    return true;
  }

  static async markUnread(id) {
    const notification = this.get(id);

    if (!notification) {
      return false;
    }

    notification.read = false;
    notification.status = "new";
    this.unreadIds.add(notification.id);
    this.emit();

    return true;
  }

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

  static remove(id) {
    const key = String(id);
    const index = this.notifications.findIndex(
      (item) => item.id === key
    );

    if (index === -1) {
      return false;
    }

    this.notifications.splice(index, 1);
    this.unreadIds.delete(key);
    this.emit();

    return true;
  }

  static clearRead() {
    this.notifications = this.notifications.filter(
      (item) => !item.read
    );

    this.emit();
  }

  static clearAll() {
    this.notifications = [];
    this.unreadIds.clear();
    this.error = null;
    this.lastUpdated = null;
    this.emit();
  }

  static getLastUpdated() {
    return this.lastUpdated;
  }

  static getError() {
    return this.error;
  }

  static isLoading() {
    return this.loading;
  }
}

if (typeof window !== "undefined") {
  window.ChainNotification = ChainNotification;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainNotification;
}
