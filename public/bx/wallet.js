/* ==========================================================================
   BLOXIO WALLET ENGINE — V6.0 (Binance-Style Flow & Active Wallet Service)
   - Reserve (address generation) replaces Deposit
   - Send replaces Withdraw
   - Full Swap integration, Charts & Activity Score
   ========================================================================== */

const BLOXIO_ICON = (() => {
  const get = (kind, code, options) => {
    const api = window.BLOXIO_ICONS;
    if (!api) return "";
    const fn = api[kind];
    if (typeof fn !== "function") return "";
    try { return fn.call(api, code, options); } catch (_) { return ""; }
  };
  return Object.freeze({
    token: (code, fallback = "", options = { extension: "png" }) =>
      get("token", code, options) || fallback,
    game: (code, fallback = "") => get("game", code) || fallback,
    casino: (code, fallback = "") => get("casino", code) || fallback,
    commodity: (code, fallback = "") => get("commodity", code) || fallback,
    flag: (code, fallback = "", options = { width: 40 }) =>
      get("flag", code, options) || fallback,
    action: (code, fallback = "") => get("action", code) || fallback
  });
})();

(function () {
  "use strict";

  /* ======================================================================
     01. CONFIG
     ====================================================================== */
  const CONFIG = Object.freeze({
    COINS_PATH: "./data/coins.js",
    API: {
      WALLET:   "/wallet",
      RESERVE:  "/payments/create",
      SEND:     "/payments/withdraw",
      TRANSFER: "/finance/transfer"
    },
    SYNC_INTERVAL: 30000,
    REQUEST_TIMEOUT: 15000,
    MAX_TRANSACTIONS: 20,
    DEFAULT_GROUP: "main",
    DEFAULT_ASSET: "BX",
    DEFAULT_SWAP_TARGET: "XBC",
    LOG_PREFIX: "[BLOXIO WALLET]"
  });

  const PANELS = ["reservePanel", "sendPanel", "transferPanel"];
  const STATUS_IDS = ["reserveStatus", "sendStatus", "transferStatus"];

  /* ======================================================================
     02. DOM HELPERS
     ====================================================================== */
  const $ = id => document.getElementById(id);
  const exists = el => el instanceof Element;
  const setText = (id, v) => { const e = $(id); if (e) e.textContent = String(v ?? ""); };
  const show = el => { if (!el) return; el.classList.remove("hidden", "wallet-hidden"); };
  const hide = el => { if (!el) return; el.classList.add("wallet-hidden"); };
  const toggle = (el, cls, on) => { if (el) el.classList.toggle(cls, Boolean(on)); };

  /* ======================================================================
     03. STATE
     ====================================================================== */
  const state = {
    COINS: [],
    balances: {},
    prices: {},
    priceCurrencies: {},
    usdToEur: 0,
    transactions: [],
    activeAsset: null,
    activeGroup: CONFIG.DEFAULT_GROUP,
    search: "",
    hideBalances: false,
    authenticated: false,
    initialized: false,
    initializing: false,
    coinsReady: false,
    syncing: false,
    requestVersion: 0,
    syncTimer: null,
    notificationTimer: null,
    ws: null,
    wsListeners: [],
    apiListeners: [],
    actionsBound: false,
    categoriesBound: false,
    searchBound: false,
    keyboardBound: false,
    lastSync: null
  };

  /* ======================================================================
     04. NORMALIZATION
     ====================================================================== */
  const safeNumber = (v, fb = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };
  const normalizeSymbol = s => String(s || "").trim().toUpperCase();

  function normalizeBalances(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const out = {};
    Object.entries(input).forEach(([sym, amt]) => {
      const k = normalizeSymbol(sym);
      if (!k) return;
      const v = safeNumber(amt, NaN);
      if (Number.isFinite(v)) out[k] = v;
    });
    return out;
  }

  function normalizePrices(input, usdToEur = 0) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const out = {};
    state.priceCurrencies = {};
    Object.entries(input).forEach(([sym, pd]) => {
      const k = normalizeSymbol(sym);
      if (!k) return;
      let raw = pd;
      let cur = "USD";
      if (pd && typeof pd === "object") {
        if (pd.eur != null) { raw = pd.eur; cur = "EUR"; }
        else if (pd.usd != null) { raw = pd.usd; cur = "USD"; }
        else {
          raw = pd.price ?? pd.last ?? pd.close;
          cur = String(pd.currency || "USD").toUpperCase();
        }
      }
      let price = safeNumber(raw, NaN);
      if (!Number.isFinite(price) || price < 0) return;
      if (cur === "USD") {
        if (!(usdToEur > 0)) return;
        price *= usdToEur;
      } else if (cur !== "EUR") return;
      out[k] = price;
      state.priceCurrencies[k] = "EUR";
    });
    return out;
  }

  const normalizeTransactions = input =>
    Array.isArray(input)
      ? input.filter(i => i && typeof i === "object").slice(0, CONFIG.MAX_TRANSACTIONS)
      : [];

  function normalizeResponse(r) {
    if (!r || typeof r !== "object") throw new Error("Invalid server response");
    if (r.error) {
      const m = typeof r.error === "object" ? r.error.message : r.error;
      throw new Error(m || "Request failed");
    }
    if (r.success === false) throw new Error(r.message || "Request failed");
    return r.data && typeof r.data === "object" ? r.data : r;
  }

  /* ======================================================================
     05. AUTH
     ====================================================================== */
  function getToken() {
    try {
      if (window.API && typeof window.API.token === "function")
        return window.API.token() || "";
      return localStorage.getItem("accessToken") || localStorage.getItem("token") || "";
    } catch { return ""; }
  }
  const isAuthenticated = () => Boolean(getToken());

  function requireAuth() {
    if (isAuthenticated()) { state.authenticated = true; return true; }
    state.authenticated = false;
    notify("Please login to use your wallet", "warning");
    if (window.AUTH?.openAuth) window.AUTH.openAuth("login");
    else $("headerLoginBtn")?.click();
    return false;
  }

  /* ======================================================================
     06. NOTIFICATIONS
     ====================================================================== */
  function notify(message, type = "info") {
    const el = $("walletStatus");
    if (!el) { console.info(CONFIG.LOG_PREFIX, message); return; }
    el.textContent = String(message);
    el.dataset.state = type;
    el.classList.remove("hidden");
    clearTimeout(state.notificationTimer);
    state.notificationTimer = setTimeout(() => el.classList.add("hidden"), 3500);
  }

  function setStatus(id, message, type = "info") {
    const el = $(id);
    if (!el) return;
    el.textContent = String(message);
    el.dataset.state = type;
    el.classList.remove("hidden");
  }
  function clearStatus(id) {
    const el = $(id);
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
  }

  /* ======================================================================
     07. COIN REGISTRY
     ====================================================================== */
  async function loadCoins() {
    if (state.coinsReady) return true;
    try {
      const registry = await import(CONFIG.COINS_PATH);
      if (!Array.isArray(registry.COINS)) throw new Error("COINS registry must be an array");
      state.COINS = registry.COINS
        .filter(c => c && typeof c.symbol === "string" && c.symbol.trim() !== "")
        .map(c => ({
          ...c,
          symbol: normalizeSymbol(c.symbol),
          name: String(c.name || c.symbol),
          wallet: c.wallet !== false
        }));
      state.coinsReady = true;
      return true;
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Coin registry failed:", err);
      notify("Unable to load wallet assets", "error");
      return false;
    }
  }

  const getCoin = symbol => {
    const k = normalizeSymbol(symbol);
    return k ? state.COINS.find(c => c.symbol === k) || null : null;
  };
  const getWalletCoins = () => state.COINS.filter(c => c.wallet !== false);

  /* ======================================================================
     08. BALANCES / PRICES
     ====================================================================== */
  const getBalance = sym => safeNumber(state.balances[normalizeSymbol(sym)], 0);

  function getPrice(symbol) {
    const k = normalizeSymbol(symbol);
    if (Object.prototype.hasOwnProperty.call(state.prices, k))
      return safeNumber(state.prices[k], 0);
    const c = getCoin(k);
    return c ? safeNumber(c.price, 0) : 0;
  }

  const getAssetValue = sym => getBalance(sym) * getPrice(sym);

  function getAssetValueEUR(symbol) {
    const k = normalizeSymbol(symbol);
    const p = safeNumber(state.prices[k], NaN);
    return Number.isFinite(p) ? getBalance(k) * p : null;
  }

  function formatAmount(value, digits = 4) {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: digits
    }).format(safeNumber(value, 0));
  }

  function formatEUR(value) {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(safeNumber(value, 0));
  }

  /* ======================================================================
     09. FILTERS
     ====================================================================== */
  function getGroupAssets() {
    const coins = getWalletCoins();
    switch (state.activeGroup) {
      case "main":    return coins.filter(c => c.category === "main");
      case "market":  return coins.filter(c => c.market === true);
      case "stable":  return coins.filter(c => c.type === "stable" || c.category === "stable");
      case "defi": {
        const set = new Set(["AAVE","UNI","MKR","SNX","1INCH","YFI","CAKE","GMX"]);
        return coins.filter(c => c.type === "defi" || c.category === "defi" || set.has(c.symbol));
      }
      case "gaming":  return coins.filter(c => c.casino === true || c.category === "gaming");
      case "all":     return coins;
      default:        return coins.filter(c => c.category === "main");
    }
  }

  function getVisibleAssets() {
    const assets = getGroupAssets();
    if (!state.search) return assets;
    const q = state.search.toLowerCase();
    return assets.filter(c => {
      const s = String(c.symbol || "").toLowerCase();
      const n = String(c.name || "").toLowerCase();
      return s.includes(q) || n.includes(q);
    });
  }

  /* ======================================================================
     10. ASSET CARD
     ====================================================================== */
  function buildAssetCard(asset) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "wallet-asset-card";
    card.dataset.symbol = asset.symbol;
    card.dataset.group = asset.category || "";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", `Open ${asset.name || asset.symbol} wallet actions`);

    const icon = document.createElement("img");
    icon.className = "wallet-asset-icon";
    icon.src = (window.BLOXIO_ICONS && asset.symbol)
      ? BLOXIO_ICON.token(asset.symbol, asset.icon || "")
      : (asset.icon || "");
    icon.alt = "";
    icon.loading = "lazy";
    icon.decoding = "async";
    icon.onerror = () => { icon.style.visibility = "hidden"; };

    const meta = document.createElement("span");
    meta.className = "asset-meta";
    const name = document.createElement("strong");
    name.textContent = asset.name || asset.symbol;
    const symbol = document.createElement("span");
    symbol.textContent = asset.symbol;
    meta.append(name, symbol);

    const wrap = document.createElement("span");
    wrap.className = "asset-balance-wrap";
    const bal = document.createElement("strong");
    bal.className = "asset-balance";
    if (!state.authenticated) {
      bal.textContent = "—";
    } else if (state.hideBalances) {
      bal.textContent = "••••••";
    } else {
      bal.textContent = `${formatAmount(getBalance(asset.symbol), 6)} ${asset.symbol}`;
    }
    wrap.appendChild(bal);

    const eur = state.authenticated ? getAssetValueEUR(asset.symbol) : null;
    if (eur != null) {
      const v = document.createElement("small");
      v.className = "asset-value-eur";
      v.textContent = state.hideBalances ? "••••" : formatEUR(eur);
      wrap.appendChild(v);
    }

    card.append(icon, meta, wrap);
    return card;
  }

  /* ======================================================================
     11. RENDER ASSETS
     ====================================================================== */
  function renderAssets() {
    const c = $("walletAssetsContainer");
    if (!c) return;
    const assets = getVisibleAssets();
    const frag = document.createDocumentFragment();
    assets.forEach(a => frag.appendChild(buildAssetCard(a)));
    c.replaceChildren(frag);
    setText("walletAssetCount", assets.length);
    const active = assets.filter(a => getBalance(a.symbol) > 0).length;
    setText("walletActiveAssets", state.authenticated ? active : "—");
  }

  /* ======================================================================
     12. PORTFOLIO & ANALYTICS CHARTS
     ====================================================================== */
  function calculatePortfolio() {
    let total = 0, active = 0;
    const breakdown = [];
    Object.entries(state.balances).forEach(([sym, bal]) => {
      const amt = safeNumber(bal, 0);
      if (amt > 0) active++;
      const p = safeNumber(state.prices[normalizeSymbol(sym)], NaN);
      if (Number.isFinite(p) && amt * p > 0) {
        const val = amt * p;
        total += val;
        breakdown.push({ symbol: normalizeSymbol(sym), value: val });
      }
    });
    breakdown.sort((a, b) => b.value - a.value);
    return { total, active, breakdown };
  }

  function drawBarChart(canvasId, items) {
    const canvas = $(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.clientWidth || 240;
    const height = canvas.clientHeight || 85;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const top = items.slice(0, 4);
    if (!top.length) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
      ctx.font = "12px sans-serif";
      ctx.fillText("No active allocation", 8, Math.round(height / 2));
      return;
    }

    const maxVal = Math.max(...top.map(i => i.value), 1);
    const rowH = Math.max(14, Math.floor((height - 8) / top.length));

    top.forEach((item, idx) => {
      const y = 4 + idx * rowH;
      const barMaxW = Math.max(40, width - 68);
      const barW = Math.max(6, Math.round((item.value / maxVal) * barMaxW));

      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(54, y + 2, barMaxW, Math.max(6, rowH - 6));

      ctx.fillStyle = "#a3e635";
      ctx.fillRect(54, y + 2, barW, Math.max(6, rowH - 6));

      ctx.fillStyle = "#c4d2cd";
      ctx.font = "11px monospace";
      ctx.fillText(item.symbol, 4, y + rowH - 3);
    });
  }

  function renderAnalytics(portfolio) {
    drawBarChart("walletAllocationChart", portfolio.breakdown);
    drawBarChart("walletDistributionChart", portfolio.breakdown.slice().reverse());

    const txCount = state.transactions.length;
    const score = state.authenticated
      ? Math.min(100, portfolio.active * 12 + txCount * 5)
      : 0;
    setText("walletActivityScore", score);
  }

  function renderWalletTotal() {
    const p = calculatePortfolio();
    if (!state.authenticated) {
      setText("walletTotal", "—");
    } else if (state.hideBalances) {
      setText("walletTotal", "••••••");
    } else {
      setText("walletTotal", formatEUR(p.total));
    }
    setText("walletActiveAssets", state.authenticated ? p.active : "—");
    renderAnalytics(p);
  }

  /* ======================================================================
     13. PNL
     ====================================================================== */
  function renderPnL() {
    const el = $("walletPnL");
    if (!el) return;
    if (!state.authenticated || state.hideBalances) {
      el.textContent = state.hideBalances ? "••••" : "€0.00";
      return;
    }
    el.textContent = "€0.00";
  }

  /* ======================================================================
     14. TRANSACTIONS
     ====================================================================== */
  function renderTransactions() {
    const c = $("walletTransactions");
    if (!c) return;
    c.replaceChildren();

    if (!state.authenticated) {
      const e = document.createElement("div");
      e.className = "wallet-empty-state";
      e.textContent = "Login to view your recent activity.";
      c.appendChild(e);
      return;
    }
    if (!state.transactions.length) {
      const e = document.createElement("div");
      e.className = "wallet-empty-state";
      e.textContent = "No recent transactions.";
      c.appendChild(e);
      return;
    }
    const frag = document.createDocumentFragment();
    state.transactions.slice(0, CONFIG.MAX_TRANSACTIONS).forEach(t => {
      const row = document.createElement("div");
      row.className = "wallet-transaction";
      const title = document.createElement("strong");
      title.textContent = t.type || t.action || "Transaction";
      const detail = document.createElement("span");
      detail.textContent = state.hideBalances
        ? "••••••"
        : [t.asset || t.symbol || "", t.amount ?? ""].filter(Boolean).join(" ");
      row.append(title, detail);
      frag.appendChild(row);
    });
    c.appendChild(frag);
  }

  const renderLastSync = () => setText(
    "walletLastSync",
    state.lastSync ? state.lastSync.toLocaleTimeString() : "--"
  );

  const renderBalances = () => {
    renderAssets();
    renderWalletTotal();
    renderPnL();
    renderTransactions();
    renderLastSync();
  };

  /* ======================================================================
     15. CATEGORY TABS
     ====================================================================== */
  function bindCategories() {
    if (state.categoriesBound) return;
    state.categoriesBound = true;
    const tabs = {
      walletTabMain: "main",
      walletTabMarket: "market",
      walletTabStable: "stable",
      walletTabDefi: "defi",
      walletTabGaming: "gaming",
      walletTabAll: "all"
    };
    Object.entries(tabs).forEach(([id, group]) => {
      const b = $(id);
      if (!b) return;
      b.addEventListener("click", () => {
        state.activeGroup = group;
        Object.keys(tabs).forEach(tid => toggle($(tid), "active", tid === id));
        renderAssets();
      });
    });
  }

  /* ======================================================================
     16. SEARCH & PRIVACY TOGGLE
     ====================================================================== */
  function bindSearch() {
    if (state.searchBound) return;
    state.searchBound = true;
    const i = $("walletAssetSearch");
    if (i) {
      i.addEventListener("input", () => {
        state.search = i.value.trim().toLowerCase();
        renderAssets();
      });
    }
  }

  function toggleBalancePrivacy() {
    state.hideBalances = !state.hideBalances;
    const btn = $("walletPrivacyToggle");
    if (btn) btn.setAttribute("aria-pressed", String(state.hideBalances));
    renderBalances();
  }

  /* ======================================================================
     17. NETWORKS
     ====================================================================== */
  function renderNetworks(symbol) {
    const asset = getCoin(symbol);
    if (!asset) return;
    const networks = Array.isArray(asset.networks) ? asset.networks : [];

    [$("reserveNetwork"), $("sendNetwork")].forEach(select => {
      if (!select) return;
      const prev = select.value;
      select.replaceChildren();
      networks.forEach(n => {
        const o = document.createElement("option");
        o.value = String(n);
        o.textContent = String(n);
        select.appendChild(o);
      });
      if (networks.some(n => String(n) === prev)) select.value = prev;
    });
  }

  /* ======================================================================
     18. SELECT POPULATION
     ====================================================================== */
  function populateSelect(id, assets) {
    const s = $(id);
    if (!s) return;
    const prev = s.value;
    s.replaceChildren();
    assets.forEach(a => {
      const o = document.createElement("option");
      o.value = a.symbol;
      o.textContent = `${a.symbol} — ${a.name}`;
      s.appendChild(o);
    });
    if (assets.some(a => a.symbol === prev)) s.value = prev;
  }

  function populateWalletSelects() {
    const walletCoins = getWalletCoins();
    ["reserveAsset", "sendAsset", "transferAsset"].forEach(id => {
      populateSelect(id, walletCoins);
    });
  }

  function bindOperationAssetSelectors() {
    ["reserveAsset", "sendAsset"].forEach(id => {
      const s = $(id);
      if (!s || s.dataset.walletNetworkBound === "true") return;
      s.dataset.walletNetworkBound = "true";
      s.addEventListener("change", () => renderNetworks(s.value));
    });
  }

  /* ======================================================================
     19. ASSET QUICK SHEET
     ====================================================================== */
  function createQuickSheetCloseButton() {
    const sheet = $("walletQuickSheet");
    const card = sheet?.querySelector(".wallet-quick-card");
    if (!sheet || !card) return;
    if (card.querySelector("[data-wallet-close-sheet]")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wallet-panel-close";
    btn.dataset.walletCloseSheet = "true";
    btn.setAttribute("aria-label", "Close asset actions");
    btn.textContent = "×";
    card.insertBefore(btn, card.firstChild);
  }

  function createFallbackAsset(symbol, sourceElement) {
    const k = normalizeSymbol(symbol);
    if (!k) return null;
    const img = sourceElement?.querySelector("img");
    const nameEl = sourceElement?.querySelector(".wallet-left span")
      || sourceElement?.querySelector("span");
    return {
      symbol: k,
      name: nameEl?.textContent?.trim() || k,
      icon: img?.getAttribute("src") || "",
      networks: [],
      wallet: true
    };
  }

  function openAssetSheet(symbol, sourceElement = null) {
    const key = normalizeSymbol(symbol);
    if (!key) return false;
    let asset = getCoin(key);
    if (!asset && sourceElement) asset = createFallbackAsset(key, sourceElement);
    if (!asset) { notify(`Asset ${key} is unavailable`, "error"); return false; }

    state.activeAsset = asset;
    setText("walletQuickAssetName", `${asset.name || key} (${key})`);

    const icon = $("assetSheetIcon");
    if (icon) {
      icon.src = (window.BLOXIO_ICONS && key)
        ? BLOXIO_ICON.token(key, asset.icon || "")
        : (asset.icon || "");
      icon.alt = key;
    }
    setText("assetSheetSymbol", key);
    setText("assetSheetName", asset.name || key);
    renderNetworks(key);

    ["reserveAsset", "sendAsset", "transferAsset"].forEach(id => {
      const s = $(id);
      if (s && Array.from(s.options).some(o => o.value === key)) s.value = key;
    });

    const sheet = $("walletQuickSheet");
    if (!sheet) return false;
    createQuickSheetCloseButton();
    sheet.classList.remove("wallet-hidden", "hidden");
    sheet.setAttribute("aria-hidden", "false");
    sheet.dataset.activeAsset = key;
    return true;
  }

  function closeAssetSheet() {
    const s = $("walletQuickSheet");
    if (!s) return;
    s.classList.add("wallet-hidden");
    s.setAttribute("aria-hidden", "true");
    delete s.dataset.activeAsset;
  }

  /* ======================================================================
     20. PANELS
     ====================================================================== */
  function openPanel(id) {
    const panel = $(id);
    if (!panel) {
      console.warn(CONFIG.LOG_PREFIX, "Panel not found:", id);
      return false;
    }
    closeAllPanels();

    if (id === "reservePanel") renderNetworks($("reserveAsset")?.value);
    if (id === "sendPanel")    renderNetworks($("sendAsset")?.value);

    const layer = panel.closest(".wallet-operation-layer");
    if (layer) layer.classList.add("is-open");

    panel.classList.remove("wallet-hidden", "hidden");
    panel.setAttribute("aria-hidden", "false");

    const first = panel.querySelector("select, input, button");
    if (first) requestAnimationFrame(() => first.focus({ preventScroll: true }));
    return true;
  }

  function closePanel(id) {
    const p = $(id);
    if (!p) return;
    p.classList.add("wallet-hidden");
    p.setAttribute("aria-hidden", "true");
    const layer = p.closest(".wallet-operation-layer");
    if (layer && !layer.querySelector(".wallet-operation-panel:not(.wallet-hidden)")) {
      layer.classList.remove("is-open");
    }
  }

  const closeAllPanels = () => PANELS.forEach(closePanel);

  /* ======================================================================
     21. API REQUEST
     ====================================================================== */
  async function request(method, endpoint, body = null) {
    if (!window.API) throw new Error("API Engine is unavailable");
    const fn = window.API[method];
    if (typeof fn !== "function") throw new Error(`API method ${method} unavailable`);

    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), CONFIG.REQUEST_TIMEOUT);
    try {
      const opts = { auth: true, cache: false, signal: ctrl.signal };
      const res = method === "get"
        ? await fn.call(window.API, endpoint, opts)
        : await fn.call(window.API, endpoint, body, opts);
      return normalizeResponse(res);
    } catch (err) {
      if (err.name === "AbortError") throw new Error("Request timed out");
      throw err;
    } finally {
      clearTimeout(t);
    }
  }

  /* ======================================================================
     22. SYNC
     ====================================================================== */
  async function syncWallet() {
    if (state.syncing) return false;
    if (!isAuthenticated()) { handleLogout(); return false; }
    state.authenticated = true;
    state.syncing = true;
    const version = ++state.requestVersion;
    try {
      const data = await request("get", CONFIG.API.WALLET);
      if (version !== state.requestVersion || !isAuthenticated()) return false;

      if (data.balances) state.balances = normalizeBalances(data.balances);

      const fx = [
        data.usdToEur, data.fx?.usdToEur,
        data.exchangeRates?.USD?.EUR, data.exchange_rates?.USD?.EUR
      ].map(v => safeNumber(v, 0)).find(v => v > 0);
      if (fx) state.usdToEur = fx;

      if (data.prices) state.prices = {
        ...state.prices,
        ...normalizePrices(data.prices, state.usdToEur)
      };
      if (Array.isArray(data.transactions))
        state.transactions = normalizeTransactions(data.transactions);

      state.lastSync = new Date();
      renderBalances();
      clearStatus("walletStatus");
      return true;
    } catch (err) {
      if (/401|unauthorized|session expired/i.test(err.message || ""))
        handleLogout();
      else {
        console.error(CONFIG.LOG_PREFIX, "Sync failed:", err);
        notify(err.message || "Wallet synchronization failed", "error");
      }
      return false;
    } finally {
      if (version === state.requestVersion) state.syncing = false;
    }
  }

  /* ======================================================================
     23. TIMER
     ====================================================================== */
  function stopSyncTimer() {
    if (state.syncTimer) { clearInterval(state.syncTimer); state.syncTimer = null; }
  }
  function startSyncTimer() {
    stopSyncTimer();
    if (!state.authenticated) return;
    state.syncTimer = setInterval(() => {
      if (isAuthenticated()) syncWallet();
      else handleLogout();
    }, CONFIG.SYNC_INTERVAL);
  }

  /* ======================================================================
     24. LOGIN / LOGOUT
     ====================================================================== */
  function handleLogin() {
    if (!isAuthenticated()) return;
    state.authenticated = true;
    syncWallet();
    connectWS();
    startSyncTimer();
  }

  function handleLogout() {
    state.authenticated = false;
    state.requestVersion++;
    state.syncing = false;
    stopSyncTimer();
    disconnectWS();
    state.balances = {};
    state.prices = {};
    state.priceCurrencies = {};
    state.usdToEur = 0;
    state.transactions = [];
    state.lastSync = null;
    closeAssetSheet();
    closeAllPanels();
    renderBalances();
    STATUS_IDS.forEach(clearStatus);
  }

  /* ======================================================================
     25. AUTH EVENTS
     ====================================================================== */
  function bindAuthEvents() {
    if (!window.API || typeof window.API.on !== "function") return;
    const reg = (evt, cb) => {
      const un = window.API.on(evt, cb);
      if (typeof un === "function") state.apiListeners.push(un);
    };
    reg("auth:login", handleLogin);
    reg("auth:logout", handleLogout);
  }

  /* ======================================================================
     26. WEBSOCKET
     ====================================================================== */
  function disconnectWS() {
    state.wsListeners.forEach(un => { try { un(); } catch {} });
    state.wsListeners = [];
    if (state.ws?.unsubscribe) {
      try { state.ws.unsubscribe("wallet"); } catch {}
    }
    state.ws = null;
  }

  function connectWS() {
    if (!state.authenticated || !isAuthenticated() || !window.WS || state.ws) return;
    state.ws = window.WS;
    if (typeof state.ws.connect === "function") state.ws.connect();
    if (typeof state.ws.subscribe === "function") state.ws.subscribe("wallet");

    const reg = (evt, cb) => {
      if (typeof state.ws.on !== "function") return;
      const un = state.ws.on(evt, cb);
      if (typeof un === "function") state.wsListeners.push(un);
    };

    reg("wallet:update", data => {
      if (!data || !isAuthenticated()) return;
      if (data.balances) state.balances = normalizeBalances(data.balances);
      const fx = [data.usdToEur, data.fx?.usdToEur,
        data.exchangeRates?.USD?.EUR, data.exchange_rates?.USD?.EUR]
        .map(v => safeNumber(v, 0)).find(v => v > 0);
      if (fx) state.usdToEur = fx;
      if (data.prices) state.prices = {
        ...state.prices,
        ...normalizePrices(data.prices, state.usdToEur)
      };
      if (Array.isArray(data.transactions))
        state.transactions = normalizeTransactions(data.transactions);
      state.lastSync = new Date();
      renderBalances();
    });

    reg("market:update", data => {
      if (!data || !isAuthenticated()) return;
      const fx = [data.usdToEur, data.fx?.usdToEur,
        data.exchangeRates?.USD?.EUR, data.exchange_rates?.USD?.EUR]
        .map(v => safeNumber(v, 0)).find(v => v > 0);
      if (fx) state.usdToEur = fx;
      if (data.prices) state.prices = {
        ...state.prices,
        ...normalizePrices(data.prices, state.usdToEur)
      };
      renderWalletTotal();
    });

    reg("deposit:confirmed", () => { notify("Reserve confirmed", "success"); syncWallet(); });
    reg("transfer:received", () => { notify("Transfer received", "success"); syncWallet(); });
    reg("airdrop:update",    () => syncWallet());
  }

  /* ======================================================================
     27. RESERVE
     ====================================================================== */
  async function handleReserve() {
    if (!requireAuth()) return;
    const asset = normalizeSymbol($("reserveAsset")?.value);
    const network = $("reserveNetwork")?.value || "";

    if (!asset || !getCoin(asset)) {
      notify("Select a valid reserve asset", "warning");
      return;
    }

    setStatus("reserveStatus", "Generating reserve address...");
    const btn = $("generateReserveBtn");
    if (btn) btn.disabled = true;

    try {
      const data = await request("post", CONFIG.API.RESERVE, { asset, network });
      if (!data.address) throw new Error("Reserve address unavailable");
      setText("reserveAddressText", data.address);
      show($("wallet-address-box"));
      notify("Reserve address generated", "success");
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Reserve failed:", err);
      setStatus("reserveStatus", err.message || "Reserve request failed", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ======================================================================
     28. SEND
     ====================================================================== */
  async function handleSend() {
    if (!requireAuth()) return;
    const asset = normalizeSymbol($("sendAsset")?.value);
    const network = $("sendNetwork")?.value || "";
    const amount = safeNumber($("sendAmount")?.value, NaN);
    const address = $("sendAddress")?.value?.trim() || "";

    if (!asset || !getCoin(asset) || !Number.isFinite(amount) || amount <= 0 || !address) {
      notify("Invalid send details", "warning");
      return;
    }
    if (amount > getBalance(asset)) {
      notify("Insufficient balance", "warning");
      return;
    }

    setStatus("sendStatus", "Processing send...");
    const btn = $("submitSendBtn");
    if (btn) btn.disabled = true;

    try {
      await request("post", CONFIG.API.SEND, { asset, network, amount, address });
      notify("Send request submitted", "success");
      await syncWallet();
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Send failed:", err);
      setStatus("sendStatus", err.message || "Send failed", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ======================================================================
     29. TRANSFER
     ====================================================================== */
  async function handleTransfer() {
    if (!requireAuth()) return;
    const asset = normalizeSymbol($("transferAsset")?.value);
    const amount = safeNumber($("transferAmount")?.value, NaN);
    const to = $("transferUser")?.value?.trim() || "";

    if (!asset || !getCoin(asset) || !Number.isFinite(amount) || amount <= 0 || !to) {
      notify("Invalid transfer details", "warning");
      return;
    }
    if (amount > getBalance(asset)) {
      notify("Insufficient balance", "warning");
      return;
    }

    setStatus("transferStatus", "Processing transfer...");
    const btn = $("submitTransferBtn");
    if (btn) btn.disabled = true;

    try {
      await request("post", CONFIG.API.TRANSFER, { asset, amount, to });
      notify("Transfer submitted", "success");
      await syncWallet();
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Transfer failed:", err);
      setStatus("transferStatus", err.message || "Transfer failed", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ======================================================================
     30. SWAP (Synced with BloxioSwap)
     ====================================================================== */
  function launchSwap() {
    const asset = state.activeAsset || getCoin(CONFIG.DEFAULT_ASSET) || getWalletCoins()[0] || null;
    if (!asset) { notify("Select an asset first", "warning"); return; }
    const swap = $("bloxioSwap");
    if (!swap) { notify("Bloxio Swap interface is unavailable", "error"); return; }

    closeAssetSheet();
    swap.hidden = false;
    swap.classList.add("wallet-swap-open");
    swap.scrollIntoView({ behavior: "smooth", block: "center" });

    const fromSym = normalizeSymbol(asset.symbol);
    const toSym = fromSym === CONFIG.DEFAULT_SWAP_TARGET
      ? (getCoin(CONFIG.DEFAULT_ASSET)?.symbol || "BX")
      : CONFIG.DEFAULT_SWAP_TARGET;

    if (window.BloxioSwap && typeof window.BloxioSwap.setPair === "function") {
      try {
        window.BloxioSwap.setPair(fromSym, toSym);
        window.BloxioSwap.refreshPrices?.();
      } catch {}
    } else {
      const trigger = $("bxsFromTrigger");
      if (trigger) trigger.dataset.walletSelectedAsset = fromSym;
    }

    setText("bxsFromBalance", formatAmount(getBalance(fromSym), 6));
    setText("bxsToBalance", formatAmount(getBalance(toSym), 6));
    notify(`Swap interface opened for ${fromSym}`, "success");
  }

  /* ======================================================================
     31. COPY RESERVE ADDRESS
     ====================================================================== */
  async function copyReserveAddress() {
    if (!requireAuth()) return;
    const address = $("reserveAddressText")?.textContent?.trim();
    if (!address || address === "—") {
      notify("No reserve address to copy", "warning");
      return;
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(address);
      } else {
        const input = document.createElement("textarea");
        input.value = address;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand("copy");
        input.remove();
        if (!ok) throw new Error("Copy failed");
      }
      notify("Reserve address copied", "success");
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Clipboard error:", err);
      notify("Unable to copy address", "error");
    }
  }

  /* ======================================================================
     32. GLOBAL CLICK DELEGATION
     ====================================================================== */
  function bindActions() {
    if (state.actionsBound) return;
    state.actionsBound = true;

    document.addEventListener("click", event => {
      const t = event.target;
      if (!exists(t)) return;

      if (t.closest("#walletPrivacyToggle")) {
        toggleBalancePrivacy();
        return;
      }

      if (t.closest("#walletSyncBtn")) {
        if (!requireAuth()) return;
        syncWallet();
        return;
      }

      if (t.classList.contains("wallet-operation-layer")) {
        closeAllPanels();
        return;
      }

      if (t.closest("[data-wallet-home-swap]")) {
        state.activeAsset = getCoin(CONFIG.DEFAULT_ASSET) || getWalletCoins()[0] || null;
        launchSwap();
        return;
      }

      const assetAction = t.closest("[data-asset-action]");
      if (assetAction) {
        event.preventDefault();
        event.stopPropagation();
        const sym = normalizeSymbol(assetAction.dataset.assetSymbol);
        const asset = getCoin(sym);
        if (!asset) return;
        state.activeAsset = asset;
        const act = assetAction.dataset.assetAction;
        if (act === "swap") { launchSwap(); return; }
        if (!requireAuth()) return;
        const panelMap = {
          deposit:  "reservePanel",
          reserve:  "reservePanel",
          withdraw: "sendPanel",
          send:     "sendPanel",
          transfer: "transferPanel"
        };
        const panel = panelMap[act];
        if (!panel) return;
        const sel = $({
          reservePanel: "reserveAsset",
          sendPanel: "sendAsset",
          transferPanel: "transferAsset"
        }[panel]);
        if (sel && Array.from(sel.options).some(o => o.value === sym)) sel.value = sym;
        openPanel(panel);
        return;
      }

      const card = t.closest(".wallet-asset-card");
      if (card) { openAssetSheet(card.dataset.symbol, card); return; }

      if (t.closest("[data-wallet-close-sheet]")) { closeAssetSheet(); return; }
      if (t.closest("#walletQuickReserve")) {
        if (!requireAuth()) return;
        closeAssetSheet();
        const sel = $("reserveAsset");
        if (sel && state.activeAsset) sel.value = state.activeAsset.symbol;
        openPanel("reservePanel");
        return;
      }
      if (t.closest("#walletQuickSend")) {
        if (!requireAuth()) return;
        closeAssetSheet();
        const sel = $("sendAsset");
        if (sel && state.activeAsset) sel.value = state.activeAsset.symbol;
        openPanel("sendPanel");
        return;
      }
      if (t.closest("#walletQuickTransfer")) {
        if (!requireAuth()) return;
        closeAssetSheet();
        const sel = $("transferAsset");
        if (sel && state.activeAsset) sel.value = state.activeAsset.symbol;
        openPanel("transferPanel");
        return;
      }
      if (t.closest("#walletQuickSwap")) { launchSwap(); return; }

      if (t.closest("#generateReserveBtn")) { handleReserve(); return; }
      if (t.closest("#submitSendBtn"))      { handleSend();    return; }
      if (t.closest("#submitTransferBtn"))  { handleTransfer(); return; }
      if (t.closest("#copyReserveBtn"))     { copyReserveAddress(); return; }

      const openBtn = t.closest("[data-wallet-open]");
      if (openBtn) { if (!requireAuth()) return; openPanel(openBtn.dataset.walletOpen); return; }

      const closeBtn = t.closest("[data-wallet-close]");
      if (closeBtn) { closePanel(closeBtn.dataset.walletClose); return; }

      const sheet = $("walletQuickSheet");
      if (sheet && !sheet.classList.contains("wallet-hidden") && !t.closest("#walletQuickSheet")) {
        closeAssetSheet();
      }
    });
  }

  /* ======================================================================
     33. KEYBOARD
     ====================================================================== */
  function bindKeyboard() {
    if (state.keyboardBound) return;
    state.keyboardBound = true;

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        closeAssetSheet();
        closeAllPanels();
      }
      if (event.key === "Enter" || event.key === " ") {
        const t = event.target;
        if (!exists(t)) return;
        const card = t.closest(".wallet-asset-card[role='button']");
        if (!card) return;
        event.preventDefault();
        openAssetSheet(card.dataset.symbol, card);
      }
    });
  }

  /* ======================================================================
     34. INIT
     ====================================================================== */
  async function init() {
    if (state.initialized || state.initializing) return;
    state.initializing = true;
    try {
      const ok = await loadCoins();
      if (!ok) throw new Error("Wallet coin registry could not be loaded");

      populateWalletSelects();
      bindOperationAssetSelectors();
      bindCategories();
      bindSearch();
      bindActions();
      bindKeyboard();
      bindAuthEvents();

      state.authenticated = isAuthenticated();
      renderBalances();

      if (state.authenticated) {
        connectWS();
        await syncWallet();
        startSyncTimer();
      } else {
        clearWalletData();
      }

      state.initialized = true;
      console.info(CONFIG.LOG_PREFIX, "Wallet Engine V6.0 initialized");
    } catch (err) {
      console.error(CONFIG.LOG_PREFIX, "Initialization failed:", err);
      notify("Wallet initialization failed", "error");
    } finally {
      state.initializing = false;
    }
  }

  function clearWalletData() {
    state.balances = {};
    state.prices = {};
    state.priceCurrencies = {};
    state.usdToEur = 0;
    state.transactions = [];
    state.lastSync = null;
    renderBalances();
  }

  /* ======================================================================
     35. DESTROY
     ====================================================================== */
  function destroy() {
    stopSyncTimer();
    state.requestVersion++;
    state.syncing = false;
    disconnectWS();
    state.apiListeners.forEach(un => { try { un(); } catch {} });
    state.apiListeners = [];
    state.initialized = false;
    state.initializing = false;
    state.actionsBound = false;
    state.categoriesBound = false;
    state.searchBound = false;
    state.keyboardBound = false;
    console.info(CONFIG.LOG_PREFIX, "Wallet Engine destroyed");
  }

  /* ======================================================================
     36. PUBLIC API
     ====================================================================== */
  window.WALLET = {
    init,
    destroy,
    sync: syncWallet,
    render: renderBalances,
    getBalance,
    getPrice,
    getCoin,
    getAssetValue,
    openAsset: openAssetSheet,
    closeAsset: closeAssetSheet,
    openPanel,
    closePanel,
    onLogin: handleLogin,
    onLogout: handleLogout,
    getState: () => ({
      balances: { ...state.balances },
      prices: { ...state.prices },
      transactions: [...state.transactions],
      activeGroup: state.activeGroup,
      activeAsset: state.activeAsset?.symbol || null,
      hideBalances: state.hideBalances,
      authenticated: state.authenticated,
      initialized: state.initialized,
      coinsReady: state.coinsReady,
      syncing: state.syncing,
      lastSync: state.lastSync ? state.lastSync.toISOString() : null
    })
  };

  /* ======================================================================
     37. BOOTSTRAP
     ====================================================================== */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
