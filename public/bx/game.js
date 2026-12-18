/* =========================================================
   BLOXIO GAME ARENA — V3.2 (BC.Game Aligned)
   File: /bx/game.js
   ========================================================= */

(function (window, document) {
  "use strict";

  /* ========================================================================
     01. ICON ADAPTER
     ======================================================================== */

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

  /* ========================================================================
     02. CONSTANTS & HELPERS
     ======================================================================== */

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const FALLBACK_COINS = [
    { code: "BX", name: "Bloxio", min: 0.1, max: 1000 },
    { code: "XBC", name: "Bloxio Casino", min: 10, max: 500000 },
    { code: "STR", name: "STR", min: 1, max: 100000 },
    { code: "EUBX", name: "Euro Bloxio", min: 0.2, max: 5000 },
    { code: "DOGE", name: "Dogecoin", min: 1, max: 100000 },
    { code: "SHIB", name: "Shiba Inu", min: 1, max: 100000 },
    { code: "PEPE", name: "Pepe", min: 1, max: 100000 },
    { code: "XUSD", name: "XUSD", min: 1, max: 50000 }
  ];

  const RAW_COINS = Array.isArray(window.CASINO_COINS)
    ? window.CASINO_COINS
    : (window.BLOXIO_CASINO_DATA && Array.isArray(window.BLOXIO_CASINO_DATA.CASINO_COINS)
        ? window.BLOXIO_CASINO_DATA.CASINO_COINS
        : FALLBACK_COINS.map(x => x.code));

  const CASINO_COINS = [...new Set([
    ...RAW_COINS.map(item => String(typeof item === "string" ? item : item?.code || "").trim().toUpperCase()).filter(Boolean),
    "DOGE"
  ])];

  const MIN_BETS_BY_CURRENCY = {
    BX: 0.1,
    EUBX: 0.2,
    XBC: 10,
    STR: 1,
    DOGE: 1,
    SHIB: 1,
    PEPE: 1,
    XUSD: 1,
    ...(window.MIN_BETS || (window.BLOXIO_CASINO_DATA && window.BLOXIO_CASINO_DATA.MIN_BETS) || {})
  };

  const MAX_BETS_BY_CURRENCY = {
    BX: 1000,
    EUBX: 5000,
    XBC: 500000,
    STR: 100000,
    DOGE: 100000,
    SHIB: 100000,
    PEPE: 100000,
    XUSD: 50000,
    ...(window.MAX_BETS || (window.BLOXIO_CASINO_DATA && window.BLOXIO_CASINO_DATA.MAX_BETS) || {})
  };

  const GAME_ASSETS = CASINO_COINS
    .slice(0, 8)
    .map(code => {
      const fallback = FALLBACK_COINS.find(x => x.code === code) || { code, name: code, min: null, max: null };
      const minimum = Number(MIN_BETS_BY_CURRENCY[code] ?? fallback.min);
      const maximum = Number(MAX_BETS_BY_CURRENCY[code] ?? fallback.max);
      return {
        ...fallback,
        code,
        min: Number.isFinite(minimum) && minimum > 0 ? minimum : null,
        max: Number.isFinite(maximum) && maximum > 0 ? maximum : null,
        enabled: Number.isFinite(minimum) && minimum > 0
      };
    });

  const minBetFor = code => {
    const sharedMinimum = Number(MIN_BETS_BY_CURRENCY[code]);
    return Number.isFinite(sharedMinimum) && sharedMinimum > 0 ? sharedMinimum : 0;
  };

  const maxBetFor = code => {
    const sharedMaximum = Number(MAX_BETS_BY_CURRENCY[code]);
    return Number.isFinite(sharedMaximum) && sharedMaximum > 0 ? sharedMaximum : null;
  };

  const ACTIVE_HANDLERS = new Set(["crash", "mines", "plinko", "wheel", "dice", "coinflip", "limbo", "hilo"]);
  const ENGINE_METHODS = {
    mines: "play", plinko: "drop", wheel: "spin", dice: "roll",
    coinflip: "flip", limbo: "roll", hilo: "draw"
  };

  /* ========================================================================
     03. EXTERNAL DEPENDENCIES
     ======================================================================== */

  const Registry = window.Registry || (window.BLOXIO_CASINO && window.BLOXIO_CASINO.Registry);
  const BetEngine = window.BetEngine || (window.BLOXIO_CASINO && window.BLOXIO_CASINO.BetEngine);
  const Currency = window.Currency || (window.BLOXIO_CASINO && window.BLOXIO_CASINO.Currency);
  const CasinoAPI = window.CasinoAPI || (window.BLOXIO_CASINO && window.BLOXIO_CASINO.CasinoAPI);
  const GameFactory = window.GameFactory || (window.BLOXIO_CASINO && window.BLOXIO_CASINO.GameFactory);

  const createBloxioChartEngine = window.createBloxioChartEngine ||
    (window.BloxioCharts && window.BloxioCharts.createBloxioChartEngine);
  const CHART_ENGINE = typeof createBloxioChartEngine === "function" ? createBloxioChartEngine() : null;

  let activeGameId = null;
  let activeCurrency = "BX";
  let activeStream = null;

  /* ========================================================================
     04. FALLBACK GAMES
     ======================================================================== */

  const FALLBACK_GAMES = [
    ["crash", "Crash", "original"], ["mines", "Mines", "original"], ["plinko", "Plinko", "original"],
    ["tower-rush", "Tower Rush", "arcade"], ["chicken-road", "Chicken Road", "arcade"],
    ["dice", "Dice", "original"], ["limbo", "Limbo", "original"], ["roulette", "Roulette", "roulette"],
    ["wheel", "Wheel", "original"], ["keno", "Keno", "original"], ["hilo", "HiLo", "card"],
    ["blackjack", "Blackjack", "card"], ["baccarat", "Baccarat", "card"], ["coinflip", "Coin Flip", "original"],
    ["airboss", "Air Boss", "arcade"], ["birds-party", "Birds Party", "arcade"],
    ["bananafarm", "Banana Farm", "slot"], ["fruitparty", "Fruit Party", "slot"]
  ].map(([id, name, category]) => ({
    id, name, category, provider: "BLOXIO Casino", status: "active",
    image: `/assets/images/casino/${id}.webp`
  }));

  /* ========================================================================
     05. GAME FIELDS
     ======================================================================== */

  const GAME_FIELDS = {
    crash: [{ id: "autoCashout", label: "Auto cashout", type: "number", min: 1.01, max: 1000, step: .01, value: 2 }],
    mines: [{ id: "mines", label: "Number of mines", type: "select", value: "3", options: [1, 2, 3, 5, 8, 10, 12, 15, 20, 24].map(n => [String(n), String(n)]) }],
    plinko: [
      { id: "rows", label: "Rows", type: "select", value: "16", options: [8, 12, 16].map(n => [String(n), String(n)]) },
      { id: "risk", label: "Risk", type: "select", value: "medium", options: [["low", "Low"], ["medium", "Medium"], ["high", "High"]] }
    ],
    "tower-rush": [{ id: "difficulty", label: "Difficulty", type: "select", value: "normal", options: [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]] }],
    "chicken-road": [{ id: "steps", label: "Target steps", type: "number", min: 1, max: 20, step: 1, value: 5 }],
    dice: [{ id: "target", label: "Win chance", type: "number", min: .01, max: 99.99, step: .01, value: 50 }],
    limbo: [{ id: "targetMultiplier", label: "Target multiplier", type: "number", min: 1.01, max: 1000, step: .01, value: 2 }],
    roulette: [{ id: "rouletteBet", label: "Bet color / range", type: "select", value: "red", options: [["red", "Red"], ["black", "Black"], ["green", "Green / 0"], ["odd", "Odd"], ["even", "Even"], ["low", "1–18"], ["high", "19–36"]] }],
    wheel: [{ id: "risk", label: "Risk", type: "select", value: "medium", options: [["low", "Low"], ["medium", "Medium"], ["high", "High"]] }],
    keno: [{ id: "spots", label: "Selected spots", type: "number", min: 1, max: 10, step: 1, value: 5 }],
    hilo: [{ id: "guess", label: "Next card", type: "select", value: "higher", options: [["higher", "Higher"], ["lower", "Lower"]] }],
    blackjack: [{ id: "action", label: "Action", type: "select", value: "deal", options: [["deal", "Deal"], ["insurance", "Insurance"]] }],
    baccarat: [{ id: "betOn", label: "Bet on", type: "select", value: "player", options: [["player", "Player"], ["banker", "Banker"], ["tie", "Tie"]] }],
    coinflip: [{ id: "side", label: "Choose side", type: "select", value: "heads", options: [["heads", "Heads"], ["tails", "Tails"]] }],
    airboss: [{ id: "risk", label: "Risk", type: "select", value: "standard", options: [["low", "Low"], ["standard", "Standard"], ["high", "High"]] }],
    "birds-party": [{ id: "volatility", label: "Volatility", type: "select", value: "medium", options: [["low", "Low"], ["medium", "Medium"], ["high", "High"]] }],
    bananafarm: [{ id: "lines", label: "Active lines", type: "number", min: 1, max: 25, step: 1, value: 10 }],
    fruitparty: [{ id: "lines", label: "Active lines", type: "number", min: 1, max: 25, step: 1, value: 10 }]
  };

  const fieldMarkup = field => field.type === "select"
    ? `<label class="bxg-label" for="bxg-${field.id}">${esc(field.label)}</label><select class="bxg-control" id="bxg-${field.id}" name="${esc(field.id)}">${field.options.map(([v, l]) => `<option value="${esc(v)}" ${v === field.value ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`
    : `<label class="bxg-label" for="bxg-${field.id}">${esc(field.label)}</label><input class="bxg-control" id="bxg-${field.id}" name="${esc(field.id)}" type="number" min="${esc(field.min)}" max="${esc(field.max)}" step="${esc(field.step)}" value="${esc(field.value)}" required>`;

  /* ========================================================================
     06. GAME RESOLUTION
     ======================================================================== */

  function canonicalGameId(value) {
    const id = String(value || "").trim().toLowerCase();
    const aliases = { "hi-lo": "hilo", "coin-flip": "coinflip", "tower_rush": "tower-rush" };
    return aliases[id] || id;
  }

  function resolveGame() {
    const params = new URLSearchParams(window.location.search || "");
    let requested = params.get("game") || params.get("id");
    if (!requested) {
      try { requested = sessionStorage.getItem("bloxio:selected-game"); } catch (_) {}
    }
    if (!requested) return null;
    const id = canonicalGameId(requested);
    let registered = null;
    try {
      if (Registry && typeof Registry.get === "function") registered = Registry.get(id);
    } catch (error) {
      console.warn("[BLOXIO GAME] Registry lookup failed.", error);
    }
    return registered || FALLBACK_GAMES.find(game => game.id === id) || null;
  }

  function gameArtwork(game) {
    return game.image || (BLOXIO_ICON.game(game.id || game.name, "/assets/images/casino/roulette.webp"));
  }

  function parseResult(value) {
    if (value && typeof value === "object") return value;
    if (typeof value !== "string") return value ?? null;
    try { return JSON.parse(value); } catch (_) { return value; }
  }

  function chartResultFor(gameId, row) {
    const raw = parseResult(row.result);
    const obj = raw && typeof raw === "object" ? raw : null;
    switch (gameId) {
      case "crash":
      case "limbo": {
        const multiplier = Number(row.multiplier ?? obj?.multiplier ?? obj?.value);
        return Number.isFinite(multiplier) && multiplier > 0 ? { multiplier } : null;
      }
      case "dice": {
        const value = Number(obj?.value ?? obj?.roll ?? raw);
        return Number.isFinite(value) ? { value } : null;
      }
      case "coinflip": {
        const outcome = obj?.outcome ?? obj?.side ?? obj?.result ?? raw;
        return outcome == null || outcome === "" ? null : { outcome: String(outcome).toLowerCase() };
      }
      case "mines": {
        const events = obj?.events ?? obj?.cells;
        return Array.isArray(events) && events.length ? { events } : null;
      }
      case "plinko": {
        const slot = obj?.slot ?? obj?.index;
        return slot == null ? null : { slot: Number.isFinite(Number(slot)) ? Number(slot) : slot };
      }
      case "wheel": {
        const segmentId = obj?.segmentId ?? obj?.id ?? obj?.segment;
        return segmentId == null ? null : { segmentId };
      }
      case "hilo": {
        const rank = obj?.rank ?? obj?.value;
        return rank == null ? null : { rank: Number(rank) };
      }
      default:
        return obj || (raw == null ? null : raw);
    }
  }

  /* ========================================================================
     07. DEMO CHART
     ======================================================================== */

  let demoFrame = 0;
  let demoRunning = false;
  let demoLastFrame = 0;
  let demoFrames = 0;
  let demoFps = 0;

  function stopDemoChart() {
    demoRunning = false;
    if (demoFrame) cancelAnimationFrame(demoFrame);
    demoFrame = 0;
  }

  function drawDemoChart(timestamp) {
    if (!demoRunning) return;
    const canvas = $("bxGameChartCanvas");
    const status = $("bxGameChartStatus");
    const count = $("bxGameRoundCount");
    const empty = $("bxGameChartEmpty");
    const button = $("bxGameDemoToggle");
    if (!canvas) return stopDemoChart();

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (status) status.textContent = "Canvas 2D is unavailable in this browser";
      return stopDemoChart();
    }

    const started = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#071B17";
    ctx.fillRect(0, 0, width, height);

    const pad = { left: 42, right: 16, top: 18, bottom: 28 };
    const plotW = Math.max(1, width - pad.left - pad.right);
    const plotH = Math.max(1, height - pad.top - pad.bottom);
    ctx.strokeStyle = "rgba(0,230,160,.14)";
    ctx.lineWidth = 1;
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillStyle = "#8DA79D";
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (plotH * i / 4);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke();
      ctx.fillText((3 - i * .5).toFixed(1) + "x", 7, y + 3);
    }

    const points = 90;
    const phase = timestamp / 1700;
    const values = Array.from({ length: points }, (_, i) =>
      1.65 + Math.sin(i * .19 + phase) * .48 + Math.sin(i * .047 + phase * .43) * .36 + Math.cos(i * .51) * .08
    );
    const min = .5, max = 3.2;
    const xy = values.map((v, i) => ({
      x: pad.left + plotW * i / (points - 1),
      y: pad.top + plotH * (1 - (v - min) / (max - min))
    }));

    ctx.beginPath();
    xy.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.lineTo(xy[xy.length - 1].x, height - pad.bottom);
    ctx.lineTo(xy[0].x, height - pad.bottom);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, pad.top, 0, height - pad.bottom);
    gradient.addColorStop(0, "rgba(0,230,160,.28)");
    gradient.addColorStop(1, "rgba(0,230,160,0)");
    ctx.fillStyle = gradient; ctx.fill();

    ctx.beginPath();
    xy.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.strokeStyle = "#00E6A0"; ctx.lineWidth = 2; ctx.stroke();

    const latest = xy[xy.length - 1];
    ctx.beginPath(); ctx.arc(latest.x, latest.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#D4AF37"; ctx.fill();

    demoFrames++;
    if (timestamp - demoLastFrame >= 1000) {
      demoFps = Math.round(demoFrames * 1000 / Math.max(1, timestamp - demoLastFrame));
      demoFrames = 0;
      demoLastFrame = timestamp;
    }
    const renderMs = performance.now() - started;
    if (status) status.textContent = `DEMO · SYNTHETIC DATA · ${demoFps || 0} FPS · ${renderMs.toFixed(2)} ms/frame`;
    if (count) count.textContent = `${points} generated points · not server results`;
    if (empty) empty.hidden = true;
    if (button) {
      button.textContent = "Stop demo";
      button.setAttribute("aria-pressed", "true");
    }
    demoFrame = requestAnimationFrame(drawDemoChart);
  }

  function toggleDemoChart(gameId, currency = activeCurrency) {
    if (demoRunning) {
      stopDemoChart();
      const button = $("bxGameDemoToggle");
      const status = $("bxGameChartStatus");
      if (button) { button.textContent = "Run demo"; button.setAttribute("aria-pressed", "false"); }
      if (status) status.textContent = "Demo stopped · synthetic data was not saved";
      if (gameId) loadVerifiedHistory(gameId, currency);
      return;
    }
    if (CHART_ENGINE && gameId && typeof CHART_ENGINE.unmount === "function") {
      CHART_ENGINE.unmount(gameId);
    }
    demoRunning = true;
    demoLastFrame = 0;
    demoFrames = 0;
    demoFps = 0;
    const canvas = $("bxGameChartCanvas");
    if (canvas) canvas.hidden = false;
    demoFrame = requestAnimationFrame(drawDemoChart);
  }

  function connectLiveChartStream(gameId, currency) {
    const streamUrl = window.BLOXIO_CHART_WS_URL ||
      (window.BLOXIO_CASINO_DATA && window.BLOXIO_CASINO_DATA.CHART_WS_URL) ||
      null;
    if (!streamUrl || !CHART_ENGINE) return;

    const currencies = GAME_ASSETS.filter(a => a.enabled).map(a => a.code);
    if (activeStream && typeof activeStream.subscribe === "function") {
      activeStream.subscribe({ games: [gameId], currencies });
      return;
    }

    const token = window.BLOXIO_AUTH_TOKEN ||
      (typeof localStorage !== "undefined" ? localStorage.getItem("bloxio:token") : null) ||
      null;

    if (typeof CHART_ENGINE.connectStream === "function") {
      activeStream = CHART_ENGINE.connectStream({
        url: streamUrl,
        token,
        games: [gameId],
        currencies,
        onRecord: record => {
          if (record.gameId !== activeGameId) return;
          if (demoRunning) {
            stopDemoChart();
            const button = $("bxGameDemoToggle");
            if (button) { button.textContent = "Run demo"; button.setAttribute("aria-pressed", "false"); }
          }
          const empty = $("bxGameChartEmpty");
          const chartStatus = $("bxGameChartStatus");
          if (empty) empty.hidden = true;
          if (chartStatus) chartStatus.textContent = `Live server feed · ${record.currency || activeCurrency}`;
          CHART_ENGINE.refresh(activeGameId, { currency: activeCurrency });
        }
      });
    }
  }

  /* ========================================================================
     08. VERIFIED HISTORY
     ======================================================================== */

  async function loadVerifiedHistory(gameId, currency = activeCurrency) {
    activeGameId = gameId;
    if (currency) activeCurrency = String(currency).toUpperCase();

    const canvas = $("bxGameChartCanvas");
    const empty = $("bxGameChartEmpty");
    const chartStatus = $("bxGameChartStatus");
    const count = $("bxGameRoundCount");
    const history = $("bxGameHistory");
    if (!canvas || !empty) return;

    try {
      if (CHART_ENGINE && typeof CHART_ENGINE.mount === "function") {
        try {
          CHART_ENGINE.mount(gameId, canvas, {
            currency: activeCurrency,
            height: window.matchMedia("(max-width: 760px)").matches ? 270 : 360,
            responsive: true,
            showVolume: true,
            theme: {
              background: "#051411",
              text: "#F4F7F5",
              grid: "rgba(140,163,157,.12)",
              accent: "#D4AF37"
            }
          });
        } catch (chartError) {
          console.warn("[BLOXIO GAME] Optional chart renderer failed; history loader will continue.", chartError);
        }
      }

      if (!CasinoAPI || typeof CasinoAPI.history !== "function") {
        throw new Error("CasinoAPI.history is not available on window.");
      }

      const response = CasinoAPI.history.length >= 1
        ? await CasinoAPI.history(gameId, activeCurrency)
        : await CasinoAPI.history();
      const sessions = Array.isArray(response) ? response : (response?.sessions || response?.items || []);
      const rows = sessions
        .filter(row => row && canonicalGameId(row.game || row.gameId) === gameId && (row.created_at || row.timestamp))
        .sort((a, b) => new Date(a.created_at || a.timestamp).getTime() - new Date(b.created_at || b.timestamp).getTime());

      const records = rows.map(row => {
        const rawTime = row.created_at || row.timestamp;
        const timestamp = typeof rawTime === "number" ? rawTime : new Date(rawTime).getTime();
        const result = chartResultFor(gameId, row);
        const rowCurrency = row.currency ? String(row.currency).toUpperCase() : null;
        const validCurrency = rowCurrency && GAME_ASSETS.some(a => a.code === rowCurrency && a.enabled)
          ? rowCurrency
          : null;
        if (!Number.isFinite(timestamp) || timestamp <= 0 || result == null) return null;
        return {
          gameId,
          roundId: String(row.id ?? row.round_id ?? row.roundId ?? `${gameId}-${timestamp}`),
          timestamp,
          currency: validCurrency,
          result,
          metadata: {
            bet: Math.max(0, Number(row.bet) || 0),
            payout: Math.max(0, Number(row.payout) || 0),
            nonce: row.nonce ?? null
          }
        };
      }).filter(Boolean);

      if (records.length) {
        if (CHART_ENGINE) {
          CHART_ENGINE.ingestMany(records);
          CHART_ENGINE.refresh(gameId, { currency: activeCurrency });
        }
        empty.hidden = true;
        canvas.hidden = false;
        count.textContent = `${records.length} server records`;
        if (history) {
          history.innerHTML = rows.slice(-6).reverse().map(row => {
            const result = chartResultFor(gameId, row);
            const shown = gameId === "crash" || gameId === "limbo"
              ? (result?.multiplier != null ? `${Number(result.multiplier).toFixed(2)}×` : "—")
              : (typeof result === "object" ? esc(JSON.stringify(result)) : esc(result ?? "—"));
            const rowCurr = row.currency ? ` · ${esc(String(row.currency).toUpperCase())}` : "";
            return `<div class="bxg-result-row"><span>${esc(new Date(row.created_at || row.timestamp).toLocaleString())}${rowCurr}</span><strong>${shown}</strong></div>`;
          }).join("");
        }
        if (chartStatus) chartStatus.textContent = "Server-confirmed history loaded";
      } else {
        canvas.hidden = false;
        empty.hidden = false;
        chartStatus.textContent = rows.length ? "No chart-compatible result fields in server history" : "Waiting for server-confirmed round data";
        count.textContent = "0 chartable rounds";
        if (history) history.innerHTML = `<div class="bxg-empty-row">No chart-compatible server results yet.</div>`;
      }

      connectLiveChartStream(gameId, activeCurrency);
    } catch (error) {
      canvas.hidden = false;
      empty.hidden = false;
      if (chartStatus) {
        chartStatus.textContent = error?.status === 401 ? "Sign in to view round history" : "Verified chart data unavailable";
      }
      count.textContent = "History unavailable";
      if (history) history.innerHTML = `<div class="bxg-empty-row">${esc(chartStatus.textContent)}</div>`;
      console.warn("[BLOXIO GAME CHART]", error);
    }
  }

  /* ========================================================================
     09. RENDER SHELL
     ======================================================================== */

  function renderShell(game) {
    const host = $("casinoGameContainer");
    if (!host) return;

    const engine = GameFactory && typeof GameFactory.get === "function" ? GameFactory.get(game.id) : null;
    const method = game.id === "crash" ? "start" : ENGINE_METHODS[game.id];
    const canBet = ACTIVE_HANDLERS.has(game.id) && Boolean(engine && method && typeof engine[method] === "function");

    const gameAssets = GAME_ASSETS;
    const currentCurrency = Currency && typeof Currency.get === "function" ? String(Currency.get()).toUpperCase() : "BX";
    const currency = gameAssets.some(asset => asset.code === currentCurrency && asset.enabled)
      ? currentCurrency
      : (gameAssets.find(asset => asset.enabled)?.code || "BX");
    activeCurrency = currency;

    host.innerHTML = `
      <div class="bxg-layout">
        <header class="bxg-game-head bcg-arena-head">
          <a class="bxg-back-link" href="/pages/casino.html" aria-label="Back to Casino">← <span>Casino Lobby</span></a>
          <div class="bxg-game-identity">
            <img src="${esc(gameArtwork(game))}" alt="${esc(game.name)}" class="bxg-game-art">
            <div class="bxg-game-heading">
              <div class="bxg-badge-row">
                <span class="bxg-eyebrow">${esc(game.provider || "BLOXIO ORIGINALS")}</span>
                <span class="bxg-fair-pill">PROVABLY FAIR</span>
              </div>
              <h1>${esc(game.name)}</h1>
              <p>${esc(game.category || "Original")} · Instant server-verified rounds</p>
            </div>
          </div>
          <span class="bxg-status ${canBet ? "is-ready" : "is-pending"}">${canBet ? "SERVER HANDLER READY" : "ENGINE NOT ENABLED"}</span>
        </header>

        <section class="bxg-asset-strip" aria-label="Available game currencies">
          ${gameAssets.map(asset => `
            <button type="button" class="bxg-asset ${asset.enabled ? "" : "is-catalog-only"} ${asset.code === currency ? "is-active" : ""}"
              data-bx-game-currency="${esc(asset.code)}" ${asset.enabled ? "" : "aria-disabled=\"true\" title=\"Configure minimum bet to enable\""}>
              <span class="bxg-asset-icon">
                <img src="${esc(window.BLOXIO_ICONS ? BLOXIO_ICON.token(asset.code, `/assets/images/coins/${asset.code.toLowerCase()}.png`) : `/assets/images/coins/${asset.code.toLowerCase()}.png`)}" alt=""
                  onerror="this.hidden=true;this.nextElementSibling.hidden=false">
                <b hidden>${esc(asset.code.slice(0, 2))}</b>
              </span>
              <span class="bxg-asset-copy">
                <strong>${esc(asset.code)}</strong>
                <small>${!asset.enabled ? "Catalog only" : (canBet ? "Active" : "Pending")}</small>
              </span>
            </button>`).join("")}
        </section>

        <div class="bxg-unified-card">
          <section class="bxg-chart-section" id="gamePlayArea">
            <div class="bxg-panel-heading">
              <div><span class="bxg-eyebrow">LIVE ARENA</span><h2>${esc(game.name)} chart</h2></div>
              <div class="bxg-chart-actions">
                <span class="bxg-live-label">SERVER HISTORY</span>
                <button type="button" class="bxg-demo-toggle" id="bxGameDemoToggle" aria-pressed="false">Run demo</button>
              </div>
            </div>
            <div class="bxg-chart" id="bxGameChart" aria-label="Verified game round chart">
              <canvas id="bxGameChartCanvas" role="img" aria-label="Verified round history chart"></canvas>
              <div class="bxg-chart-empty" id="bxGameChartEmpty">
                <span class="bxg-chart-mark">⌁</span>
                <strong id="bxGameChartStatus">Loading verified round data</strong>
                <p>Server-confirmed history is shown here. Demo mode uses synthetic data and is never a real game result.</p>
              </div>
            </div>
            <div class="bxg-chart-foot">
              <span>Round history</span>
              <strong id="bxGameRoundCount">Loading…</strong>
            </div>
          </section>

          <section class="bxg-play-section">
            <div class="bxg-panel-heading">
              <div><span class="bxg-eyebrow">WAGER CONSOLE</span><h2>Place your bet</h2></div>
              <span class="bxg-muted">MIN: <strong id="bxGameMinHint">${minBetFor(currency)} ${esc(currency)}</strong></span>
            </div>
            ${canBet ? `
              <form id="bxGamePlayForm" class="bxg-form">
                <label for="bxGameBet">Bet amount</label>
                <div class="bxg-input-wrap"><input id="bxGameBet" type="number" min="${minBetFor(currency)}" step="0.0001" value="${minBetFor(currency)}" required><span id="bxGameCurrencySuffix">${esc(currency)}</span></div>
                <div class="bxg-quick-bets">
                  <button type="button" data-bx-adjust="half">½</button>
                  <button type="button" data-bx-adjust="double">2×</button>
                  <button type="button" data-bx-adjust="max">MAX</button>
                </div>
                <label for="bxGameCurrency">Currency</label>
                <select id="bxGameCurrency">
                  ${gameAssets.map(asset => `<option value="${esc(asset.code)}">${esc(asset.code)}</option>`).join("")}
                </select>
                ${(GAME_FIELDS[game.id] || []).map(fieldMarkup).join("")}
                <button class="bxg-submit" id="bxGameSubmit" type="submit">${game.id === "crash" ? "JOIN CRASH" : "PLAY NOW"} <span>→</span></button>
                <p class="bxg-security-note">Bets, outcomes and payouts must be confirmed by BLOXIO servers.</p>
                <p class="bxg-server-note">◇ Server-authoritative gameplay · Client-side results are never trusted.</p>
              </form>
            ` : `
              <div class="bxg-disabled-panel">
                <span class="bxg-disabled-icon">⌁</span>
                <h3>Game engine is not connected</h3>
                <p>This game is listed in the casino catalogue, but its complete server-side round lifecycle, chart feed and settlement handler are not enabled.</p>
                <span class="bxg-disabled-tag">BETTING DISABLED</span>
              </div>
            `}
            <p class="bxg-result-message" id="bxGameResult" role="status" aria-live="polite">${canBet ? "Ready when you are. Bet validation and settlement are handled by the server." : "Waiting for the verified game engine."}</p>
          </section>
        </div>

        <div class="bxg-bottom-grid">
          <section class="bxg-history-card">
            <div class="bxg-panel-heading"><div><span class="bxg-eyebrow">ACTIVITY</span><h2>Recent results</h2></div><span class="bxg-muted">VERIFIED</span></div>
            <div class="bxg-results-list" id="bxGameHistory" aria-live="polite"><div class="bxg-empty-row">Verified results will be listed here when the game feed is connected.</div></div>
          </section>
          <section class="bxg-competition-card">
            <div class="bxg-panel-heading"><div><span class="bxg-eyebrow">COMPETITION</span><h2>Leaderboard</h2></div></div>
            <div class="bxg-competition-empty"><strong>No active competition data</strong><p>Rankings appear when the competition service is connected.</p></div>
          </section>
        </div>

        <footer class="bxg-fair-footer">
          <span>PROVABLY FAIR</span>
          <span>Server seed · Client seed · Nonce · SHA-256</span>
        </footer>
      </div>`;

    loadVerifiedHistory(game.id, currency);

    const demoToggle = $("bxGameDemoToggle");
    if (demoToggle) {
      demoToggle.addEventListener("click", () => toggleDemoChart(game.id, activeCurrency));
    }

    if (!canBet) return;

    const form = $("bxGamePlayForm");
    const currencySelect = $("bxGameCurrency");
    const amountInput = $("bxGameBet");
    const result = $("bxGameResult");
    const submit = $("bxGameSubmit");

    currencySelect.value = currency;
    if (Currency && typeof Currency.set === "function") {
      Currency.set(currency);
    }
    updateCurrencyFields();

    host.querySelectorAll("[data-bx-game-currency]").forEach(button => {
      button.addEventListener("click", () => {
        const code = button.dataset.bxGameCurrency;
        if (!gameAssets.some(asset => asset.code === code && asset.enabled) || !Currency || !Currency.set(code)) {
          if (result) result.textContent = `Minimum bet is not configured for ${code}.`;
          return;
        }
        currencySelect.value = code;
        activeCurrency = code;
        updateCurrencyFields();
        syncAssetStrip(code);
        loadVerifiedHistory(game.id, code);
      });
    });

    currencySelect.addEventListener("change", () => {
      if (!gameAssets.some(asset => asset.code === currencySelect.value && asset.enabled) || !Currency || !Currency.set(currencySelect.value)) {
        currencySelect.value = Currency.get();
        return;
      }
      activeCurrency = currencySelect.value;
      updateCurrencyFields();
      syncAssetStrip(currencySelect.value);
      loadVerifiedHistory(game.id, currencySelect.value);
    });

    function syncAssetStrip(selected) {
      host.querySelectorAll("[data-bx-game-currency]").forEach(button => {
        const active = button.dataset.bxGameCurrency === selected;
        button.classList.toggle("is-active", active);
        if (active) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
    }

    function updateCurrencyFields() {
      const selected = currencySelect.value;
      const minimum = minBetFor(selected);
      $("bxGameCurrencySuffix").textContent = selected;
      const hint = $("bxGameMinHint");
      if (hint) hint.textContent = `${minimum} ${selected}`;
      amountInput.min = String(minimum);
      const max = maxBetFor(selected);
      if (max) amountInput.max = String(max);
      amountInput.value = String(minimum);
    }

    host.querySelectorAll("[data-bx-adjust]").forEach(button => {
      button.addEventListener("click", () => {
        const code = currencySelect.value;
        const min = minBetFor(code);
        const max = maxBetFor(code);
        const current = Math.max(min, Number(amountInput.value) || min);
        const action = button.dataset.bxAdjust;
        if (action === "half") {
          amountInput.value = String(Math.max(min, current / 2));
        } else if (action === "double") {
          const doubled = current * 2;
          amountInput.value = String(max ? Math.min(max, doubled) : doubled);
        } else if (action === "max") {
          const balance = BetEngine && typeof BetEngine.getBalance === "function"
            ? Number(BetEngine.getBalance(code))
            : null;
          const cap = Number.isFinite(balance) && balance > 0
            ? (max ? Math.min(balance, max) : balance)
            : (max || current);
          amountInput.value = String(Math.max(min, cap));
        }
      });
    });

    if (game.id === "crash") {
      submit.addEventListener("click", async event => {
        if (submit.dataset.crashJoined !== "true") return;
        event.preventDefault();
        submit.disabled = true;
        result.textContent = "Requesting server cashout…";
        try {
          const response = await GameFactory.get("crash").cashout();
          submit.dataset.crashJoined = "false";
          submit.textContent = "JOIN CRASH →";
          const cashout = response?.result ?? response;
          result.textContent = `Cashout response received from server · Payout: ${cashout?.payout ?? "—"} ${Currency.get()}`;
          loadVerifiedHistory(game.id, activeCurrency);
        } catch (error) {
          result.textContent = `Cashout failed: ${error?.message || "Server request error"}`;
        } finally { submit.disabled = false; }
      });
    }

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const amount = Number(amountInput.value);
      const selectedCurrency = currencySelect.value;
      const minimum = minBetFor(selectedCurrency);
      const maximum = maxBetFor(selectedCurrency);
      if (!Number.isFinite(amount) || minimum <= 0 || amount < minimum) {
        result.textContent = `Minimum bet for ${selectedCurrency} is ${minimum}.`;
        return;
      }
      if (maximum && amount > maximum) {
        result.textContent = `Maximum bet for ${selectedCurrency} is ${maximum}.`;
        return;
      }

      const data = { currency: selectedCurrency };
      (GAME_FIELDS[game.id] || []).forEach(field => {
        const control = form.querySelector(`[name="${field.id}"]`);
        if (control) data[field.id] = field.type === "number" ? Number(control.value) : control.value;
      });

      submit.disabled = true;
      result.textContent = game.id === "crash" ? "Joining server round…" : "Submitting bet securely…";

      try {
        Currency.set(selectedCurrency);
        activeCurrency = selectedCurrency;
        let response;
        if (game.id === "crash") {
          response = await GameFactory.get("crash").start(amount, selectedCurrency);
          result.textContent = "Crash round joined. Cashout is controlled by the server.";
          submit.textContent = "CASH OUT";
          submit.dataset.crashJoined = "true";
        } else {
          const engine = GameFactory.get(game.id);
          const method = ENGINE_METHODS[game.id];
          if (!engine || !method || typeof engine[method] !== "function") throw new Error("This game engine is not wired.");
          response = await engine[method]({ amount, ...data });
          const settled = response?.result ?? response?.round ?? response;
          result.textContent = settled
            ? `Server response received · Payout: ${settled.payout ?? response?.payout ?? "—"} ${selectedCurrency}`
            : "Bet submitted. Waiting for the server-confirmed round result.";
        }
        loadVerifiedHistory(game.id, selectedCurrency);
      } catch (error) {
        result.textContent = `Bet failed: ${error?.message || "Server request error"}`;
      } finally {
        submit.disabled = false;
      }
    });
  }

  /* ========================================================================
     10. INITIALIZATION
     ======================================================================== */

  function init() {
    const host = $("casinoGameContainer");
    const status = $("casinoRuntimeStatus");

    try {
      const game = resolveGame();
      if (!game) {
        if (host) {
          host.innerHTML = `<div class="bxg-not-found"><h1>No game selected</h1><p>Return to the casino lobby and select a game.</p><a href="/pages/casino.html" class="bxg-back-link">← Back to Casino</a></div>`;
        }
        if (status) status.textContent = "No game selected.";
        return;
      }

      renderShell(game);
      document.title = `BLOXIO | ${game.name}`;
      if (status) status.textContent = `${game.name} standalone game page loaded.`;
    } catch (error) {
      console.error("[BLOXIO GAME]", error);
      if (status) status.textContent = "Unable to initialize this game session.";
      if (host) {
        host.innerHTML = `<div class="bxg-not-found"><h2>Game could not be loaded</h2><p>Please return to Casino and try again.</p><a href="/pages/casino.html">Back to Casino</a></div>`;
      }
    }
  }

  window.addEventListener("pagehide", () => {
    stopDemoChart();
    if (activeStream && typeof activeStream.close === "function") activeStream.close();
  }, { once: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.BLOXIO_GAME_ARENA = Object.freeze({
    version: "3.2.0",
    games: FALLBACK_GAMES.map(game => game.id),
    currencies: GAME_ASSETS.map(asset => ({ code: asset.code, min: asset.min, max: asset.max })),
    refresh: (gameId, currency) => gameId ? loadVerifiedHistory(gameId, currency || activeCurrency) : null
  });

})(window, document);
