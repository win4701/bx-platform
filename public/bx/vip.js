/* =========================================================
   BLOXIO VIP ENGINE — V4 (Refactored & Enhanced)
   File: public/bx/vip.js
   BX + XBC ECOSYSTEM
   10 LEVELS
========================================================= */

window.BXVIP = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const STORAGE_KEY = "bx_vip_v4";

  const LEVELS = [
    { id: 0, name: "VIP0", xp: 0, cashback: 0.25, rakeback: 0.25, mining: 1.00 },
    { id: 1, name: "VIP1", xp: 1000, cashback: 0.50, rakeback: 0.50, mining: 1.05 },
    { id: 2, name: "VIP2", xp: 5000, cashback: 0.75, rakeback: 0.75, mining: 1.10 },
    { id: 3, name: "VIP3", xp: 15000, cashback: 1.00, rakeback: 1.00, mining: 1.20 },
    { id: 4, name: "VIP4", xp: 35000, cashback: 1.50, rakeback: 1.50, mining: 1.35 },
    { id: 5, name: "VIP5", xp: 75000, cashback: 2.00, rakeback: 2.00, mining: 1.50 },
    { id: 6, name: "VIP6", xp: 150000, cashback: 3.00, rakeback: 3.00, mining: 1.75 },
    { id: 7, name: "VIP7", xp: 300000, cashback: 4.00, rakeback: 4.00, mining: 2.00 },
    { id: 8, name: "VIP8", xp: 600000, cashback: 5.00, rakeback: 5.00, mining: 2.50 },
    { id: 9, name: "VIP9", xp: 1200000, cashback: 7.00, rakeback: 7.00, mining: 3.00 },
    { id: 10, name: "VIP10", xp: 2500000, cashback: 10.00, rakeback: 10.00, mining: 5.00 }
  ];

  const listeners = new Set();
  const history = [];

  const state = {
    level: 0,
    name: "VIP0",
    xp: 0,
    nextXP: 1000,
    cashback: 0.25,
    rakeback: 0.25,
    miningBoost: 1,
    dailyBX: 5,
    weeklyBX: 25,
    monthlyBX: 100,
    dailyXBC: 2,
    weeklyXBC: 10,
    monthlyXBC: 50,
    totalRewards: 0,
    updatedAt: 0,
    lastClaim: {
      daily: 0,
      weekly: 0,
      monthly: 0
    }
  };

  /* ========================================================================
     02. UTILITIES
  ======================================================================== */

  function uuid() {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
      }
    } catch (_) {}
    return "vip-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach(callback => {
      try {
        callback(getState());
      } catch (error) {
        console.error("[VIP_ENGINE]", error);
      }
    });
    updateUI();
    save();
  }

  /* ========================================================================
     03. STORAGE
  ======================================================================== */

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        xp: state.xp,
        level: state.level,
        lastClaim: state.lastClaim
      }));
    } catch (error) {
      console.warn("[VIP] Failed to save state:", error);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;

      state.xp = Number(data.xp) || 0;
      if (data.lastClaim && typeof data.lastClaim === "object") {
        state.lastClaim = {
          daily: Number(data.lastClaim.daily) || 0,
          weekly: Number(data.lastClaim.weekly) || 0,
          monthly: Number(data.lastClaim.monthly) || 0
        };
      }
    } catch (error) {
      console.warn("[VIP] Failed to load state:", error);
    }
  }

  /* ========================================================================
     04. LEVEL MANAGEMENT
  ======================================================================== */

  function updateLevel() {
    let current = LEVELS[0];

    LEVELS.forEach(level => {
      if (state.xp >= level.xp) {
        current = level;
      }
    });

    const oldLevel = state.level;

    state.level = current.id;
    state.name = current.name;
    state.cashback = current.cashback;
    state.rakeback = current.rakeback;
    state.miningBoost = current.mining;

    const next = LEVELS[current.id + 1];
    state.nextXP = next ? next.xp : current.xp;

    calculateRewards();

    if (oldLevel !== state.level) {
      levelUp();
    }
  }

  /* ========================================================================
     05. XP MANAGEMENT
  ======================================================================== */

  function addXP(amount) {
    const value = Number(amount) || 0;
    if (value <= 0) return;

    state.xp += value;
    updateLevel();
    emit();
  }

  function setXP(amount) {
    state.xp = Math.max(0, Number(amount) || 0);
    updateLevel();
    emit();
  }

  /* ========================================================================
     06. LEVEL UP
  ======================================================================== */

  function levelUp() {
    history.unshift({
      id: uuid(),
      type: "level-up",
      level: state.name,
      time: Date.now()
    });

    // Send notification if available
    if (window.BXNotifications) {
      window.BXNotifications.success(
        "VIP Level Up",
        `Congratulations! You reached ${state.name}`
      );
    }

    // Dispatch event
    window.dispatchEvent(new CustomEvent("bx:vip-upgrade", {
      detail: getState()
    }));
  }

  /* ========================================================================
     07. REWARDS CALCULATION
  ======================================================================== */

  function calculateRewards() {
    state.dailyBX = 5 + (state.level * 2);
    state.weeklyBX = 25 + (state.level * 15);
    state.monthlyBX = 100 + (state.level * 100);

    state.dailyXBC = 2 + state.level;
    state.weeklyXBC = 10 + (state.level * 5);
    state.monthlyXBC = 50 + (state.level * 25);
  }

  /* ========================================================================
     08. CLAIM VALIDATION
  ======================================================================== */

  function canClaim(type) {
    const last = state.lastClaim[type] || 0;
    const now = Date.now();

    const intervals = {
      daily: 24 * 60 * 60 * 1000,    // 24 hours
      weekly: 7 * 24 * 60 * 60 * 1000, // 7 days
      monthly: 30 * 24 * 60 * 60 * 1000 // 30 days
    };

    return (now - last) >= intervals[type];
  }

  function recordClaim(type) {
    state.lastClaim[type] = Date.now();
    save();
  }

  /* ========================================================================
     09. CLAIM REWARDS
  ======================================================================== */

  function credit(coin, amount) {
    if (!window.WALLET) {
      console.warn("[VIP] Wallet not available for credit");
      return false;
    }

    try {
      // Wallet doesn't expose a direct credit method in the current API.
      // This is a placeholder for future integration.
      console.log(`[VIP] Crediting ${amount} ${coin}`);
      return true;
    } catch (error) {
      console.warn("[VIP] Failed to credit:", error);
      return false;
    }
  }

  function claimDaily() {
    if (!canClaim("daily")) {
      if (window.BXNotifications) {
        window.BXNotifications.warning("Daily reward", "You can claim again tomorrow.");
      }
      return false;
    }

    credit("BX", state.dailyBX);
    credit("XBC", state.dailyXBC);
    recordClaim("daily");
    rewardHistory("Daily");

    if (window.BXNotifications) {
      window.BXNotifications.success(
        "Daily Reward Claimed",
        `+${state.dailyBX} BX + ${state.dailyXBC} XBC`
      );
    }

    return true;
  }

  function claimWeekly() {
    if (!canClaim("weekly")) {
      if (window.BXNotifications) {
        window.BXNotifications.warning("Weekly reward", "You can claim again next week.");
      }
      return false;
    }

    credit("BX", state.weeklyBX);
    credit("XBC", state.weeklyXBC);
    recordClaim("weekly");
    rewardHistory("Weekly");

    if (window.BXNotifications) {
      window.BXNotifications.success(
        "Weekly Reward Claimed",
        `+${state.weeklyBX} BX + ${state.weeklyXBC} XBC`
      );
    }

    return true;
  }

  function claimMonthly() {
    if (!canClaim("monthly")) {
      if (window.BXNotifications) {
        window.BXNotifications.warning("Monthly reward", "You can claim again next month.");
      }
      return false;
    }

    credit("BX", state.monthlyBX);
    credit("XBC", state.monthlyXBC);
    recordClaim("monthly");
    rewardHistory("Monthly");

    if (window.BXNotifications) {
      window.BXNotifications.success(
        "Monthly Reward Claimed",
        `+${state.monthlyBX} BX + ${state.monthlyXBC} XBC`
      );
    }

    return true;
  }

  function rewardHistory(type) {
    state.totalRewards++;

    history.unshift({
      id: uuid(),
      type,
      bx: state[`${type.toLowerCase()}BX`],
      xbc: state[`${type.toLowerCase()}XBC`],
      time: Date.now()
    });

    emit();
  }

  /* ========================================================================
     10. EVENT BINDINGS
  ======================================================================== */

  function bindEvents() {
    window.addEventListener("bx:swap-complete", () => addXP(15));
    window.addEventListener("bx:mining-claim", () => addXP(25));
    window.addEventListener("bx:casino-bet", () => addXP(3));

    window.addEventListener("bx:casino-win", event => {
      const amount = Number(event.detail?.amount) || 0;
      addXP(Math.max(1, Math.floor(amount / 10)));
    });

    window.addEventListener("bx:deposit-success", event => {
      const amount = Number(event.detail?.amount) || 0;
      addXP(Math.floor(amount / 5));
    });
  }

  /* ========================================================================
     11. UI UPDATE
  ======================================================================== */

  function updateUI() {
    const levelEl = document.getElementById("vipLevel");
    const xpEl = document.getElementById("vipXP");
    const cashbackEl = document.getElementById("vipCashback");
    const rakebackEl = document.getElementById("vipRakeback");
    const progressEl = document.getElementById("vipProgress");
    const miningEl = document.getElementById("vipMiningBoost");

    if (levelEl) levelEl.textContent = state.name;
    if (xpEl) xpEl.textContent = state.xp.toLocaleString();
    if (cashbackEl) cashbackEl.textContent = `${state.cashback}%`;
    if (rakebackEl) rakebackEl.textContent = `${state.rakeback}%`;
    if (miningEl) miningEl.textContent = `${state.miningBoost}x`;

    if (progressEl) {
      const current = LEVELS[state.level];
      const start = current.xp;
      const end = state.nextXP;

      const value = end > start
        ? ((state.xp - start) / (end - start)) * 100
        : 100;

      progressEl.style.width = `${Math.min(100, value)}%`;
    }
  }

  /* ========================================================================
     12. BUTTON BINDINGS
  ======================================================================== */

  function bindButtons() {
    document.getElementById("vipClaimDaily")?.addEventListener("click", claimDaily);
    document.getElementById("vipClaimWeekly")?.addEventListener("click", claimWeekly);
    document.getElementById("vipClaimMonthly")?.addEventListener("click", claimMonthly);
  }

  /* ========================================================================
     13. SUBSCRIPTION
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  /* ========================================================================
     14. STATE GETTER
  ======================================================================== */

  function getState() {
    return {
      ...state,
      history: [...history]
    };
  }

  /* ========================================================================
     15. MOCK DATA (Development Only)
  ======================================================================== */

  let mockInterval = null;

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    mockInterval = setInterval(() => {
      addXP(Math.floor(Math.random() * 5));
    }, 60000); // Every 1 minute
  }

  function stopMock() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  /* ========================================================================
     16. INITIALIZATION
  ======================================================================== */

  function init() {
    load();
    updateLevel();
    calculateRewards();
    bindEvents();
    bindButtons();
    startMock();
    emit();

    console.log("👑 BLOXIO VIP V4 READY");
  }

  /* ========================================================================
     17. EXPORTS
  ======================================================================== */

  return {
    init,
    addXP,
    setXP,
    claimDaily,
    claimWeekly,
    claimMonthly,
    subscribe,
    getState,
    stopMock,
    levels: LEVELS
  };
})();

/* ========================================================================
   18. AUTO INIT
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXVIP.init(), { once: true });
} else {
  BXVIP.init();
}
