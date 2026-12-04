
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
   BLOXIO WALLET ENGINE — V3
   Unified Wallet • Assets • Portfolio • Transactions • API • WebSocket
   IMPORTANT:
   This file manages the wallet frontend.
   Financial operations require valid backend API endpoints.
========================================================================== */

(function () {
    "use strict";

    /* ======================================================================
       01. CONFIGURATION
    ====================================================================== */

    const CONFIG = Object.freeze({
        COINS_PATH: "./data/coins.js",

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

        DEFAULT_ASSET: "BX",

        LOG_PREFIX: "[BLOXIO WALLET]"
    });


    /* ======================================================================
       02. DOM HELPERS
    ====================================================================== */

    const $ = id => document.getElementById(id);

    const exists = element =>
        element instanceof Element;

    const setText = (id, value) => {
        const element = $(id);

        if (element) {
            element.textContent = String(value ?? "");
        }
    };

    const show = element => {
        if (!element) return;

        element.classList.remove("hidden");
        element.classList.remove("wallet-hidden");
    };

    const hide = element => {
        if (!element) return;

        element.classList.add("wallet-hidden");
    };

    const toggleClass = (
        element,
        className,
        enabled
    ) => {
        if (element) {
            element.classList.toggle(
                className,
                Boolean(enabled)
            );
        }
    };


    /* ======================================================================
       03. APPLICATION STATE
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
       04. NORMALIZATION
    ====================================================================== */

    function safeNumber(value, fallback = 0) {
        const number = Number(value);

        return Number.isFinite(number)
            ? number
            : fallback;
    }


    function normalizeSymbol(symbol) {
        return String(symbol || "")
            .trim()
            .toUpperCase();
    }


    function normalizeBalances(input) {
        if (
            !input ||
            typeof input !== "object" ||
            Array.isArray(input)
        ) {
            return {};
        }

        const result = {};

        Object.entries(input).forEach(
            ([symbol, amount]) => {
                const key = normalizeSymbol(symbol);

                if (!key) return;

                const value = safeNumber(amount, NaN);

                if (Number.isFinite(value)) {
                    result[key] = value;
                }
            }
        );

        return result;
    }


    function normalizePrices(input, usdToEur = 0) {
        if (!input || typeof input !== "object" || Array.isArray(input)) return {};
        const result = {};
        state.priceCurrencies = {};
        Object.entries(input).forEach(([symbol, priceData]) => {
            const key = normalizeSymbol(symbol);
            if (!key) return;
            let raw = priceData;
            // The existing Wallet API historically exposed plain numeric prices as USD.
            let currency = "USD";
            if (priceData && typeof priceData === "object") {
                if (priceData.eur != null) { raw = priceData.eur; currency = "EUR"; }
                else if (priceData.usd != null) { raw = priceData.usd; currency = "USD"; }
                else { raw = priceData.price ?? priceData.last ?? priceData.close; currency = String(priceData.currency || "USD").toUpperCase(); }
            }
            let price = safeNumber(raw, NaN);
            if (!Number.isFinite(price) || price < 0) return;
            if (currency === "USD") {
                if (!(usdToEur > 0)) return;
                price *= usdToEur;
            } else if (currency !== "EUR") return;
            result[key] = price;
            state.priceCurrencies[key] = "EUR";
        });
        return result;
    }

    function normalizeTransactions(input) {
        if (!Array.isArray(input)) {
            return [];
        }

        return input
            .filter(item =>
                item &&
                typeof item === "object"
            )
            .slice(0, CONFIG.MAX_TRANSACTIONS);
    }


    function normalizeResponse(response) {
        if (
            !response ||
            typeof response !== "object"
        ) {
            throw new Error("Invalid server response");
        }

        if (response.error) {
            const message =
                typeof response.error === "object"
                    ? response.error.message
                    : response.error;

            throw new Error(
                message || "Request failed"
            );
        }

        if (response.success === false) {
            throw new Error(
                response.message ||
                "Request failed"
            );
        }

        if (
            response.data &&
            typeof response.data === "object"
        ) {
            return response.data;
        }

        return response;
    }


    /* ======================================================================
       05. AUTHENTICATION
    ====================================================================== */

    function getToken() {
        try {
            if (
                window.API &&
                typeof window.API.token === "function"
            ) {
                return window.API.token() || "";
            }

            return (
                localStorage.getItem("accessToken") ||
                localStorage.getItem("token") ||
                ""
            );

        } catch (error) {
            console.warn(
                CONFIG.LOG_PREFIX,
                "Unable to read authentication token",
                error
            );

            return "";
        }
    }


    function isAuthenticated() {
        return Boolean(getToken());
    }


    function requireAuth() {
        if (isAuthenticated()) {
            state.authenticated = true;
            return true;
        }

        state.authenticated = false;

        notify("Please login to use your wallet", "warning");

        if (
            window.AUTH &&
            typeof window.AUTH.openAuth === "function"
        ) {
            window.AUTH.openAuth("login");

        } else {
            $("headerLoginBtn")?.click();
        }

        return false;
    }


    /* ======================================================================
       06. NOTIFICATIONS
    ====================================================================== */

    function notify(message, type = "info") {
        const element = $("walletStatus");

        if (!element) {
            console.info(
                CONFIG.LOG_PREFIX,
                message
            );

            return;
        }

        element.textContent = String(message);

        element.dataset.state = type;

        element.classList.remove("hidden");

        clearTimeout(state.notificationTimer);

        state.notificationTimer = setTimeout(() => {
            element.classList.add("hidden");
        }, 3500);
    }


    function setStatus(id, message, type = "info") {
        const element = $(id);

        if (!element) return;

        element.textContent = String(message);

        element.dataset.state = type;

        element.classList.remove("hidden");
    }


    function clearStatus(id) {
        const element = $(id);

        if (!element) return;

        element.textContent = "";
        element.classList.add("hidden");
    }


    /* ======================================================================
       07. COIN REGISTRY
    ====================================================================== */

    async function loadCoins() {
        if (state.coinsReady) {
            return true;
        }

        try {
            const registry = await import(
                CONFIG.COINS_PATH
            );

            if (!Array.isArray(registry.COINS)) {
                throw new Error(
                    "COINS registry must be an array"
                );
            }

            state.COINS = registry.COINS.filter(
                coin =>
                    coin &&
                    typeof coin.symbol === "string" &&
                    coin.symbol.trim() !== ""
            ).map(coin => ({
                ...coin,

                symbol: normalizeSymbol(coin.symbol),

                name: String(
                    coin.name || coin.symbol
                ),

                wallet: coin.wallet !== false
            }));

            state.coinsReady = true;

            console.info(
                CONFIG.LOG_PREFIX,
                "Coin registry loaded:",
                state.COINS.length
            );

            return true;

        } catch (error) {
            console.error(
                CONFIG.LOG_PREFIX,
                "Coin registry failed:",
                error
            );

            notify(
                "Unable to load wallet assets",
                "error"
            );

            return false;
        }
    }


    function getCoin(symbol) {
        const key = normalizeSymbol(symbol);

        if (!key) return null;

        return state.COINS.find(
            coin => coin.symbol === key
        ) || null;
    }


    function getWalletCoins() {
        return state.COINS.filter(
            coin => coin.wallet !== false
        );
    }


    function getSwapCoins() {
        return state.COINS.filter(
            coin => coin.swap !== false
        );
    }


    /* ======================================================================
       08. BALANCES AND PRICES
    ====================================================================== */

    function getBalance(symbol) {
        const key = normalizeSymbol(symbol);

        return safeNumber(
            state.balances[key],
            0
        );
    }


    function getPrice(symbol) {
        const key = normalizeSymbol(symbol);

        if (
            Object.prototype.hasOwnProperty.call(
                state.prices,
                key
            )
        ) {
            return safeNumber(
                state.prices[key],
                0
            );
        }

        const coin = getCoin(key);

        return coin
            ? safeNumber(coin.price, 0)
            : 0;
    }


    function getAssetValue(symbol) {
        return (
            getBalance(symbol) *
            getPrice(symbol)
        );
    }


    function formatAmount(
        value,
        digits = 4
    ) {
        const number = safeNumber(value, 0);

        return new Intl.NumberFormat(
            "en-US",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: digits
            }
        ).format(number);
    }


    function formatEUR(value) {
        return new Intl.NumberFormat("en-IE", { style:"currency", currency:"EUR", minimumFractionDigits:2, maximumFractionDigits:2 }).format(safeNumber(value,0));
    }

    function getAssetValueEUR(symbol) {
        const key = normalizeSymbol(symbol);
        const price = safeNumber(state.prices[key], NaN);
        return Number.isFinite(price) ? getBalance(key) * price : null;
    }

    /* ======================================================================
       09. ASSET FILTERS
    ====================================================================== */

    function getGroupAssets() {
        const coins = getWalletCoins();

        switch (state.activeGroup) {

            case "main":
                return coins.filter(
                    coin => coin.category === "main"
                );

            case "market":
                return coins.filter(
                    coin => coin.market === true
                );

            case "stable":
                return coins.filter(
                    coin =>
                        coin.type === "stable" ||
                        coin.category === "stable"
                );

            case "defi": {
                const defiSymbols = new Set([
                    "AAVE",
                    "UNI",
                    "MKR",
                    "SNX",
                    "1INCH",
                    "YFI",
                    "CAKE",
                    "GMX"
                ]);

                return coins.filter(
                    coin =>
                        coin.type === "defi" ||
                        coin.category === "defi" ||
                        defiSymbols.has(coin.symbol)
                );
            }

            case "gaming":
                return coins.filter(
                    coin =>
                        coin.casino === true ||
                        coin.category === "gaming"
                );

            case "all":
                return coins;

            default:
                return coins.filter(
                    coin => coin.category === "main"
                );
        }
    }


    function getVisibleAssets() {
        let assets = getGroupAssets();

        if (!state.search) {
            return assets;
        }

        const query = state.search.toLowerCase();

        return assets.filter(coin => {
            const symbol =
                String(coin.symbol || "").toLowerCase();

            const name =
                String(coin.name || "").toLowerCase();

            return (
                symbol.includes(query) ||
                name.includes(query)
            );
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

        const balanceWrap = document.createElement("span");
        balanceWrap.className = "asset-balance-wrap";
        const balance = document.createElement("strong");
        balance.className = "asset-balance";
        balance.textContent = state.authenticated
            ? `${formatAmount(getBalance(asset.symbol), 6)} ${asset.symbol}`
            : "—";
        balanceWrap.appendChild(balance);

        const eurValue = state.authenticated ? getAssetValueEUR(asset.symbol) : null;
        if (eurValue != null) {
            const value = document.createElement("small");
            value.className = "asset-value-eur";
            value.textContent = formatEUR(eurValue);
            balanceWrap.appendChild(value);
        }

        card.append(icon, meta, balanceWrap);
        return card;
    }

    /* ======================================================================
       11. ASSET RENDERING
    ====================================================================== */

    function renderAssets() {
        const container = $("walletAssetsContainer");

        if (!container) return;

        const assets = getVisibleAssets();

        const fragment =
            document.createDocumentFragment();

        assets.forEach(asset => {
            fragment.appendChild(
                buildAssetCard(asset)
            );
        });

        container.replaceChildren(fragment);

        updateAssetCount(assets);
    }


    function updateAssetCount(assets) {
        setText(
            "walletAssetCount",
            assets.length
        );

        const active = assets.filter(
            asset =>
                getBalance(asset.symbol) > 0
        ).length;

        setText(
            "walletActiveAssets",
            state.authenticated
                ? active
                : "—"
        );
    }


    /* ======================================================================
       12. PORTFOLIO OVERVIEW
    ====================================================================== */

    function calculatePortfolio() {
        let total = 0;
        let active = 0;

        Object.entries(state.balances).forEach(
            ([symbol, balance]) => {
                const amount = safeNumber(balance, 0);

                if (amount > 0) {
                    active++;
                }

                const eurPrice = safeNumber(state.prices[normalizeSymbol(symbol)], NaN);
                if (Number.isFinite(eurPrice)) total += amount * eurPrice;
            }
        );

        return {
            total,
            active
        };
    }


    function renderWalletTotal() {
        const portfolio = calculatePortfolio();

        setText(
            "walletTotal",
            state.authenticated
                ? formatEUR(portfolio.total)
                : "—"
        );

        setText(
            "walletActiveAssets",
            state.authenticated
                ? portfolio.active
                : "—"
        );

        setText(
            "bal-bx",
            state.authenticated
                ? formatAmount(
                    getBalance("BX"),
                    4
                )
                : "—"
        );

        setText(
            "bal-xbc",
            state.authenticated
                ? formatAmount(
                    getBalance("XBC"),
                    4
                )
                : "—"
        );
        setText("walletHealth","100%");
    }


    /* ======================================================================
       13. PNL
    ====================================================================== */

    function renderPnL() {
        const element = $("walletPnL");

        if (!element) return;

        if (!state.authenticated) {
            element.textContent = "€0.00";
            return;
        }

        // No historical portfolio baseline is provided
        // by the current wallet API contract.
        // Therefore this is a neutral placeholder.
        element.textContent = "€0.00";
    }


    /* ======================================================================
       14. TRANSACTIONS
    ====================================================================== */

    function renderTransactions() {
        const container = $("walletTransactions");

        if (!container) return;

        container.replaceChildren();

        if (!state.authenticated) {
            const empty = document.createElement("div");

            empty.className = "wallet-empty-state";

            empty.textContent =
                "Login to view your recent activity.";

            container.appendChild(empty);

            return;
        }

        if (!state.transactions.length) {
            const empty = document.createElement("div");

            empty.className = "wallet-empty-state";

            empty.textContent =
                "No recent transactions.";

            container.appendChild(empty);

            return;
        }

        const fragment =
            document.createDocumentFragment();

        state.transactions
            .slice(0, CONFIG.MAX_TRANSACTIONS)
            .forEach(transaction => {
                const row = document.createElement("div");

                row.className = "wallet-transaction";

                const title =
                    document.createElement("strong");

                title.textContent =
                    transaction.type ||
                    transaction.action ||
                    "Transaction";

                const detail =
                    document.createElement("span");

                detail.textContent = [
                    transaction.asset ||
                    transaction.symbol ||
                    "",

                    transaction.amount ?? ""
                ].filter(Boolean).join(" ");

                row.append(title, detail);

                fragment.appendChild(row);
            });

        container.appendChild(fragment);
    }


    /* ======================================================================
       15. LAST SYNC
    ====================================================================== */

    function renderLastSync() {
        if (!state.lastSync) {
            setText("walletLastSync", "--");
            return;
        }

        const date = new Date(state.lastSync);

        setText(
            "walletLastSync",
            date.toLocaleTimeString()
        );
    }
