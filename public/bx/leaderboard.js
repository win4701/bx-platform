/* =========================================================
   BLOXIO LEADERBOARD ENGINE — V4 (Refactored & Enhanced)
   File: public/bx/leaderboard.js
   BX + XBC
========================================================= */

window.BXLeaderboard = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const CATEGORIES = ["casino", "mining", "vip", "referral", "holders"];

  const listeners = new Set();

  const boards = {
    casino: [],
    mining: [],
    vip: [],
    referral: [],
    holders: []
  };

  const state = {
    category: "casino",
    updatedAt: 0,
    totalPlayers: 0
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
    return "player-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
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
        console.error("[LEADERBOARD_ENGINE]", error);
      }
    });
    render();
  }

  /* ========================================================================
     03. CORE ACTIONS
  ======================================================================== */

  function addPlayer({ category = "casino", user, score = 0, vip = "VIP0", coin = "BX" }) {
    if (!boards[category]) return false;

    const board = boards[category];
    const existing = board.find(entry => entry.user === user);

    if (existing) {
      existing.score += Number(score);
      existing.updatedAt = Date.now();
    } else {
      board.push({
        id: uuid(),
        user,
        score: Number(score),
        vip,
        coin,
        updatedAt: Date.now()
      });
    }

    sortBoard(category);
    emit();
    return true;
  }

  function sortBoard(category) {
    const board = boards[category];
    if (!board) return;

    board.sort((a, b) => b.score - a.score);

    // Keep only top 100
    if (board.length > 100) {
      board.length = 100;
    }

    // Update total players count
    state.totalPlayers = Object.values(boards).reduce((sum, list) => sum + list.length, 0);
  }

  function getTop3(category) {
    return (boards[category] || []).slice(0, 3);
  }

  function setCategory(category) {
    if (!CATEGORIES.includes(category)) return;
    state.category = category;
    emit();
  }

  /* ========================================================================
     04. RENDERING
  ======================================================================== */

  function render() {
    const list = document.getElementById("casinoLeaderboard");
    const top3 = document.getElementById("casinoLeaderboardTop3");

    // Render full leaderboard
    if (list) {
      const board = boards[state.category] || [];
      list.innerHTML = board.map((entry, index) => `
        <div class="leaderboard-row">
          <div class="leaderboard-rank">#${index + 1}</div>
          <div class="leaderboard-user">
            <span>${escapeHTML(entry.user)}</span>
            <small>${escapeHTML(entry.vip)}</small>
          </div>
          <div class="leaderboard-score">
            ${escapeHTML(entry.score)} ${escapeHTML(entry.coin)}
          </div>
        </div>
      `).join("");
    }

    // Render top 3
    if (top3) {
      const top = getTop3(state.category);
      top3.innerHTML = top.map((entry, index) => `
        <div class="leaderboard-top-card">
          <div>#${index + 1}</div>
          <div>${escapeHTML(entry.user)}</div>
          <div>${escapeHTML(entry.score)} ${escapeHTML(entry.coin)}</div>
        </div>
      `).join("");
    }
  }

  /* ========================================================================
     05. SOCKET BINDINGS
  ======================================================================== */

  function bindSocket() {
    if (!window.BXSocket) return;

    BXSocket.on("leaderboard:update", payload => {
      addPlayer(payload);
    });
  }

  /* ========================================================================
     06. EVENT BINDINGS
  ======================================================================== */

  function bindEvents() {
    window.addEventListener("bx:casino-win", event => {
      addPlayer({
        category: "casino",
        user: event.detail?.user || "guest",
        score: event.detail?.amount || 0,
        coin: "BX"
      });
    });

    window.addEventListener("bx:mining-claim", event => {
      addPlayer({
        category: "mining",
        user: event.detail?.user || "guest",
        score: event.detail?.amount || 0,
        coin: event.detail?.coin || "BX"
      });
    });

    window.addEventListener("bx:vip-upgrade", event => {
      addPlayer({
        category: "vip",
        user: event.detail?.user || "guest",
        score: event.detail?.level || 0,
        coin: "VIP"
      });
    });

    window.addEventListener("bx:referral-success", event => {
      addPlayer({
        category: "referral",
        user: event.detail?.user || "guest",
        score: 1,
        coin: "REF"
      });
    });
  }

  /* ========================================================================
     07. MOCK DATA (Development Only)
  ======================================================================== */

  let mockInterval = null;

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    mockInterval = setInterval(() => {
      const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
      addPlayer({
        category,
        user: `player${Math.floor(Math.random() * 9999)}`,
        score: Math.floor(Math.random() * 10000),
        vip: `VIP${Math.floor(Math.random() * 10)}`,
        coin: Math.random() > 0.5 ? "BX" : "XBC"
      });
    }, 5000);
  }

  /* ========================================================================
     08. BUTTON BINDINGS
  ======================================================================== */

  function bindButtons() {
    document.querySelectorAll("[data-leaderboard]").forEach(btn => {
      btn.addEventListener("click", () => {
        setCategory(btn.dataset.leaderboard);
      });
    });
  }

  /* ========================================================================
     09. SUBSCRIPTION
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  /* ========================================================================
     10. STATE GETTER
  ======================================================================== */

  function getState() {
    return {
      ...state,
      boards
    };
  }

  /* ========================================================================
     11. INITIALIZATION
  ======================================================================== */

  function init() {
    bindSocket();
    bindEvents();
    bindButtons();
    startMock();
    emit();
    console.log("🏆 BLOXIO LEADERBOARD READY");
  }

  /* ========================================================================
     12. EXPORTS
  ======================================================================== */

  return {
    init,
    addPlayer,
    setCategory,
    getTop3,
    subscribe,
    getState
  };
})();

/* ========================================================================
   13. AUTO INIT
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXLeaderboard.init(), { once: true });
} else {
  BXLeaderboard.init();
}
