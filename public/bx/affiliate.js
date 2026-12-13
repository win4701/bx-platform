/* BLOXIO unified SVG icon adapter — safe when the icon library is not loaded. */
const BLOXIO_ICON = (() => {
  const get = (kind, code, options) => {
    const api = window.BLOXIO_ICONS;
    if (!api) return "";
    const fn = api[kind];
    if (typeof fn !== "function") return "";
    try { return fn.call(api, code, options); } catch (_) { return ""; }
  };
  return Object.freeze({
    token: (code, fallback = "", options = { extension: "png" }) => get("token", code, options) || fallback,
    game: (code, fallback = "") => get("game", code) || fallback,
    casino: (code, fallback = "") => get("casino", code) || fallback,
    commodity: (code, fallback = "") => get("commodity", code) || fallback,
    flag: (code, fallback = "", options = { width: 40 }) => get("flag", code, options) || fallback,
    action: (code, fallback = "") => get("action", code) || fallback
  });
})();

/* =========================================================
   BLOXIO AFFILIATE ENGINE — V2 (Refactored & Enhanced)
   File: public/bx/affiliate.js
========================================================= */

window.BXAffiliate = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const TIERS = [
    { name: "Starter", referrals: 0, commission: 5 },
    { name: "Bronze", referrals: 10, commission: 7 },
    { name: "Silver", referrals: 50, commission: 10 },
    { name: "Gold", referrals: 100, commission: 15 },
    { name: "Diamond", referrals: 500, commission: 20 }
  ];

  const listeners = new Set();
  const referrals = [];
  const commissions = [];

  const state = {
    refCode: "",
    refLink: "",
    totalReferrals: 0,
    activeReferrals: 0,
    commissionBX: 0,
    commissionUSD: 0,
    tier: "Starter",
    updatedAt: 0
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
    return "ref-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function emit() {
    state.updatedAt = Date.now();
    listeners.forEach(callback => {
      try {
        callback(getState());
      } catch (error) {
        console.error("[AFFILIATE_ENGINE]", error);
      }
    });
    render();
    save();
  }

  /* ========================================================================
     03. STORAGE
  ======================================================================== */

  function save() {
    try {
      localStorage.setItem("bx_affiliate", JSON.stringify({
        referrals,
        commissions,
        state
      }));
    } catch (error) {
      console.warn("[AFFILIATE] Failed to save state:", error);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem("bx_affiliate");
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;

      if (Array.isArray(data.referrals)) {
        referrals.push(...data.referrals);
      }
      if (Array.isArray(data.commissions)) {
        commissions.push(...data.commissions);
      }
      if (data.state && typeof data.state === "object") {
        Object.assign(state, data.state);
      }
    } catch (error) {
      console.warn("[AFFILIATE] Failed to load state:", error);
    }
  }

  /* ========================================================================
     04. REF CODE
  ======================================================================== */

  function generateCode() {
    // Try to get username from AUTH or WALLET
    const username = window.AUTH?.state?.user?.username
      || window.WALLET?.getState?.()?.user?.username
      || "BX";

    const random = Math.random().toString(36).substring(2, 8);
    state.refCode = (username + random).toUpperCase();
    state.refLink = `${location.origin}/?ref=${state.refCode}`;

    emit();
  }

  /* ========================================================================
     05. REFERRALS
  ======================================================================== */

  function addReferral(payload = {}) {
    const referral = {
      id: uuid(),
      username: payload.username || `user${Math.floor(Math.random() * 99999)}`,
      wager: Number(payload.wager) || 0,
      commission: Number(payload.commission) || 0,
      joinedAt: Date.now()
    };

    referrals.unshift(referral);

    state.totalReferrals = referrals.length;
    state.activeReferrals = referrals.filter(item => item.wager > 0).length;

    updateTier();
    emit();

    return referral;
  }

  /* ========================================================================
     06. COMMISSIONS
  ======================================================================== */

  function addCommission(amount, source = "Casino") {
    const value = Number(amount) || 0;
    if (value <= 0) return;

    commissions.unshift({
      id: uuid(),
      source,
      amount: value,
      time: Date.now()
    });

    state.commissionBX += value;
    state.commissionUSD += value * 45;

    // Update wallet balance if available
    if (window.WALLET && typeof window.WALLET.getBalance === "function") {
      try {
        const currentBalance = window.WALLET.getBalance("BX") || 0;
        // Note: WALLET doesn't expose a direct credit method in the current API.
        // This is a placeholder for future integration.
        console.log("[AFFILIATE] Commission added:", value, "BX");
      } catch (error) {
        console.warn("[AFFILIATE] Failed to update wallet:", error);
      }
    }

    // Add notification if available
    if (window.BXNotifications) {
      window.BXNotifications.success(
        "Affiliate Commission",
        `+${value.toFixed(2)} BX from ${source}`
      );
    }

    emit();
    return value;
  }

  /* ========================================================================
     07. TIER
  ======================================================================== */

  function updateTier() {
    let current = TIERS[0];

    TIERS.forEach(tier => {
      if (state.totalReferrals >= tier.referrals) {
        current = tier;
      }
    });

    state.tier = current.name;
  }

  /* ========================================================================
     08. COPY LINK
  ======================================================================== */

  async function copyLink() {
    if (!state.refLink) return false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(state.refLink);
        return true;
      } else {
        // Fallback
        const input = document.createElement("textarea");
        input.value = state.refLink;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        return copied;
      }
    } catch (error) {
      console.warn("[AFFILIATE] Copy failed:", error);
      return false;
    }
  }

  /* ========================================================================
     09. EVENTS
  ======================================================================== */

  function bindEvents() {
    window.addEventListener("bx:casino-win", event => {
      const amount = Number(event.detail?.amount) || 0;
      if (amount > 0) {
        addCommission(amount * 0.01, "Casino");
      }
    });

    window.addEventListener("bx:swap-complete", () => {
      addCommission(0.25, "Swap");
    });

    window.addEventListener("bx:mining-claim", () => {
      addCommission(0.5, "Mining");
    });
  }

  /* ========================================================================
     10. RENDER
  ======================================================================== */

  function render() {
    const referralsEl = document.getElementById("affiliateReferrals");
    const commissionEl = document.getElementById("affiliateCommission");
    const tierEl = document.getElementById("affiliateTier");
    const linkEl = document.getElementById("affiliateLink");

    if (referralsEl) {
      referralsEl.textContent = state.totalReferrals;
    }

    if (commissionEl) {
      commissionEl.textContent = `${state.commissionBX.toFixed(2)} BX`;
    }

    if (tierEl) {
      tierEl.textContent = state.tier;
    }

    if (linkEl) {
      linkEl.value = state.refLink;
    }
  }

  /* ========================================================================
     11. MOCK DATA (Development Only)
  ======================================================================== */

  let mockInterval = null;

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    mockInterval = setInterval(() => {
      addReferral({
        username: `user${Math.floor(Math.random() * 9999)}`,
        wager: Math.random() * 100
      });
    }, 180000); // Every 3 minutes
  }

  function stopMock() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  /* ========================================================================
     12. SUBSCRIPTION
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  /* ========================================================================
     13. STATE
  ======================================================================== */

  function getState() {
    return {
      ...state,
      referrals: [...referrals],
      commissions: [...commissions]
    };
  }

  /* ========================================================================
     14. INITIALIZATION
  ======================================================================== */

  function init() {
    load();

    if (!state.refCode) {
      generateCode();
    }

    bindEvents();
    startMock();
    emit();

    console.log("🤝 BLOXIO AFFILIATE READY");
  }

  /* ========================================================================
     15. EXPORTS
  ======================================================================== */

  return {
    init,
    addReferral,
    addCommission,
    copyLink,
    subscribe,
    getState,
    stopMock
  };
})();

/* ========================================================================
   16. AUTO INIT
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXAffiliate.init(), { once: true });
} else {
  BXAffiliate.init();
    }
