/* =========================================================
   FILE: public/bx/services/notification-feed.js
   BLOXIO NOTIFICATION CENTER 2026 (HARDENED)
========================================================= */

export const NotificationFeed = (function () {
  const listeners = new Set();
  const notifications = [];
  const MAX_NOTIFICATIONS = 500;

  let mockTimer = null;
  let audioEl = null;

  const state = {
    unread: 0,
    total: 0,
    sound: true,
    desktop: false,
    toast: true,
    updatedAt: 0
  };

  const TYPES = Object.freeze({
    SYSTEM: "system",
    SUCCESS: "success",
    INFO: "info",
    WARNING: "warning",
    ERROR: "error",
    MARKET: "market",
    WALLET: "wallet",
    SWAP: "swap",
    CASINO: "casino",
    MINING: "mining",
    AIRDROP: "airdrop",
    AUTH: "auth",
    VIP: "vip"
  });

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach((callback) => {
      try {
        callback(getState());
      } catch (error) {
        console.error("NOTIFICATION_FEED", error);
      }
    });
    updateBadge();
  }

  function createNotification(payload = {}) {
    const id = typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    return {
      id,
      title: String(payload.title || "Notification"),
      message: String(payload.message || ""),
      type: payload.type || TYPES.INFO,
      read: false,
      createdAt: Date.now()
    };
  }

  function add(payload) {
    const notification = createNotification(payload);
    notifications.unshift(notification);

    if (notifications.length > MAX_NOTIFICATIONS) {
      notifications.pop();
    }

    state.unread += 1;
    state.total = notifications.length;

    if (state.toast) showToast(notification);
    if (state.sound) playSound();
    if (state.desktop) showDesktop(notification);

    emit();
    return notification;
  }

  function showToast(notification) {
    const container = document.getElementById("notificationContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `notification-toast ${notification.type}`;

    const titleEl = document.createElement("div");
    titleEl.className = "notification-title";
    titleEl.textContent = notification.title;

    const msgEl = document.createElement("div");
    msgEl.className = "notification-message";
    msgEl.textContent = notification.message;

    toast.appendChild(titleEl);
    toast.appendChild(msgEl);
    container.prepend(toast);

    setTimeout(() => {
      toast.remove();
    }, 5000);
  }

  function playSound() {
    try {
      if (!audioEl && typeof Audio === "function") {
        audioEl = new Audio("/assets/audio/notify.mp3");
        audioEl.volume = 0.4;
      }
      if (!audioEl) return;
      audioEl.currentTime = 0;
      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {});
      }
    } catch (_) {}
  }

  function showDesktop(notification) {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    try {
      new Notification(notification.title, {
        body: notification.message,
        icon: "/assets/images/logo.webp"
      });
    } catch (_) {}
  }

  function updateBadge() {
    const badge = document.getElementById("notificationBadge");
    if (!badge) return;
    badge.textContent = String(state.unread);
    badge.style.display = state.unread > 0 ? "flex" : "none";
  }

  function markRead(id) {
    const item = notifications.find((n) => n.id === id);
    if (!item || item.read) return;
    item.read = true;
    state.unread = Math.max(0, state.unread - 1);
    emit();
  }

  function markAllRead() {
    notifications.forEach((item) => {
      item.read = true;
    });
    state.unread = 0;
    emit();
  }

  function remove(id) {
    const index = notifications.findIndex((n) => n.id === id);
    if (index === -1) return;
    const [removed] = notifications.splice(index, 1);
    if (removed && !removed.read) {
      state.unread = Math.max(0, state.unread - 1);
    }
    state.total = notifications.length;
    emit();
  }

  function clear() {
    notifications.length = 0;
    state.total = 0;
    state.unread = 0;
    emit();
  }

  function enableSound() {
    state.sound = true;
    emit();
  }

  function disableSound() {
    state.sound = false;
    emit();
  }

  function enableToast() {
    state.toast = true;
    emit();
  }

  function disableToast() {
    state.toast = false;
    emit();
  }

  async function enableDesktop() {
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    state.desktop = permission === "granted";
    emit();
  }

  function bindSocket() {
    if (!window.BXSocket || typeof window.BXSocket.on !== "function") return;
    window.BXSocket.on("system:online", (payload) => {
      add({
        type: TYPES.SYSTEM,
        title: "System Online",
        message: `${payload?.count ?? 0} users online`
      });
    });
  }

  function bindWalletEvents() {
    window.addEventListener("bx:deposit-success", (e) => {
      add({
        type: TYPES.WALLET,
        title: "Deposit Completed",
        message: `${e?.detail?.amount ?? ""} ${e?.detail?.asset ?? ""}`.trim()
      });
    });

    window.addEventListener("bx:withdraw-success", (e) => {
      add({
        type: TYPES.WALLET,
        title: "Withdraw Submitted",
        message: `${e?.detail?.amount ?? ""} ${e?.detail?.asset ?? ""}`.trim()
      });
    });
  }

  function bindSwapEvents() {
    window.addEventListener("bx:swap-complete", (e) => {
      add({
        type: TYPES.SWAP,
        title: "Swap Completed",
        message: `${e?.detail?.from ?? ""} → ${e?.detail?.to ?? ""}`.trim()
      });
    });
  }

  function bindCasinoEvents() {
    window.addEventListener("bx:casino-win", (e) => {
      add({
        type: TYPES.CASINO,
        title: "Casino Win",
        message: `Won ${e?.detail?.amount ?? 0} BX`
      });
    });
  }

  function bindMiningEvents() {
    window.addEventListener("bx:mining-claim", (e) => {
      add({
        type: TYPES.MINING,
        title: "Mining Reward",
        message: `Claimed ${e?.detail?.amount ?? 0}`
      });
    });
  }

  function bindAirdropEvents() {
    window.addEventListener("bx:airdrop-claimed", () => {
      add({
        type: TYPES.AIRDROP,
        title: "Airdrop Claimed",
        message: "Rewards added to wallet"
      });
    });
  }

  function bindAuthEvents() {
    window.addEventListener("bx:login-success", (e) => {
      add({
        type: TYPES.AUTH,
        title: "Login Success",
        message: e?.detail?.username || ""
      });
    });

    window.addEventListener("bx:register-success", (e) => {
      add({
        type: TYPES.AUTH,
        title: "Account Created",
        message: e?.detail?.username || ""
      });
    });

    window.addEventListener("bx:logout", () => {
      add({
        type: TYPES.AUTH,
        title: "Logged Out",
        message: "Session closed"
      });
    });
  }

  function vipUpgrade(level) {
    add({
      type: TYPES.VIP,
      title: "VIP Upgrade",
      message: `VIP ${level}`
    });
  }

  function startMockFeed() {
    if (mockTimer) return;
    mockTimer = setInterval(() => {
      const events = [
        { title: "Market Update", message: "BX Volume Increased", type: TYPES.MARKET },
        { title: "Mining Active", message: "Hashrate Updated", type: TYPES.MINING },
        { title: "Casino Activity", message: "New Big Win", type: TYPES.CASINO }
      ];
      const item = events[Math.floor(Math.random() * events.length)];
      add(item);
    }, 30000);
  }

  function stopMockFeed() {
    if (mockTimer) {
      clearInterval(mockTimer);
      mockTimer = null;
    }
  }

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => listeners.delete(callback);
  }

  function getState() {
    return {
      ...state,
      notifications: [...notifications]
    };
  }

  function init() {
    bindSocket();
    bindWalletEvents();
    bindSwapEvents();
    bindCasinoEvents();
    bindMiningEvents();
    bindAirdropEvents();
    bindAuthEvents();
    emit();
    console.log("🔔 BLOXIO NOTIFICATION READY");
  }

  return {
    init,
    add,
    remove,
    clear,
    markRead,
    markAllRead,
    enableSound,
    disableSound,
    enableToast,
    disableToast,
    enableDesktop,
    vipUpgrade,
    startMockFeed,
    stopMockFeed,
    subscribe,
    getState,
    TYPES
  };
})();

window.NotificationFeed = NotificationFeed;

document.readyState === "loading"
  ? document.addEventListener("DOMContentLoaded", () => NotificationFeed.init())
  : NotificationFeed.init();
