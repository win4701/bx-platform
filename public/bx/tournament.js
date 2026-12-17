/* =========================================================
   BLOXIO TOURNAMENT ENGINE — V6 (Profile, Casino, Airdrop + EUBX & STR)
   File: public/bx/tournament.js
========================================================= */

window.BXTournament = (function () {
  "use strict";

  /* ========================================================================
     01. CONSTANTS
  ======================================================================== */

  const TYPES = ["casino", "mining", "referral", "vip", "reward"];
  const COINS = ["BX", "XBC", "EUBX", "STR"];
  const STORAGE_KEY = "bx_tournament_v6";

  const listeners = new Set();
  let tournaments = [];

  const state = {
    active: null,
    total: 0,
    updatedAt: 0
  };

  let timerId = null;
  let tickIntervalId = null;
  let mockInterval = null;
  let initialized = false;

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
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function getCurrentUserName() {
    const user =
      window.BX_AUTH?.user ||
      window.BX_STATE?.user ||
      window.CURRENT_USER ||
      window.WALLET?.user ||
      null;

    if (typeof user === "string" && user.trim()) return user.trim();
    if (user && (user.username || user.name || user.email || user.id)) {
      return String(user.username || user.name || user.email || user.id).trim();
    }
    return "Player";
  }

  function formatRemaining(endsAt) {
    const sec = Math.max(0, Math.floor((Number(endsAt || 0) - Date.now()) / 1000));
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const remSec = sec % 60;

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    if (mins > 0) return `${mins}m ${remSec}s`;
    return `${remSec}s`;
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          active: state.active,
          tournaments: tournaments.slice(0, 30)
        })
      );
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.tournaments) && parsed.tournaments.length > 0) {
        tournaments = parsed.tournaments;
        state.active = parsed.active || tournaments[0].id;
        state.total = tournaments.length;
      }
    } catch (_) {}
  }

  function emit(shouldSave = true) {
    state.updatedAt = Date.now();
    state.total = tournaments.length;
    if (shouldSave) saveState();

    listeners.forEach((callback) => {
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
    coin = "EUBX",
    prize = 1000,
    maxPlayers = 100,
    duration = 86400
  } = {}) {
    if (!TYPES.includes(type)) return false;
    const normalizedCoin = COINS.includes(coin) ? coin : "EUBX";

    const tournament = {
      id: uuid(),
      name: name || `${normalizedCoin} Tournament`,
      type,
      coin: normalizedCoin,
      prize: Number(prize) || 0,
      players: 0,
      joinedUsers: [],
      maxPlayers: Number(maxPlayers) || 100,
      status: "active",
      createdAt: Date.now(),
      endsAt: Date.now() + Number(duration || 86400) * 1000,
      leaderboard: [],
      winner: null
    };

    tournaments.unshift(tournament);
    if (!state.active) {
      state.active = tournament.id;
    }

    scheduleTimer();
    emit(true);

    if (window.BXSocket && typeof window.BXSocket.emit === "function") {
      window.BXSocket.emit("tournament:create", tournament);
    }

    if (window.BXNotifications) {
      window.BXNotifications.success("Tournament Started", `${tournament.name} has started`);
    }

    return tournament;
  }

  function join(id, user = getCurrentUserName()) {
    const tournament = find(id);
    if (!tournament) return false;
    if (tournament.status !== "active") return false;
    if (tournament.players >= tournament.maxPlayers) return false;

    const playerName = String(user || "Player").trim() || "Player";
    if (!Array.isArray(tournament.joinedUsers)) {
      tournament.joinedUsers = [];
    }

    const alreadyJoined = tournament.joinedUsers.includes(playerName);
    if (!alreadyJoined) {
      tournament.joinedUsers.push(playerName);
      tournament.players++;
      if (!tournament.leaderboard.some((entry) => entry.user === playerName)) {
        tournament.leaderboard.push({ user: playerName, score: 0 });
      }
      emit(true);

      if (window.BXSocket && typeof window.BXSocket.emit === "function") {
        window.BXSocket.emit("tournament:join", { id, user: playerName });
      }

      if (window.BXNotifications) {
        window.BXNotifications.info("Tournament Joined", `${playerName} joined ${tournament.name}`);
      }
    }

    return true;
  }

  function addScore(id, user = getCurrentUserName(), score = 100) {
    const tournament = find(id);
    if (!tournament) return false;

    const playerName = String(user || "Player").trim() || "Player";
    const points = Number(score) || 0;
    const existing = tournament.leaderboard.find((entry) => entry.user === playerName);

    if (existing) {
      existing.score += points;
    } else {
      tournament.leaderboard.push({ user: playerName, score: points });
      if (!Array.isArray(tournament.joinedUsers)) tournament.joinedUsers = [];
      if (!tournament.joinedUsers.includes(playerName)) {
        tournament.joinedUsers.push(playerName);
        tournament.players = Math.min(tournament.maxPlayers, tournament.players + 1);
      }
    }

    tournament.leaderboard.sort((a, b) => b.score - a.score);
    tournament.leaderboard = tournament.leaderboard.slice(0, 100);

    emit(true);
    return true;
  }

  function finish(id) {
    const tournament = find(id);
    if (!tournament) return false;
    if (tournament.status === "ended") return false;

    tournament.status = "ended";
    tournament.winner = tournament.leaderboard[0] || null;

    emit(true);

    if (window.BXSocket && typeof window.BXSocket.emit === "function") {
      window.BXSocket.emit("tournament:end", { id, winner: tournament.winner });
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
    return tournaments.find((item) => item.id === id);
  }

  /* ========================================================================
     04. AUTO END TIMER & LIVE COUNTDOWN
  ======================================================================== */

  function scheduleTimer() {
    if (timerId) clearTimeout(timerId);

    const now = Date.now();
    let nextEnd = Infinity;

    tournaments.forEach((t) => {
      if (t.status === "active" && t.endsAt > now && t.endsAt < nextEnd) {
        nextEnd = t.endsAt;
      }
    });

    if (nextEnd === Infinity) return;

    const delay = Math.max(0, nextEnd - now);
    timerId = setTimeout(() => {
      const currentNow = Date.now();
      tournaments.forEach((t) => {
        if (t.status === "active" && currentNow >= t.endsAt) {
          finish(t.id);
        }
      });
      scheduleTimer();
    }, delay);
  }

  function startCountdownTick() {
    if (tickIntervalId) clearInterval(tickIntervalId);
    tickIntervalId = setInterval(() => {
      const now = Date.now();
      let changed = false;
      tournaments.forEach((t) => {
        if (t.status === "active" && now >= t.endsAt) {
          t.status = "ended";
          t.winner = t.leaderboard[0] || null;
          changed = true;
        }
      });
      if (changed) {
        emit(true);
      } else {
        render();
      }
    }, 1000);
  }

  /* ========================================================================
     05. RENDERING (CASINO, AIRDROP & PROFILE)
  ======================================================================== */

  function renderCardsInto(container) {
    if (!container) return;

    const currentUser = getCurrentUserName();
    container.innerHTML = tournaments
      .slice(0, 20)
      .map((item) => {
        const isJoined = Array.isArray(item.joinedUsers) && item.joinedUsers.includes(currentUser);
        const isEnded = item.status === "ended";
        const isFull = item.players >= item.maxPlayers;
        const disabled = isEnded || isJoined || isFull;
        const btnLabel = isEnded ? "Ended" : isJoined ? "Joined" : isFull ? "Full" : "Join";

        return `
          <div class="tournament-card ${isEnded ? "is-ended" : "is-active"}" data-tournament-id="${escapeHTML(item.id)}">
            <div class="tournament-head">
              <strong>${escapeHTML(item.name)}</strong>
              <span>${escapeHTML(item.coin)}</span>
            </div>
            <div class="tournament-body">
              <div>Type: ${escapeHTML(item.type)}</div>
              <div>Prize: ${escapeHTML(item.prize)} ${escapeHTML(item.coin)}</div>
              <div>Players: ${escapeHTML(item.players)}/${escapeHTML(item.maxPlayers)}</div>
              <div>Time: ${escapeHTML(formatRemaining(item.endsAt))}</div>
              <div>Status: ${escapeHTML(item.status)}</div>
            </div>
            <div class="tournament-actions">
              <button type="button" class="btn tournament-join-btn" data-join-tournament="${escapeHTML(item.id)}" ${disabled ? "disabled" : ""}>
                ${btnLabel}
              </button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function render() {
    const containers = [
      document.getElementById("casinoTournamentList"),
      document.getElementById("airdropTournamentList"),
      document.getElementById("profileTournamentList"),
      document.getElementById("tournamentList")
    ].filter(Boolean);

    containers.forEach((el) => renderCardsInto(el));

    const activeCount = tournaments.filter((t) => t.status === "active").length;
    const joinedCount = tournaments.filter(
      (t) => Array.isArray(t.joinedUsers) && t.joinedUsers.includes(getCurrentUserName())
    ).length;

    const countEls = [
      document.getElementById("activeTournamentsCount"),
      document.getElementById("profileTournamentsCount")
    ].filter(Boolean);
    countEls.forEach((el) => {
      el.textContent = String(activeCount);
    });

    const joinedEls = [
      document.getElementById("joinedTournamentsCount"),
      document.getElementById("profileJoinedTournaments")
    ].filter(Boolean);
    joinedEls.forEach((el) => {
      el.textContent = String(joinedCount);
    });
  }

  /* ========================================================================
     06. SOCKET & DOM BINDINGS
  ======================================================================== */

  function bindSocket() {
    if (!window.BXSocket || typeof window.BXSocket.on !== "function") return;

    window.BXSocket.on("tournament:create", (payload) => {
      if (!payload || find(payload.id)) return;
      tournaments.unshift(payload);
      scheduleTimer();
      emit(true);
    });

    window.BXSocket.on("tournament:join", (payload) => {
      const tournament = find(payload?.id);
      if (!tournament) return;
      if (!Array.isArray(tournament.joinedUsers)) tournament.joinedUsers = [];
      if (payload.user && !tournament.joinedUsers.includes(payload.user)) {
        tournament.joinedUsers.push(payload.user);
      }
      tournament.players = Math.min(tournament.maxPlayers, tournament.players + 1);
      emit(true);
    });

    window.BXSocket.on("tournament:end", (payload) => {
      const tournament = find(payload?.id);
      if (!tournament) return;
      tournament.status = "ended";
      tournament.winner = payload.winner || null;
      emit(true);
    });
  }

  function bindDOM() {
    document.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-join-tournament]");
      if (!btn || btn.disabled) return;
      const id = btn.getAttribute("data-join-tournament");
      if (id) {
        join(id, getCurrentUserName());
      }
    });
  }

  /* ========================================================================
     07. SUBSCRIPTION & STATE
  ======================================================================== */

  function subscribe(callback) {
    listeners.add(callback);
    callback(getState());
    return () => {
      listeners.delete(callback);
    };
  }

  function getState() {
    return {
      ...state,
      tournaments: [...tournaments]
    };
  }

  /* ========================================================================
     08. MOCK DATA (Development Only)
  ======================================================================== */

  function startMock() {
    if (window.BXSocket) return;
    if (mockInterval) clearInterval(mockInterval);

    if (tournaments.length === 0) {
      create({
        name: "Weekly Casino Championship",
        type: "casino",
        coin: "EUBX",
        prize: 5000,
        maxPlayers: 100,
        duration: 86400 * 7
      });
      create({
        name: "STR Arena Challenge",
        type: "casino",
        coin: "STR",
        prize: 2500,
        maxPlayers: 100,
        duration: 86400 * 5
      });
    }

    mockInterval = setInterval(() => {
      const activeTournaments = tournaments.filter((t) => t.status === "active");
      if (activeTournaments.length === 0) return;

      const tournament = activeTournaments[Math.floor(Math.random() * activeTournaments.length)];
      const user = `player${Math.floor(Math.random() * 9999)}`;

      join(tournament.id, user);
      addScore(tournament.id, user, Math.floor(Math.random() * 1000));
    }, 10000);
  }

  function stopMock() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  /* ========================================================================
     09. INITIALIZATION & EXPORTS
  ======================================================================== */

  function init() {
    if (initialized) {
      render();
      return;
    }
    initialized = true;

    loadState();
    bindSocket();
    bindDOM();
    scheduleTimer();
    startCountdownTick();
    startMock();
    emit(true);
    console.log("🏆 BLOXIO TOURNAMENT V6 READY");
  }

  return {
    init,
    create,
    join,
    addScore,
    finish,
    find,
    render,
    subscribe,
    getState,
    stopMock
  };
})();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => BXTournament.init(), { once: true });
} else {
  BXTournament.init();
}
