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

/* ==========================================================================
   BLOXIO WALLET ENGINE — V4 (UI Sync & Optimization)
   Unified Wallet • Assets • Portfolio • Transactions • API • WebSocket
========================================================================== */

(function () {
    "use strict";

    /* ======================================================================
       01. CONFIGURATION & STATE
    ====================================================================== */

    const CONFIG = Object.freeze({
        COINS_PATH: "./data/coins.js", // Adjust path if needed
        API: {
            WALLET: "/wallet",
            DEPOSIT: "/payments/create",
            WITHDRAW: "/payments/withdraw",
            TRANSFER: "/finance/transfer"
        },
        SYNC_INTERVAL: 30000,
        REQUEST_TIMEOUT: 15000,
        MAX_TRANSACTIONS: 20,
        DEFAULT_GROUP: "main",
        LOG_PREFIX: "[BLOXIO WALLET]"
    });

    const state = {
        COINS: [],
        balances: {},
        prices: {},
        transactions: [],
        activeAsset: null,
        activeGroup: CONFIG.DEFAULT_GROUP,
        search: "",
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
        panelsBound: false,
        keyboardBound: false,
        lastSync: null
    };

    /* ======================================================================
       02. DOM HELPERS
    ====================================================================== */

    const $ = id => document.getElementById(id);
    const setText = (id, value) => {
        const el = $(id);
        if (el) el.textContent = String(value ?? "");
    };

    const toggleClass = (el, className, enabled) => {
        if (el) el.classList.toggle(className, Boolean(enabled));
    };

    const notify = (msg, type = "info") => {
        // Create a toast if walletStatus doesn't exist
        let el = $("walletStatus");
        if (!el) {
            el = document.createElement("div");
            el.id = "walletStatus";
            el.className = "wallet-toast hidden";
            document.body.appendChild(el);
        }
        el.textContent = String(msg);
        el.dataset.state = type;
        el.classList.remove("hidden");
        
        clearTimeout(state.notificationTimer);
        state.notificationTimer = setTimeout(() => el.classList.add("hidden"), 3500);
    };

    /* ======================================================================
       03. UTILS & NORMALIZATION
    ====================================================================== */

    const safeNumber = (val, fallback = 0) => {
        const n = Number(val);
        return Number.isFinite(n) ? n : fallback;
    };

    const normalizeSymbol = (sym) => String(sym || "").trim().toUpperCase();

    const formatAmount = (val, digits = 4) => {
        return new Intl.NumberFormat("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: digits
        }).format(safeNumber(val, 0));
    };

    const formatEUR = (val) => {
        return new Intl.NumberFormat("en-IE", { 
            style: "currency", 
            currency: "EUR" 
        }).format(safeNumber(val, 0));
    };

    /* ======================================================================
       04. AUTH & NETWORK
    ====================================================================== */

    function getToken() {
        try {
            if (window.API?.token) return window.API.token() || "";
            return localStorage.getItem("accessToken") || localStorage.getItem("token") || "";
        } catch { return ""; }
    }

    const isAuthenticated = () => Boolean(getToken());

    function requireAuth() {
        if (isAuthenticated()) {
            state.authenticated = true;
            return true;
        }
        state.authenticated = false;
        notify("Please login to use your wallet", "warning");
        if (window.AUTH?.openAuth) window.AUTH.openAuth("login");
        else $("headerLoginBtn")?.click();
        return false;
    }

    async function request(method, endpoint, body = null) {
        if (!window.API) throw new Error("API Engine unavailable");
        const apiMethod = window.API[method];
        if (typeof apiMethod !== "function") throw new Error(`API method ${method} unavailable`);

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT);

        try {
            const options = { auth: true, cache: false, signal: controller.signal };
            const res = method === "get" 
                ? await apiMethod.call(window.API, endpoint, options)
                : await apiMethod.call(window.API, endpoint, body, options);
            
            if (res?.error) throw new Error(res.error.message || res.error);
            if (res?.success === false) throw new Error(res.message || "Request failed");
            return res.data || res;
        } catch (error) {
            if (error.name === "AbortError") throw new Error("Request timed out");
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    }

    /* ======================================================================
       05. COIN REGISTRY & RENDERING
    ====================================================================== */

    async function loadCoins() {
        if (state.coinsReady) return true;
        try {
            // Fallback if dynamic import fails
            const registry = await import(CONFIG.COINS_PATH).catch(() => ({ COINS: [] }));
            state.COINS = (registry.COINS || []).filter(c => c && c.symbol).map(c => ({
                ...c,
                symbol: normalizeSymbol(c.symbol),
                name: String(c.name || c.symbol),
                wallet: c.wallet !== false
            }));
            state.coinsReady = true;
            return true;
        } catch (error) {
            console.error(CONFIG.LOG_PREFIX, "Coin registry failed", error);
            return false;
        }
    }

    function getCoin(symbol) {
        return state.COINS.find(c => c.symbol === normalizeSymbol(symbol)) || null;
    }

    function getWalletCoins() {
        return state.COINS.filter(c => c.wallet !== false);
    }

    function buildAssetCard(asset) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "wallet-asset-card";
        card.dataset.symbol = asset.symbol;
        card.setAttribute("aria-label", `Open ${asset.name} wallet actions`);

        const icon = document.createElement("img");
        icon.className = "wallet-asset-icon";
        icon.src = (window.BLOXIO_ICONS && asset.symbol) 
            ? BLOXIO_ICON.token(asset.symbol, asset.icon || "") 
            : (asset.icon || "/assets/images/coins/bx.png");
        icon.alt = "";
        icon.loading = "lazy";
        icon.onerror = () => { icon.src = "/assets/images/coins/bx.png"; };

        const meta = document.createElement("span");
        meta.className = "asset-meta";
        meta.innerHTML = `<strong>${asset.name}</strong><span>${asset.symbol}</span>`;

        const balanceWrap = document.createElement("span");
        balanceWrap.className = "asset-balance-wrap";
        const balance = document.createElement("strong");
        balance.className = "asset-balance";
        balance.textContent = state.authenticated 
            ? `${formatAmount(state.balances[asset.symbol] || 0, 4)} ${asset.symbol}` 
            : "—";
        
        balanceWrap.appendChild(balance);

        card.append(icon, meta, balanceWrap);
        return card;
    }

    function renderAssets() {
        const container = $("walletAssetsContainer");
        if (!container) return;

        let assets = getWalletCoins();
        if (state.activeGroup !== "all") {
            assets = assets.filter(c => c.category === state.activeGroup || (state.activeGroup === "main" && !c.category));
        }
        if (state.search) {
            const q = state.search.toLowerCase();
            assets = assets.filter(c => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
        }

        const fragment = document.createDocumentFragment();
        assets.forEach(asset => fragment.appendChild(buildAssetCard(asset)));
        container.replaceChildren(fragment);
    }

    function renderWalletTotal() {
        let totalEUR = 0;
        Object.entries(state.balances).forEach(([sym, bal]) => {
            const price = safeNumber(state.prices[sym], 0);
            totalEUR += safeNumber(bal, 0) * price;
        });

        setText("walletTotal", state.authenticated ? formatEUR(totalEUR) : "—");
        setText("walletPnL", "€0.00");
    }

    /* ======================================================================
       06. SYNC & WEBSOCKET
    ====================================================================== */

    async function syncWallet() {
        if (state.syncing || !isAuthenticated()) return;
        state.syncing = true;
        state.authenticated = true;
        const version = ++state.requestVersion;

        try {
            const data = await request("get", CONFIG.API.WALLET);
            if (version !== state.requestVersion) return;

            if (data.balances) state.balances = data.balances;
            if (data.prices) state.prices = data.prices;
            if (Array.isArray(data.transactions)) state.transactions = data.transactions;
            
            state.lastSync = new Date();
            renderAssets();
            renderWalletTotal();

        } catch (error) {
            console.warn(CONFIG.LOG_PREFIX, "Sync failed", error);
            if (/401|unauthorized/i.test(error.message)) handleLogout();
        } finally {
            state.syncing = false;
        }
    }

    function connectWS() {
        if (!window.WS || state.ws) return;
        state.ws = window.WS;
        if (state.ws.connect) state.ws.connect();
        if (state.ws.subscribe) state.ws.subscribe("wallet");

        if (state.ws.on) {
            state.ws.on("wallet:update", (data) => {
                if (!isAuthenticated() || !data) return;
                if (data.balances) state.balances = data.balances;
                if (data.prices) state.prices = data.prices;
                renderAssets();
                renderWalletTotal();
            });
        }
    }

    /* ======================================================================
       07. PANELS & MODALS (Deposit/Withdraw/Transfer)
    ====================================================================== */

    function openPanel(id) {
        const panel = $(id);
        if (!panel) return;
        
        // Close others first
        document.querySelectorAll(".wallet-panel").forEach(p => p.classList.add("wallet-hidden"));
        
        panel.classList.remove("wallet-hidden");
        panel.classList.remove("hidden");
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function closePanel(id) {
        $(id)?.classList.add("wallet-hidden");
    }

    function closeAllPanels() {
        document.querySelectorAll(".wallet-panel").forEach(p => p.classList.add("wallet-hidden"));
    }

    /* ======================================================================
       08. EVENT BINDINGS (Actions, Menu, Keyboard)
    ====================================================================== */

    function bindActions() {
        if (state.actionsBound) return;
        state.actionsBound = true;

        document.addEventListener("click", (e) => {
            const t = e.target;

            // 1. Menu & Profile (New UI)
            if (t.closest("#mobileMenuBtn")) {
                document.querySelector(".desktop-sidebar")?.classList.toggle("mobile-open");
                return;
            }

            // 2. Open Panels (Deposit/Withdraw/Transfer)
            const openBtn = t.closest("[data-wallet-open]");
            if (openBtn) {
                if (!requireAuth()) return;
                openPanel(openBtn.dataset.walletOpen);
                return;
            }

            // 3. Close Panels
            const closeBtn = t.closest("[data-wallet-close]");
            if (closeBtn) {
                closePanel(closeBtn.dataset.walletClose);
                return;
            }

            // 4. Asset Cards (Open Quick Sheet)
            const card = t.closest(".wallet-asset-card");
            if (card) {
                state.activeAsset = getCoin(card.dataset.symbol);
                const sheet = $("walletQuickSheet");
                if (sheet && state.activeAsset) {
                    setText("walletQuickAssetName", `${state.activeAsset.name} (${state.activeAsset.symbol})`);
                    sheet.classList.remove("wallet-hidden");
                }
                return;
            }

            // 5. Close Quick Sheet
            if (t.closest("[data-wallet-close-sheet]") || (t.id === "walletQuickSheet")) {
                $("walletQuickSheet")?.classList.add("wallet-hidden");
                return;
            }
        });

        // Keyboard ESC to close
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closeAllPanels();
                $("walletQuickSheet")?.classList.add("wallet-hidden");
            }
        });
    }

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
            $(id)?.addEventListener("click", () => {
                state.activeGroup = group;
                Object.keys(tabs).forEach(tabId => {
                    toggleClass($(tabId), "active", tabId === id);
                });
                renderAssets();
            });
        });
    }

    function bindSearch() {
        if (state.searchBound) return;
        state.searchBound = true;
        $("walletAssetSearch")?.addEventListener("input", (e) => {
            state.search = e.target.value.trim();
            renderAssets();
        });
    }

    /* ======================================================================
       09. INITIALIZATION & LIFECYCLE
    ====================================================================== */

    function handleLogin() {
        if (!isAuthenticated()) return;
        state.authenticated = true;
        syncWallet();
        connectWS();
    }

    function handleLogout() {
        state.authenticated = false;
        state.balances = {};
        state.prices = {};
        state.transactions = [];
        renderAssets();
        renderWalletTotal();
    }

    async function init() {
        if (state.initialized || state.initializing) return;
        state.initializing = true;

        try {
            await loadCoins();
            
            // Populate Selects (Deposit/Withdraw)
            const walletCoins = getWalletCoins();
            ["depositAsset", "withdrawAsset", "transferAsset"].forEach(id => {
                const sel = $(id);
                if (!sel) return;
                sel.innerHTML = walletCoins.map(c => `<option value="${c.symbol}">${c.symbol} — ${c.name}</option>`).join("");
            });

            bindActions();
            bindCategories();
            bindSearch();

            if (isAuthenticated()) {
                handleLogin();
            } else {
                handleLogout();
            }

            state.initialized = true;
            console.log(CONFIG.LOG_PREFIX, "V4 Ready");

        } catch (error) {
            console.error(CONFIG.LOG_PREFIX, "Init failed", error);
        } finally {
            state.initializing = false;
        }
    }

    // Expose API
    window.WALLET = {
        init,
        sync: syncWallet,
        openPanel,
        closePanel,
        getState: () => ({ ...state })
    };

    // Boot
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();
