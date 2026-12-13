/* =========================================================
   BLOXIO TOURNAMENT ENGINE — V4 (Refactored & Enhanced)
   File: public/bx/tournament.js
   BX + XBC
========================================================= */

window.BXTournament = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const TYPES = ["casino", "mining", "referral", "vip"];
  const COINS = ["BX", "XBC"];

  const listeners = new Set();
  const tournaments = [];

  const state = {
    active: null,
    total: 0,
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
    return "tournament-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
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
        console.error("[TOURNAMENT_ENGINE]", error);
      }
    });
    render();
  }

  /* ========================================================================
     03. CORE ACTIONS
  ======================================================================== */

  function create({
    name,
    type = "casino",
    coin = "BX",
    prize = 1000,
    maxPlayers = 100,
    duration = 86400
  }) {
    if (!TYPES.includes(type)) return false;
    if (!COINS.includes(coin)) return false;

    const tournament = {
      id: uuid(),
      name: name || `${coin} Tournament`,
      type,
      coin,
      prize: Number(prize),
      players: 0,
      maxPlayers,
      status: "active",
      createdAt: Date.now(),
      endsAt: Date.now() + duration * 1000,
      leaderboard: [],
      winner: null
    };

    tournaments.unshift(tournament);
    state.total = tournaments.length;

    if (!state.active) {
      state.active = tournament.id;
    }

    emit();

    // Notify via socket
    if (window.BXSocket) {
      BXSocket.emit("tournament:create", tournament);
    }

    // Notify via notifications
    if (window.BXNotifications) {
      window.BXNotifications.success(
        "Tournament Started",
        `${tournament.name} has started`
      );
    }

    return tournament;
  }

  function join(id, user) {
    const tournament = find(id);
    if (!tournament) return false;
    if (tournament.status !== "active") return false;
    if (tournament.players >= tournament.maxPlayers) return false;

    tournament.players++;
    emit();

    if (window.BXSocket) {
      BXSocket.emit("tournament:join", { id, user });
    }

    if (window.BXNotifications) {
      window.BXNotifications.info(
        "Tournament Joined",
        `${user} joined ${tournament.name}`
      );
    }

    return true;
  }

  function addScore(id, user, score) {
    const tournament = find(id);
    if (!tournament) return false;

    const existing = tournament.leaderboard.find(entry => entry.user === user);

    if (existing) {
      existing.score += Number(score);
    } else {
      tournament.leaderboard.push({ user, score: Number(score) });
    }

    tournament.leaderboard.sort((a, b) => b.score - a.score);
    tournament.leaderboard = tournament.leaderboard.slice(0, 100);

    emit();
    return true;
  }

  function finish(id) {
    const tournament = find(id);
    if (!tournament) return false;
    if (tournament.status === "ended") return false;

    tournament.status = "ended";
    tournament.winner = tournament.leaderboard[0] || null;

    emit();

    if (window.BXSocket) {
      BXSocket.emit("tournament:end", { id, winner: tournament.winner });
    }

    if (window.BXNotifications && tournament.winner) {
      window.BXNotifications.success(
        "Tournament Ended",
        `${tournament.winner.user} won ${tournament.prize} ${tournament.coin}`
      );
    }

    return true;
  }

  function find(id) {
    return tournaments.find(item => item.id === id);
  }

  /* ========================================================================
     04. AUTO END TIMER
  ======================================================================== */

  let timerId = null;

  function scheduleTimer() {
    if (timerId) clearTimeout(timerId);

    const now = Date.now();
    let nextEnd = Infinity;

    tournaments.forEach(t => {
      if (t.status === "active" && t.endsAt > now && t.endsAt < nextEnd) {
        nextEnd = t.endsAt;
      }
    });

    if (nextEnd === Infinity) return;

    const delay = Math.max(0, nextEnd - now);
    timerId = setTimeout(() => {
      const currentNow = Date.now();
      tournaments.forEach(t => {
        if (t.status === "active" && currentNow >= t.endsAt) {
          finish(t.id);
        }
      });
      scheduleTimer();
    }, delay);
  }

  /* ========================================================================
     05. RENDERING
  ======================================================================== */

  function render() {
    const list = document.getElementById("casinoTournamentList");
    if (!list) return;

    list.innerHTML = tournaments
      .slice(0, 20)
      .map(item => {
        const left = Math.max(0, Math.floor((item.endsAt - Date.now()) / 1000));
        return `
          <div class="tournament-card">
            <div class="tournament-head">
              <strong>${escapeHTML(item.name)}</strong>
              <span>${escapeHTML(item.coin)}</span>
            </div>
            <div class="tournament-body">
              <div>Type: ${escapeHTML(item.type)}</div>
              <div>Prize: ${escapeHTML(item.prize)} ${escapeHTML(item.coin)}</div>
              <div>Players: ${escapeHTML(item.players)}/${escapeHTML(item.maxPlayers)}</div>
              <div>Time: ${left}s</div>
              <div>Status: ${escapeHTML(item.status)}</div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ========================================================================
     06. SOCKET BINDINGS
  ======================================================================== */

  function bindSocket() {
    if (!window.BXSocket) return;

    BXSocket.on("tournament:create", payload => {
      if (find(payload.id)) return;
      tournaments.unshift(payload);
      emit();
      scheduleTimer();
    });

    BXSocket.on("tournament:join", payload => {
      const tournament = find(payload.id);
      if (!tournament) return;
      tournament.players++;
      emit();
    });

    BXSocket.on("tournament:end", payload => {
      const tournament = find(payload.id);
      if (!tournament) return;
      tournament.status = "ended";
      tournament.winner = payload.winner;
      emit();
    });
  }

  /* ========================================================================
     07. SUBSCRIPTION
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  /* ========================================================================
     08. STATE GETTER
  ======================================================================== */

  function getState() {
    return {
      ...state,
      tournaments: [...tournaments]
    };
  }

  /* ========================================================================
     09. MOCK DATA (Development Only)
  ======================================================================== */

  let mockInterval = null;

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    // Create a sample tournament if none exist
    if (tournaments.length === 0) {
      create({
        name: "Weekly Casino Championship",
        type: "casino",
        coin: "BX",
        prize: 5000,
        maxPlayers: 100,
        duration: 86400 * 7
      });
    }

    // Periodically add mock players
    mockInterval = setInterval(() => {
      const activeTournaments = tournaments.filter(t => t.status === "active");
      if (activeTournaments.length === 0) return;

      const tournament = activeTournaments[Math.floor(Math.random() * activeTournaments.length)];
      const user = `player${Math.floor(Math.random() * 9999)}`;

      join(tournament.id, user);
      addScore(tournament.id, user, Math.floor(Math.random() * 1000));
    }, 10000); // Every 10 seconds
  }

  function stopMock() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  /* ========================================================================
     10. INITIALIZATION
  ======================================================================== */

  function init() {
    bindSocket();
    scheduleTimer();
    startMock();
    emit();
    console.log("🏆 BLOXIO TOURNAMENT V4 READY");
  }

  /* ========================================================================
     11. EXPORTS
  ======================================================================== */

  return {
    init,
    create,
    join,
    addScore,
    finish,
    find,
    subscribe,
    getState,
    stopMock
  };
})();

/* ========================================================================
   12. AUTO INIT
   ======================================================================== */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXTournament.init(), { once: true });
} else {
  BXTournament.init();
}
