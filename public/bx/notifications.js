/* =========================================================
   BLOXIO NOTIFICATIONS UI — V2 (Refactored & Enhanced)
   File: public/bx/notifications.js
========================================================= */

window.BXNotifications = (function () {
  "use strict";

  let currentFilter = "all";
  let feedSubscription = null;

  /* ========================================================================
     01. DOM HELPERS
  ======================================================================== */

  const els = {
    badge: () => document.getElementById("notificationBadge"),
    count: () => document.getElementById("notificationCount"),
    list: () => document.getElementById("notificationList"),
    empty: () => document.getElementById("notificationEmpty"),
    clear: () => document.getElementById("notificationClear"),
    readAll: () => document.getElementById("notificationReadAll"),
    search: () => document.getElementById("notificationSearch"),
    filters: () => document.querySelectorAll("[data-notification-filter]")
  };

  /* ========================================================================
     02. ICONS
  ======================================================================== */

  const ICONS = {
    system: "⚙️",
    success: "✅",
    info: "ℹ️",
    warning: "⚠️",
    error: "❌",
    wallet: "💳",
    swap: "🔄",
    market: "📈",
    casino: "🎰",
    mining: "⛏️",
    airdrop: "🎁",
    auth: "🔐",
    vip: "👑"
  };

  /* ========================================================================
     03. UTILITIES
  ======================================================================== */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatTime(timestamp) {
    const diff = Math.floor((Date.now() - timestamp) / 1000);
    if (diff < 60) return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  }

  /* ========================================================================
     04. FILTER & SEARCH
  ======================================================================== */

  function setFilter(type) {
    currentFilter = type;
    render();
    document.querySelectorAll("[data-notification-filter]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.notificationFilter === type);
    });
  }

  function getSearchQuery() {
    const input = els.search();
    if (!input) return "";
    return input.value.toLowerCase().trim();
  }

  /* ========================================================================
     05. DATA FETCHING
  ======================================================================== */

  function getNotifications() {
    if (!window.NotificationFeed) return [];

    const state = NotificationFeed.getState();
    let rows = state.notifications || [];

    if (currentFilter !== "all") {
      rows = rows.filter(item => item.type === currentFilter);
    }

    const search = getSearchQuery();
    if (search) {
      rows = rows.filter(item =>
        (item.title || "").toLowerCase().includes(search) ||
        (item.message || "").toLowerCase().includes(search)
      );
    }

    return rows;
  }

  /* ========================================================================
     06. CARD RENDERING (with XSS Protection)
  ======================================================================== */

  function createCard(item) {
    const id = escapeHTML(item.id || "");
    const type = escapeHTML(item.type || "info");
    const title = escapeHTML(item.title || "Notification");
    const message = escapeHTML(item.message || "");
    const readClass = item.read ? "read" : "unread";
    const icon = ICONS[item.type] || "🔔";

    return `
      <div class="notification-card ${readClass}" data-id="${id}">
        <div class="notification-icon">${icon}</div>
        <div class="notification-body">
          <div class="notification-head">
            <div class="notification-title">${title}</div>
            <div class="notification-time">${formatTime(item.createdAt || Date.now())}</div>
          </div>
          <div class="notification-message">${message}</div>
        </div>
        <div class="notification-actions">
          <button class="notification-read" data-read="${id}" aria-label="Mark as read">✓</button>
          <button class="notification-delete" data-delete="${id}" aria-label="Delete">✕</button>
        </div>
      </div>
    `;
  }

  /* ========================================================================
     07. MAIN RENDER
  ======================================================================== */

  function render() {
    if (!window.NotificationFeed) return;

    const rows = getNotifications();
    const list = els.list();
    const empty = els.empty();
    const state = NotificationFeed.getState();

    // Update badge and count
    if (els.badge()) els.badge().textContent = state.unread || 0;
    if (els.count()) els.count().textContent = state.total || 0;

    if (!list) return;

    if (rows.length === 0) {
      list.innerHTML = "";
      if (empty) empty.style.display = "flex";
      return;
    }

    if (empty) empty.style.display = "none";

    list.innerHTML = rows.map(createCard).join("");
    bindCardActions();
  }

  /* ========================================================================
     08. CARD ACTIONS
  ======================================================================== */

  function bindCardActions() {
    document.querySelectorAll("[data-read]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (window.NotificationFeed) {
          NotificationFeed.markRead(btn.dataset.read);
          render();
        }
      });
    });

    document.querySelectorAll("[data-delete]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (window.NotificationFeed) {
          NotificationFeed.remove(btn.dataset.delete);
          render();
        }
      });
    });
  }

  /* ========================================================================
     09. CLEAR & READ ALL
  ======================================================================== */

  function clearAll() {
    if (window.NotificationFeed) {
      NotificationFeed.clear();
      render();
    }
  }

  function readAll() {
    if (window.NotificationFeed) {
      NotificationFeed.markAllRead();
      render();
    }
  }

  /* ========================================================================
     10. EVENT BINDINGS
  ======================================================================== */

  function bindFilters() {
    els.filters().forEach(btn => {
      btn.addEventListener("click", () => {
        setFilter(btn.dataset.notificationFilter);
      });
    });
  }

  function bindSearch() {
    const input = els.search();
    if (!input) return;
    input.addEventListener("input", render);
  }

  function bindButtons() {
    els.clear()?.addEventListener("click", clearAll);
    els.readAll()?.addEventListener("click", readAll);
  }

  function bindFeed() {
    if (!window.NotificationFeed) return;

    // إلغاء الاشتراك السابق إن وجد
    if (feedSubscription) {
      feedSubscription();
      feedSubscription = null;
    }

    feedSubscription = NotificationFeed.subscribe(() => {
      render();
    });
  }

  /* ========================================================================
     11. QUICK API
  ======================================================================== */

  function success(title, message) {
    window.NotificationFeed?.add({ type: "success", title, message });
  }

  function error(title, message) {
    window.NotificationFeed?.add({ type: "error", title, message });
  }

  function info(title, message) {
    window.NotificationFeed?.add({ type: "info", title, message });
  }

  function warning(title, message) {
    window.NotificationFeed?.add({ type: "warning", title, message });
  }

  /* ========================================================================
     12. INITIALIZATION
  ======================================================================== */

  function init() {
    bindFilters();
    bindSearch();
    bindButtons();
    bindFeed();
    render();
    console.log("🔔 BLOXIO NOTIFICATIONS UI READY");
  }

  /* ========================================================================
     13. EXPORTS
  ======================================================================== */

  return {
    init,
    render,
    success,
    error,
    info,
    warning,
    setFilter,
    clearAll,
    readAll
  };
})();

/* ========================================================================
   14. AUTO INIT
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXNotifications.init(), { once: true });
} else {
  BXNotifications.init();
}
