
/* =========================================================
   BLOXIO MARKET ENGINE V13.0
   public/bx/market.js
   - Secure Rendering & Validation
========================================================= */

"use strict";

(() => {
  if (window.MARKET?.__v13) return;

  /* =======================================================
     1. ICON ADAPTER
  ======================================================= */

  const ICON = (() => {
    const get = (type, code, options) => {
      const api = window.BLOXIO_ICONS;
      if (typeof api?.[type] !== "function") return "";

      try {
        return api[type](code, options) || "";
      } catch {
        return "";
      }
    };

    return Object.freeze({
      token: (code, fallback = "") =>
        get("token", code, { extension: "png" }) || fallback,

      commodity: (code, fallback = "") =>
        get("commodity", code) || fallback,

      action: (code, fallback = "") =>
        get("action", code) || fallback
    });
  })();

  /* =======================================================
     2. MARKET ASSETS
  ======================================================= */

  const PAIRS = (() => {
    const result = [];

    const add = (base, quote, group, name, icon) => {
      if (!base || !quote || base === quote) return;

      result.push({
        base,
        quote,
        group,
        name: name || base,
        icon: icon || ""
      });
    };

    const coin = s => `/assets/images/coins/${s.toLowerCase()}.png`;
    const company = s => `/assets/images/companies/${s.toLowerCase()}.png`;

    const metals = {
      XAU: "gold",
      XAG: "silver",
      XPT: "platinum",
      XPD: "palladium"
    };

    const metal = s =>
      `/assets/images/commodities/${metals[s] || s.toLowerCase()}.png`;

    add("BX", "USDT", "core", "Bloxio", coin("BX"));
    add("EUBX", "USDT", "core", "Bloxio Euro", coin("EUBX"));
    add("USDC", "EUBX", "core", "USD Coin", coin("USDC"));

    const crypto = [
      ["BTC", "Bitcoin"],
      ["ETH", "Ethereum"],
      ["BNB", "BNB"],
      ["XRP", "XRP"],
      ["ADA", "Cardano"],
      ["AVAX", "Avalanche"],
      ["DOT", "Polkadot"],
      ["LINK", "Chainlink"],
      ["LTC", "Litecoin"],
      ["BCH", "Bitcoin Cash"],
      ["TON", "Toncoin"],
      ["DOGE", "Dogecoin"],
      ["UNI", "Uniswap"],
      ["AAVE", "Aave"],
      ["MKR", "Maker"],
      ["TRX", "TRON"]
    ];

    for (const [symbol, name] of crypto) {
      const quotes = symbol === "BNB"
        ? ["BX", "EUBX"]
        : ["USDT", "USDC", "SOL", "BX", "EUBX"];

      quotes.forEach(quote =>
        add(symbol, quote, "crypto", name, coin(symbol))
      );
    }

    const platformAssets = [
      ...crypto.map(x => x[0]),
      "STR", "USDT", "USDC", "TUSD", "DAI", "SOL",
      "PI", "ZEC", "DASH", "XMR", "ATOM", "ARB",
      "APT", "FIL", "HBAR", "ICP", "NEAR", "NEO",
      "OP", "POL", "SUI", "VET", "ETC", "XLM",
      "ALGO", "XTZ", "FLOW", "WAVES", "KCS",
      "CAKE", "SNX", "1INCH", "YFI", "KSM",
      "CHZ", "APE", "PEPE", "SHIB", "BONK",
      "BAT", "ENJ", "INJ", "MASK", "GMX",
      "ICX", "QTUM", "HT", "BGB"
    ];

    [...new Set(platformAssets)]
      .filter(s => !["BX", "EUBX", "XBC"].includes(s))
      .forEach(s => {
        add(s, "BX", "crypto", s, coin(s));
        add(s, "EUBX", "crypto", s, coin(s));
      });

    const companies = [
      ["AMZN", "Amazon"],
      ["AAPL", "Apple"],
      ["BABA", "Alibaba"],
      ["COIN", "Coinbase"],
      ["GOOGL", "Google"],
      ["INTC", "Intel"],
      ["META", "Meta"],
      ["MSFT", "Microsoft"],
      ["NFLX", "Netflix"],
      ["NVDA", "Nvidia"],
      ["PLTR", "Palantir"],
      ["TSLA", "Tesla"]
    ];

    companies.forEach(([s, n]) => {
      add(s, "BX", "companies", n, company(s));
      add(s, "EUBX", "companies", n, company(s));
    });

    const commodities = [
      ["XAU", "Gold"],
      ["XAG", "Silver"],
      ["XPT", "Platinum"],
      ["XPD", "Palladium"],
      ["COPPER", "Copper"],
      ["OIL", "Crude Oil"],
      ["BRENT", "Brent Oil"],
      ["NG", "Natural Gas"],
      ["RHODIUM", "Rhodium"],
      ["IRIDIUM", "Iridium"]
    ];

    commodities.forEach(([s, n]) => {
      add(s, "BX", "commodities", n, metal(s));
      add(s, "EUBX", "commodities", n, metal(s));
    });

    const fans = [
      ["PSG", "Paris Saint-Germain", "psg.png"],
      ["BAR", "Barcelona", "bar.png"],
      ["JUV", "Juventus", "juv.png"],
      ["CITY", "Manchester City", "city.png"],
      ["AFC", "Arsenal", "afc.png"],
      ["ACM", "AC Milan", "acm.jpg"],
      ["INTER", "Inter Milan", "inter.jpg"],
      ["ATM", "Atletico Madrid", "atm.png"],
      ["ASR", "AS Roma", "asr.jpg"],
      ["GAL", "Galatasaray", "gal.jpg"],
      ["TRA", "Trabzonspor", "tra.jpg"],
      ["LAZIO", "Lazio", "lazio.png"]
    ];

    fans.forEach(([s, n, file]) => {
      const path = `/assets/images/fan-tokens/${file}`;

      ["BX", "EUBX", "USDT", "USDC"].forEach(q =>
        add(s, q, "fan-tokens", n, path)
      );
    });

    return Object.freeze(
      [...new Map(result.map(p => [
        `${p.base}_${p.quote}`, p
      ])).values()]
    );
  })();

  /* =======================================================
     3. CONFIGURATION
  ======================================================= */

  const CONFIG = Object.freeze({
    version: "13.0",

    defaultPair: "BX_USDT",
    defaultPrice: 45,

    endpoints: {
      price: "/market/price",
      prices: "/market/prices",
      orderbook: "/market/orderbook",
      trades: "/market/trades",
      candles: "/market/candles",
      stats: "/market/stats",
      limitOrder: "/market/order",
      marketOrder: "/market/market",
      cancel: "/market/cancel"
    },

    refreshInterval: 5000,
    requestTimeout: 12000,

    historyLimit: 50,
    depthLimit: 12,
    demoDepth: 12,

    tickerTTL: 30000,
    tickerBatchSize: 12,

    candlesLimit: 300,

    timeframes: [
      "1m", "5m", "15m",
      "1h", "4h", "1d",
      "1w", "1M"
    ]
  });

  /* =======================================================
     4. HELPERS
  ======================================================= */

  const $ = id => document.getElementById(id);

  const number = value => {
    if (value === null || value === undefined || value === "") {
      return 0;
    }

    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const format = (value, digits = 8) =>
    number(value).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits
    });

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const validArray = value =>
    Array.isArray(value) ? value : [];

  const safeImage = (value, fallback = "") => {
    const url = String(value || "").trim();

    if (
      url.startsWith("/") ||
      /^https?:\/\//i.test(url)
    ) {
      return url;
    }

    return fallback;
  };

  const pairKey = pair =>
    String(pair || "")
      .toUpperCase()
      .trim()
      .replace(/\//g, "_")
      .replace(/[-\s]/g, "_");

  const sleepFrame = callback =>
    requestAnimationFrame(callback);

  /* =======================================================
     5. MARKET ENGINE
  ======================================================= */

  const MARKET = {

    __v13: true,

    initialized: false,
    destroyed: false,

    loading: false,
    submitting: false,

    pair: CONFIG.defaultPair,
    displayPair: "BX/USDT",

    price: 0,
    prevPrice: 0,
    referencePrice: CONFIG.defaultPrice,

    volume: 0,
    change: 0,
    spread: 0,

    tradeSide: "buy",
    orderType: "limit",

    timeframe: "1m",

    marketMode: "spot",
    marketCategory: "crypto",

    orderBook: {
      asks: [],
      bids: []
    },

    orderBookDemo: false,

    trades: [],
    candles: [],

    pairTickerCache: Object.create(null),

    generation: 0,

    lastUpdate: null,
    lastError: null,

    heartbeat: null,
    chartTimer: null,
    searchTimer: null,

    chartReady: false,
    chartFallback: false,

    inflight: new Map(),
    listeners: [],
    wsListeners: [],

    tickerQueue: Promise.resolve(),

    /* =====================================================
       6. INITIALIZATION
    ===================================================== */

    init() {
      if (this.initialized) {
        this.refresh();
        return true;
      }

      this.initialized = true;
      this.destroyed = false;

      this.restoreSavedPair();

      this.bindEvents();

      this.renderBloxioPairs();
      this.updatePairUI();

      this.renderOrderBook();
      this.renderHistory();
      this.updateStats();

      this.updateConnectionStatus("loading");

      this.initChart();
      this.subscribeWS();

      this.refresh();
      this.refreshTrades();
      this.loadCandles();

      this.startHeartbeat();

      console.info(
        `[BLOXIO MARKET] V${CONFIG.version} READY`
      );

      this.dispatch("bloxio:market-ready", {
        version: CONFIG.version,
        pair: this.pair
      });

      return true;
    },

    /* =====================================================
       7. EVENT MANAGEMENT
    ===================================================== */

    listen(target, event, handler, options) {
      if (!target) return;

      target.addEventListener(event, handler, options);

      this.listeners.push({
        target,
        event,
        handler,
        options
      });
    },

    dispatch(name, detail = {}) {
      document.dispatchEvent(
        new CustomEvent(name, { detail })
      );
    },

    bindEvents() {
      this.bindAssets();
      this.bindSearch();
      this.bindPairSelect();
      this.bindTradeTabs();
      this.bindTradeForm();
      this.bindOrderTypeSelect();
      this.bindTradeInputs();
      this.bindMarketFilters();
      this.bindChartToolbar();
      this.bindMobileTabs();
      this.bindTradeModeTabs();
      this.bindTradeViewTabs();
      this.bindVisibility();
      this.bindAuthEvents();
    },

    bindAuthEvents() {
      this.listen(
        document,
        "bloxio:auth-changed",
        () => {
          this.dispatch("bloxio:market-auth-refresh", {});
        }
      );
    },

    /* =====================================================
       8. PAIR MANAGEMENT
    ===================================================== */

    restoreSavedPair() {
      try {
        const stored = localStorage.getItem(
          "bloxio:selectedMarketPair"
        );

        if (!stored) return;

        const normalized = this.normalizePair(stored);

        if (this.isValidPair(normalized)) {
          this.pair = normalized;
          this.displayPair = normalized.replace("_", "/");
        }
      } catch (error) {
        console.warn("[MARKET] Pair restore failed", error);
      }
    },

    normalizePair(value) {
      const raw = pairKey(value || this.pair);

      if (this.isValidPair(raw)) return raw;

      const parts = raw.split("_");

      if (parts.length === 2) return raw;

      const candidates = [...PAIRS].sort(
        (a, b) => b.base.length - a.base.length
      );

      for (const item of candidates) {
        if (raw === item.base + item.quote) {
          return `${item.base}_${item.quote}`;
        }
      }

      return raw;
    },

    isValidPair(pair) {
      return PAIRS.some(
        item => `${item.base}_${item.quote}` === pair
      );
    },

    connectPair(value) {
      const next = this.normalizePair(value);

      if (!this.isValidPair(next)) {
        this.notify("Unknown market pair", "error");
        return false;
      }

      if (next === this.pair) {
        this.refresh();
        return true;
      }

      this.generation++;

      this._abortAll();

      this.pair = next;
      this.displayPair = next.replace("_", "/");

      this.price = 0;
      this.prevPrice = 0;
      this.volume = 0;
      this.change = 0;
      this.spread = 0;

      this.orderBook = {
        asks: [],
        bids: []
      };

      this.orderBookDemo = false;

      this.trades = [];
      this.candles = [];

      this.updatePairUI();

      this.renderOrderBook();
      this.renderHistory();
      this.renderBloxioPairs();

      try {
        localStorage.setItem(
          "bloxio:selectedMarketPair",
          this.displayPair
        );
      } catch {}

      window.BXChart?.setPair?.(this.pair);

      this.dispatch("bloxio:market-pair-changed", {
        pair: this.pair,
        displayPair: this.displayPair
      });

      this.refresh();
      this.refreshTrades();
      this.loadCandles();

      return true;
    },

    updatePairUI() {
      const [base, quote] = this.displayPair.split("/");

      if ($("marketPair")) {
        $("marketPair").textContent = this.displayPair;
      }

      if ($("bxBaseSymbol")) {
        $("bxBaseSymbol").textContent = base;
      }

      if ($("bxQuoteSymbol")) {
        $("bxQuoteSymbol").textContent = quote;
      }

      if ($("bxTotalSymbol")) {
        $("bxTotalSymbol").textContent = quote;
      }

      if ($("tradeTitle")) {
        $("tradeTitle").textContent = `${base} Trading`;
      }

      const icon = $("tradeBaseIcon");

      if (icon) {
        icon.src = this.assetIconPath(base);
        icon.alt = base;
        icon.hidden = false;
      }

      if ($("tradeContractLabel")) {
        $("tradeContractLabel").textContent =
          this.marketMode === "futures"
            ? "Perpetual"
            : "Spot";
      }

      const select = $("tradePairSelect");

      if (select) {
        select.value = this.pair;
      }

      document.querySelectorAll(
        "#marketPairAssets .market-asset"
      ).forEach(button => {
        const active = button.dataset.pair === this.pair;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });

      this.refreshActionButton();
      this.updateStats();
    },

    assetIconPath(symbol, group = "") {
      const code = String(symbol || "").toUpperCase();

      const item = PAIRS.find(p => p.base === code);

      if (item?.icon) return item.icon;

      const aliases = {
        XAU: "gold",
        XAG: "silver",
        XPT: "platinum",
        XPD: "palladium"
      };

      const folder =
        group === "commodities"
          ? "commodities"
          : "coins";

      const name = aliases[code] || code.toLowerCase();

      if (folder === "commodities") {
        return ICON.commodity(
          code,
          `/assets/images/commodities/${name}.png`
        );
      }

      return ICON.token(
        code,
        `/assets/images/${folder}/${name}.png`
      );
    },

    /* =====================================================
       9. ASSET DIRECTORY
    ===================================================== */

    assetMarkup(symbol, name, icon) {
      const src = safeImage(
        icon || this.assetIconPath(symbol)
      );

      const label = escapeHTML(symbol);

      return `
        <span class="bx-token-icon">
          <img
            src="${escapeHTML(src)}"
            alt="${label}"
            loading="lazy"
            onerror="this.hidden=true;this.nextElementSibling.hidden=false"
          >
          <span hidden>${label.slice(0, 3)}</span>
        </span>
      `;
    },

    renderBloxioPairs() {
      const container = $("marketPairAssets");
      if (!container) return;

      const category = this.marketCategory;

      const all = PAIRS.filter(item =>
        item.group === category ||
        (
          category === "crypto" &&
          item.group === "core"
        )
      );

      const quote = $("bxMarketQuote")?.value || "ALL";

      const search = (
        $("marketSearch")?.value || ""
      ).trim().toLowerCase();

      const filtered = all.filter(item => {
        const matchesQuote =
          quote === "ALL" || item.quote === quote;

        const text = [
          item.base,
          item.quote,
          item.name
        ].join(" ").toLowerCase();

        return matchesQuote && text.includes(search);
      });

      container.innerHTML = filtered.map(item => {
        const key = `${item.base}_${item.quote}`;

        const selected = key === this.pair;
        const ticker = this.pairTickerCache[key] || {};

        const price = ticker.price > 0
          ? format(ticker.price)
          : "—";

        const change = Number.isFinite(ticker.change)
          ? `${ticker.change > 0 ? "+" : ""}${ticker.change.toFixed(2)}%`
          : "—";

        const changeClass =
          !Number.isFinite(ticker.change) || ticker.change === 0
            ? "is-neutral"
            : ticker.change > 0
              ? "is-positive"
              : "is-negative";

        const volume = ticker.volume > 0
          ? this.formatMarketVolume(ticker.volume)
          : "—";

        const categoryName = ({
          core: "Crypto",
          crypto: "Crypto",
          companies: "Stock",
          commodities: "Commodity",
          "fan-tokens": "Fan Token"
        })[item.group] || item.group;

        const name = item.name || item.base;

        return `
          <button
            type="button"
            class="market-asset bx-market-asset ${selected ? "active" : ""}"
            data-pair="${escapeHTML(key)}"
            aria-pressed="${selected}"
          >

            <span class="bx-market-card-identity">

              ${this.assetMarkup(item.base, name, item.icon)}

              <span class="bx-token-copy">
                <strong>${escapeHTML(name)}</strong>

                <small>
                  ${escapeHTML(item.base)}/${escapeHTML(item.quote)}
                  · ${escapeHTML(categoryName)}
                  ${this.marketMode === "futures" ? " · Perpetual" : ""}
                </small>
              </span>

            </span>

            <span class="bx-market-card-metrics">

              <span class="bx-market-metric bx-market-price-cell">
                <small>Last Price</small>
                <strong data-market-last="${escapeHTML(key)}">${price}</strong>
              </span>

              <span class="bx-market-metric bx-market-change-cell ${changeClass}">
                <small>24h Change</small>
                <strong data-market-change="${escapeHTML(key)}">${change}</strong>
              </span>

              <span class="bx-market-metric bx-market-volume-cell">
                <small>Volume</small>
                <strong data-market-volume="${escapeHTML(key)}">${volume}</strong>
              </span>

            </span>

          </button>
        `;
      }).join("");

      if (!filtered.length) {
        container.innerHTML =
          '<p class="market-empty">No markets match your filters.</p>';
      }

      const empty = $("bxMarketEmpty");

      if (empty) {
        empty.hidden = filtered.length > 0;
      }

      if ($("marketPairsTitle")) {
        $("marketPairsTitle").textContent =
          `${this.marketMode === "futures" ? "Futures" : "Spot"} markets`;
      }

      if ($("marketPairsCount")) {
        $("marketPairsCount").textContent =
          `${filtered.length} pairs`;
      }

      if ($("marketCategoryDescription")) {
        $("marketCategoryDescription").textContent = ({
          crypto: "Digital assets and spot trading pairs",
          "fan-tokens": "Football club Fan Tokens",
          companies: "Company markets quoted in BX and EUBX",
          commodities: "Precious metals and energy markets"
        })[category] || "Market listings";
      }

      this.loadPairTickers(filtered);
    },

    formatMarketVolume(value) {
      const n = number(value);

      if (n <= 0) return "—";

      return new Intl.NumberFormat(undefined, {
        notation: "compact",
        maximumFractionDigits: 2
      }).format(n);
    },

    /* =====================================================
       10. API LAYER
    ===================================================== */

    async apiGet(endpoint, params = {}, options = {}) {
      if (typeof window.API?.get !== "function") {
        throw new Error("API_UNAVAILABLE");
      }

      const query = new URLSearchParams();

      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          query.set(key, String(value));
        }
      });

      const url = endpoint +
        (query.toString() ? `?${query.toString()}` : "");

      return window.API.get(url, {
        auth: false,
        cache: false,
        signal: options.signal
      });
    },

    async apiPost(endpoint, payload) {
      if (typeof window.API?.post !== "function") {
        throw new Error("API_UNAVAILABLE");
      }

      return window.API.post(endpoint, payload, {
        auth: true,
        cache: false
      });
    },

    unwrap(response, key) {
      if (!response || typeof response !== "object") {
        throw new Error("INVALID_SERVER_RESPONSE");
      }

      if (response.error) {
        const message =
          typeof response.error === "string"
            ? response.error
            : response.error.message;

        throw new Error(message || "REQUEST_FAILED");
      }

      if (response.success === false) {
        throw new Error(response.message || "REQUEST_FAILED");
      }

      let data = response.data !== undefined
        ? response.data
        : response;

      if (key && data && data[key] !== undefined) {
        data = data[key];
      }

      return data;
    },

    async request(key, endpoint, params = {}) {
      this._abort(key);

      const controller = new AbortController();

      const entry = {
        controller,
        timer: null
      };

      this.inflight.set(key, entry);

      entry.timer = setTimeout(() => {
        controller.abort();
      }, CONFIG.requestTimeout);

      try {
        const response = await this.apiGet(
          endpoint,
          params,
          { signal: controller.signal }
        );

        return response;
      } finally {
        clearTimeout(entry.timer);

        if (this.inflight.get(key) === entry) {
          this.inflight.delete(key);
        }
      }
    },

    _abort(key) {
      const entry = this.inflight.get(key);

      if (!entry) return;

      clearTimeout(entry.timer);

      try {
        entry.controller.abort();
      } catch {}

      this.inflight.delete(key);
    },

    _abortAll() {
      for (const key of this.inflight.keys()) {
        this._abort(key);
      }
    },

    /* =====================================================
       11. TICKER SYSTEM
    ===================================================== */

    loadPairTickers(pairs = []) {
      const now = Date.now();

      const requested = validArray(pairs).filter(item => {
        const key = `${item.base}_${item.quote}`;
        const cache = this.pairTickerCache[key];

        return !cache ||
          now - cache.loadedAt > CONFIG.tickerTTL;
      });

      if (!requested.length) return this.tickerQueue;

      this.tickerQueue = this.tickerQueue
        .then(async () => {
          for (
            let i = 0;
            i < requested.length;
            i += CONFIG.tickerBatchSize
          ) {
            const batch = requested.slice(
              i,
              i + CONFIG.tickerBatchSize
            );

            if (this.destroyed) return;

            const success = await this.tryBatchTickers(batch);

            if (!success) {
              await Promise.allSettled(
                batch.map(item => this.loadOneTicker(item))
              );
            }
          }
        })
        .catch(error => {
          console.warn("[MARKET TICKERS]", error);
        });

      return this.tickerQueue;
    },

    async tryBatchTickers(pairs) {
      try {
        const keys = pairs.map(item =>
          `${item.base}_${item.quote}`
        ).join(",");

        const response = await this.request(
          "tickers",
          CONFIG.endpoints.prices,
          { pairs: keys }
        );

        const data = this.unwrap(response, "prices");

        const map = Array.isArray(data)
          ? Object.fromEntries(
              data.map(item => [
                item.pair || item.symbol,
                item
              ])
            )
          : data;

        if (!map || typeof map !== "object") return false;

        pairs.forEach(item => {
          const key = `${item.base}_${item.quote}`;

          if (map[key]) {
            this.applyTicker(key, map[key]);
          }
        });

        return true;
      } catch {
        return false;
      }
    },

    async loadOneTicker(item) {
      const key = `${item.base}_${item.quote}`;

      try {
        const response = await this.request(
          `ticker:${key}`,
          CONFIG.endpoints.price,
          { pair: key }
        );

        const data = this.unwrap(response, "price");

        this.applyTicker(
          key,
          typeof data === "object"
            ? data
            : { price: data }
        );
      } catch (error) {
        if (error.name !== "AbortError") {
          this.pairTickerCache[key] = {
            price: 0,
            change: NaN,
            volume: 0,
            loadedAt: Date.now()
          };
        }
      }
    },

    applyTicker(key, record) {
      if (!record || typeof record !== "object") return;

      const price = number(
        record.price ??
        record.last ??
        record.lastPrice
      );

      const rawChange =
        record.change24h ??
        record.change_percent ??
        record.change ??
        record.priceChangePercent;

      const rawVolume =
        record.volume24h ??
        record.quoteVolume24h ??
        record.quote_volume ??
        record.volume ??
        record.baseVolume;

      const change = rawChange == null || rawChange === ""
        ? NaN
        : Number(rawChange);

      const volume = rawVolume == null || rawVolume === ""
        ? NaN
        : Number(rawVolume);

      this.pairTickerCache[key] = {
        price: price > 0 ? price : 0,
        change: Number.isFinite(change) ? change : NaN,
        volume: Number.isFinite(volume) && volume > 0 ? volume : 0,
        loadedAt: Date.now()
      };

      const find = attr => {
        const nodes = document.querySelectorAll(`[${attr}]`);

        return [...nodes].find(
          node => node.getAttribute(attr) === key
        );
      };

      const priceNode = find("data-market-last");
      const changeNode = find("data-market-change");
      const volumeNode = find("data-market-volume");

      if (priceNode) {
        priceNode.textContent =
          price > 0 ? format(price) : "—";
      }

      if (changeNode) {
        changeNode.textContent =
          Number.isFinite(change)
            ? `${change > 0 ? "+" : ""}${change.toFixed(2)}%`
            : "—";

        const parent = changeNode.parentElement;

        parent?.classList.toggle(
          "is-positive",
          Number.isFinite(change) && change > 0
        );

        parent?.classList.toggle(
          "is-negative",
          Number.isFinite(change) && change < 0
        );

        parent?.classList.toggle(
          "is-neutral",
          !Number.isFinite(change) || change === 0
        );
      }

      if (volumeNode) {
        volumeNode.textContent =
          volume > 0 ? this.formatMarketVolume(volume) : "—";
      }

      this.updateIndexCards(key, price);
    },

    updateIndexCards(key, price) {
      const symbols = {
        BX_USDT: "bxIndexBX",
        EUBX_USDT: "bxIndexEUBX",
        BTC_USDT: "bxIndexBTC",
        ETH_USDT: "bxIndexETH",
        SOL_USDT: "bxIndexSOL"
      };

      const id = symbols[key];

      if (id && $(id)) {
        $(id).textContent = price > 0 ? format(price) : "—";
      }
    },

    /* =====================================================
       12. MARKET REFRESH
    ===================================================== */

    async refresh() {
      if (this.destroyed) return;

      const generation = this.generation;

      this.loading = true;

      const results = await Promise.allSettled([
        this.loadPrice(generation),
        this.loadOrderBook(generation),
        this.loadStats(generation)
      ]);

      if (
        generation !== this.generation ||
        this.destroyed
      ) {
        return;
      }

      const success = results.filter(
        item => item.status === "fulfilled"
      ).length;

      const status =
        success === 3
          ? "online"
          : success > 0
            ? "partial"
            : "offline";

      this.loading = false;

      this.updateConnectionStatus(status);
    },

    async loadPrice(generation = this.generation) {
      const response = await this.request(
        "price",
        CONFIG.endpoints.price,
        { pair: this.pair }
      );

      if (
        generation !== this.generation ||
        this.destroyed
      ) return;

      const data = this.unwrap(response, "price");

      const price = number(
        typeof data === "object"
          ? data.price ?? data.last ?? data.lastPrice
          : data
      );

      if (price <= 0) {
        throw new Error("INVALID_MARKET_PRICE");
      }

      this.prevPrice = this.price || price;
      this.price = price;

      this.lastUpdate = Date.now();
      this.lastError = null;

      this.updateStats();
      this.maybeRebuildDemoBook();

      return price;
    },

    async loadOrderBook(generation = this.generation) {
      try {
        const response = await this.request(
          "orderbook",
          CONFIG.endpoints.orderbook,
          { pair: this.pair }
        );

        if (
          generation !== this.generation ||
          this.destroyed
        ) return;

        const data = this.unwrap(response, "depth");
        const book = data?.depth || data;

        if (
          !Array.isArray(book?.asks) ||
          !Array.isArray(book?.bids)
        ) {
          throw new Error("INVALID_ORDERBOOK");
        }

        this.orderBook = {
          asks: this.normalizeBookRows(book.asks),
          bids: this.normalizeBookRows(book.bids)
        };

        this.orderBookDemo = false;

        this.renderOrderBook();

        return this.orderBook;
      } catch (error) {
        if (error.name === "AbortError") return;

        if (generation === this.generation) {
          this.renderOrderBook();
        }

        throw error;
      }
    },

    normalizeBookRows(rows) {
      return validArray(rows)
        .map(row => ({
          price: number(
            Array.isArray(row) ? row[0] : row.price
          ),

          amount: number(
            Array.isArray(row)
              ? row[1]
              : row.amount ?? row.quantity ?? row.size
          )
        }))
        .filter(row =>
          row.price > 0 &&
          row.amount > 0
        );
    },

    /* =====================================================
       13. ORDER BOOK
    ===================================================== */

    maybeRebuildDemoBook() {
      if (!this.orderBookDemo) return;

      const mid = number(this._demoMid);

      if (
        mid > 0 &&
        Math.abs(this.price - mid) / mid > 0.005
      ) {
        this.orderBook = {
          asks: [],
          bids: []
        };

        this.renderOrderBook();
      }
    },

    renderOrderBook() {
      const grid = $("orderBookGrid");

      if (!grid) return;

      const [base, quote] = this.displayPair.split("/");

      let asks = this.normalizeBookRows(
        this.orderBook.asks
      ).sort((a, b) => a.price - b.price);

      let bids = this.normalizeBookRows(
        this.orderBook.bids
      ).sort((a, b) => b.price - a.price);

      if (!asks.length && !bids.length) {
        const mid = number(this.price);

        if (mid > 0) {
          const step = Math.max(
            mid * 0.00035,
            0.00000001
          );

          asks = Array.from(
            { length: CONFIG.demoDepth },
            (_, i) => ({
              price: mid + step * (i + 1),
              amount: Number(
                (0.18 + ((i * 7) % 13) * 0.11).toFixed(6)
              )
            })
          );

          bids = Array.from(
            { length: CONFIG.demoDepth },
            (_, i) => ({
              price: Math.max(
                mid - step * (i + 1),
                mid * 0.5
              ),

              amount: Number(
                (0.22 + ((i * 5) % 11) * 0.13).toFixed(6)
              )
            })
          );

          this.orderBookDemo = true;
          this._demoMid = mid;
        }
      }

      asks = asks.slice(0, CONFIG.depthLimit);
      bids = bids.slice(0, CONFIG.depthLimit);

      if (!asks.length && !bids.length) {
        grid.innerHTML = `
          <div class="orderbook-heading">
            <span>Price</span>
            <span>Amount</span>
            <span>Total</span>
          </div>
          <div class="market-empty">
            Order book data unavailable
          </div>
        `;

        return;
      }

      const maxAmount = Math.max(
        1,
        ...asks.map(row => row.amount),
        ...bids.map(row => row.amount)
      );

      const renderRows = (rows, side) => {
        let total = 0;

        return rows.map(row => {
          total += row.amount;

          const width = Math.min(
            100,
            row.amount / maxAmount * 100
          );

          return `
            <div class="orderbook-row ${side}">
              <span class="orderbook-price">
                ${format(row.price, 8)}
              </span>

              <span class="orderbook-amount">
                ${format(row.amount, 6)}
              </span>

              <span class="orderbook-total">
                ${format(total * row.price, 4)}
              </span>

              <span
                class="orderbook-depth"
                style="width:${width.toFixed(2)}%"
              ></span>
            </div>
          `;
        }).join("");
      };

      const bestAsk = asks.length
        ? asks[0].price
        : 0;

      const bestBid = bids.length
        ? bids[0].price
        : 0;

      this.spread =
        bestAsk > 0 && bestBid > 0
          ? ((bestAsk - bestBid) / bestAsk) * 100
          : 0;

      grid.innerHTML = `
        <div class="orderbook-heading">
          <span>Price (${escapeHTML(quote)})</span>
          <span>Amount (${escapeHTML(base)})</span>
          <span>Total (${escapeHTML(quote)})</span>
        </div>

        <div class="orderbook-asks">
          ${renderRows(asks, "ask")}
        </div>

        <div class="orderbook-spread">
          <span>
            ${escapeHTML(this.displayPair)}
            ${this.orderBookDemo ? " · DEMO DATA" : ""}
          </span>

          <strong>
            ${format(this.price || this.referencePrice, 8)}
          </strong>
        </div>

        <div class="orderbook-bids">
          ${renderRows(bids, "bid")}
        </div>
      `;

      grid.classList.add("orderbook-enhanced");

      grid.dataset.demo = String(this.orderBookDemo);

      if ($("spread")) {
        $("spread").textContent =
          this.spread.toFixed(4) + "%";
      }

      this.updateIntel();

      this.dispatch("bloxio:market-depth", {
        pair: this.pair,
        displayPair: this.displayPair,
        asks: asks.map(row => [row.price, row.amount]),
        bids: bids.map(row => [row.price, row.amount]),
        spread: this.spread,
        demo: this.orderBookDemo
      });
    },

    /* =====================================================
       14. MARKET STATISTICS
    ===================================================== */

    async loadStats(generation = this.generation) {
      const response = await this.request(
        "stats",
        CONFIG.endpoints.stats,
        { pair: this.pair }
      );

      if (
        generation !== this.generation ||
        this.destroyed
      ) return;

      const data = this.unwrap(response, "stats");

      if (!data || typeof data !== "object") {
        throw new Error("INVALID_MARKET_STATS");
      }

      this.volume = number(
        data.volume ??
        data.quoteVolume ??
        data.totalVolume
      );

      const rawChange =
        data.change24h ??
        data.change ??
        data.priceChangePercent;

      if (rawChange !== undefined && rawChange !== null) {
        this.change = number(rawChange);
      }

      this.updateStats();

      return data;
    },

    updateStats() {
      const price = this.price > 0
        ? this.price
        : this.referencePrice;

      if ($("marketPrice")) {
        $("marketPrice").textContent = format(price);
      }

      if ($("marketVolume")) {
        $("marketVolume").textContent =
          this.formatMarketVolume(this.volume);
      }

      if ($("marketChange")) {
        const change = this.change;

        $("marketChange").textContent =
          `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;

        $("marketChange").classList.toggle(
          "positive",
          change > 0
        );

        $("marketChange").classList.toggle(
          "negative",
          change < 0
        );
      }

      if (
        this.orderType === "market" &&
        $("orderPrice")
      ) {
        $("orderPrice").value = format(price);
      }

      if ($("marketTooltip")) {
        $("marketTooltip").textContent =
          `${this.displayPair} ${format(price)}`;
      }

      this.updateOrderTotal();
      this.updateIntel();

      this.dispatch("bloxio:market-price", {
        pair: this.pair,
        displayPair: this.displayPair,
        price,
        change: this.change,
        volume: this.volume
      });
    },

    updateIntel() {
      const trend =
        this.change > 0
          ? "Bullish"
          : this.change < 0
            ? "Bearish"
            : "Neutral";

      const sentiment =
        this.change > 0
          ? "Positive"
          : this.change < 0
            ? "Negative"
            : "Stable";

      if ($("marketTrend")) {
        $("marketTrend").textContent = trend;
      }

      if ($("marketSentiment")) {
        $("marketSentiment").textContent = sentiment;
      }

      if ($("marketVolatility")) {
        $("marketVolatility").textContent =
          Math.abs(this.change) > 5
            ? "High"
            : Math.abs(this.change) > 1
              ? "Medium"
              : "Low";
      }

      if ($("marketLiquidity")) {
        const count =
          this.orderBook.asks.length +
          this.orderBook.bids.length;

        $("marketLiquidity").textContent =
          count > 10 ? "Available" : "Limited";
      }
    },

    /* =====================================================
       15. TRADE HISTORY
    ===================================================== */

    async refreshTrades() {
      const generation = this.generation;

      try {
        const response = await this.request(
          "trades",
          CONFIG.endpoints.trades,
          {
            pair: this.pair,
            limit: CONFIG.historyLimit
          }
        );

        if (
          generation !== this.generation ||
          this.destroyed
        ) return;

        const data = this.unwrap(response, "trades");

        if (!Array.isArray(data)) {
          throw new Error("INVALID_TRADES_RESPONSE");
        }

        this.trades = data.slice(0, CONFIG.historyLimit);

        this.renderHistory();

        return this.trades;
      } catch (error) {
        if (error.name !== "AbortError") {
          console.warn("[MARKET TRADES]", error);
          this.showEmptyHistory("Trade history unavailable");
        }
      }
    },

    renderHistory() {
      const grid = $("tradeHistoryGrid");

      if (!grid) return;

      if (!this.trades.length) {
        this.showEmptyHistory("No completed trades");
        return;
      }

      grid.innerHTML = this.trades
        .slice(0, CONFIG.historyLimit)
        .map(trade => {
          const side = String(
            trade.side || trade.type || "buy"
          ).toLowerCase();

          const price = number(trade.price);

          const amount = number(
            trade.amount ??
            trade.quantity
          );

          const rawTime =
            trade.time ??
            trade.timestamp ??
            trade.createdAt;

          const timestamp = rawTime
            ? Number.isFinite(Number(rawTime))
              ? new Date(
                  Number(rawTime) < 1e12
                    ? Number(rawTime) * 1000
                    : Number(rawTime)
                )
              : new Date(rawTime)
            : null;

          const time =
            timestamp && !Number.isNaN(timestamp.getTime())
              ? timestamp.toLocaleTimeString()
              : "--";

          return `
            <div class="trade-row ${side === "sell" ? "sell" : "buy"}">
              <span>${escapeHTML(time)}</span>
              <span>${escapeHTML(side.toUpperCase())}</span>
              <span>${format(price, 8)}</span>
              <span>${format(amount, 6)}</span>
            </div>
          `;
        }).join("");

      this.dispatch("bloxio:market-trades", {
        pair: this.pair,
        displayPair: this.displayPair,
        trades: this.trades
      });
    },

    showEmptyHistory(message) {
      const grid = $("tradeHistoryGrid");

      if (grid) {
        grid.innerHTML = `
          <div class="trade-empty">
            ${escapeHTML(message)}
          </div>
        `;
      }
    },

    /* =====================================================
       16. CHART & CANDLES
    ===================================================== */

    initChart() {
      const container = $("marketChart");

      if (!container) {
        this.chartFallback = true;
        return;
      }

      const initialize = () => {
        if (
          this.destroyed ||
          !window.BXChart ||
          this.chartReady
        ) return false;

        try {
          window.BXChart.init({
            container: "marketChart",
            pair: this.pair,
            timeframe: this.timeframe,
            theme: "dark",

            onReady: () => {
              if (this.destroyed) return;

              this.chartReady = true;
              this._pushChartData();
            }
          });

          return true;
        } catch (error) {
          console.warn("[MARKET CHART]", error);
          return false;
        }
      };

      if (initialize()) return;

      let attempts = 0;

      this.chartTimer = setInterval(() => {
        attempts++;

        if (initialize()) {
          clearInterval(this.chartTimer);
          this.chartTimer = null;
          return;
        }

        if (attempts >= 30) {
          clearInterval(this.chartTimer);
          this.chartTimer = null;

          this.chartFallback = true;

          this._renderChartFallback();

          this.notify(
            "Chart engine unavailable. Market data remains active.",
            "warning"
          );
        }
      }, 200);
    },

    async loadCandles() {
      const generation = this.generation;
      const timeframe = this.timeframe;

      try {
        const response = await this.request(
          "candles",
          CONFIG.endpoints.candles,
          {
            pair: this.pair,
            timeframe,
            limit: CONFIG.candlesLimit
          }
        );

        if (
          generation !== this.generation ||
          timeframe !== this.timeframe ||
          this.destroyed
        ) return;

        const data = this.unwrap(response, "candles");

        if (!Array.isArray(data)) {
          throw new Error("INVALID_CANDLES_RESPONSE");
        }

        this.candles = data;

        this.dispatch("bloxio:market-candles", {
          pair: this.pair,
          timeframe,
          currency: this.displayPair.split("/")[1],
          fixedReference: false,
          candles: this.candles
        });

        this._pushChartData();

        return data;
      } catch (error) {
        if (error.name !== "AbortError") {
          console.warn("[MARKET CANDLES]", error);
        }
      }
    },

    _pushChartData() {
      if (!window.BXChart || !this.candles.length) return;

      try {
        window.BXChart.setPair?.(this.pair);
        window.BXChart.setTimeframe?.(this.timeframe);
        window.BXChart.setData?.(this.candles);
        window.BXChart.resize?.();
      } catch (error) {
        console.warn("[MARKET CHART PUSH]", error);
      }
    },

    _renderChartFallback() {
      const container = $("marketChart");

      if (!container) return;

      container.innerHTML = `
        <div class="chart-fallback">
          Chart engine unavailable — live market data continues.
        </div>
      `;
    },

    setTimeframe(value) {
      if (!CONFIG.timeframes.includes(value)) return;

      if (value === this.timeframe) return;

      this.timeframe = value;

      this._abort("candles");

      window.BXChart?.setTimeframe?.(value);

      this.loadCandles();
    },

    /* =====================================================
       17. TRADING FORM
    ===================================================== */

    bindTradeTabs() {
      this.listen($("buyTab"), "click", () =>
        this.setTradeSide("buy")
      );

      this.listen($("sellTab"), "click", () =>
        this.setTradeSide("sell")
      );

      this.setTradeSide("buy");
    },

    setTradeSide(side) {
      if (!["buy", "sell"].includes(side)) return;

      this.tradeSide = side;

      const buy = $("buyTab");
      const sell = $("sellTab");

      buy?.classList.toggle("active", side === "buy");
      sell?.classList.toggle("active", side === "sell");

      buy?.setAttribute(
        "aria-pressed",
        String(side === "buy")
      );

      sell?.setAttribute(
        "aria-pressed",
        String(side === "sell")
      );

      this.refreshActionButton();
    },

    refreshActionButton() {
      const button = $("actionBtn");

      if (!button) return;

      button.textContent =
        `PLACE ${this.tradeSide.toUpperCase()} ORDER`;

      button.classList.toggle(
        "is-buy",
        this.tradeSide === "buy"
      );

      button.classList.toggle(
        "is-sell",
        this.tradeSide === "sell"
      );
    },

    bindOrderTypeSelect() {
      const select = $("bxOrderType");

      this.listen(select, "change", () => {
        const type = select.value;

        if (!["limit", "market"].includes(type)) return;

        this.orderType = type;

        const price = $("orderPrice");

        if (price) {
          price.disabled = type === "market";

          if (type === "market") {
            price.value = format(this.price);
          }
        }

        this.updateOrderTotal();
      });
    },

    bindTradeForm() {
      this.listen($("orderAmount"), "input", () =>
        this.updateOrderTotal()
      );

      this.listen($("orderPrice"), "input", () =>
        this.updateOrderTotal()
      );

      this.listen($("actionBtn"), "click", () =>
        this.executeTrade()
      );
    },

    bindTradeInputs() {
      const slider = $("bxTradePercent");

      this.listen(slider, "input", () => {
        const pct = Math.min(
          100,
          Math.max(0, number(slider.value))
        );

        if ($("tradePercentOutput")) {
          $("tradePercentOutput").textContent = `${pct}%`;
        }

        slider.style.setProperty(
          "--trade-progress",
          `${pct}%`
        );

        this.applyPercentToAmount(pct);
      });
    },

    getQuoteAvailableBalance() {
      const quote = this.displayPair.split("/")[1];

      const spot = window.BLOXIO_SPOT;

      if (spot?.balance) {
        const data = spot.balance;

        if (Array.isArray(data)) {
          const item = data.find(row =>
            String(row.asset || row.currency || "")
              .toUpperCase() === quote
          );

          return number(
            item?.available ??
            item?.free ??
            item?.balance
          );
        }

        if (typeof data === "object") {
          return number(
            data[quote]?.available ??
            data[quote]?.free ??
            data.available
          );
        }
      }

      return 0;
    },

    applyPercentToAmount(percent) {
      const pct = number(percent);

      if (pct <= 0) return;

      const available = this.getQuoteAvailableBalance();

      const price = this.orderType === "market"
        ? this.price
        : number($("orderPrice")?.value) || this.price;

      if (available <= 0 || price <= 0) {
        this.notify(
          "Quote asset balance is unavailable.",
          "warning"
        );
        return;
      }

      const amount = available * (pct / 100) / price;

      if ($("orderAmount")) {
        $("orderAmount").value =
          amount.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
      }

      this.updateOrderTotal();
    },

    updateOrderTotal() {
      const amount = number($("orderAmount")?.value);

      const price = this.orderType === "market"
        ? this.price
        : number($("orderPrice")?.value);

      const total = amount * price;

      if ($("orderTotal")) {
        $("orderTotal").value = format(total, 8);
      }

      return total;
    },

    /* =====================================================
       18. AUTHENTICATION
    ===================================================== */

    isAuthenticated() {
      if (window.AUTH?.state?.authenticated === true) {
        return true;
      }

      try {
        return Boolean(
          window.API?.token?.() ||
          localStorage.getItem("accessToken") ||
          localStorage.getItem("token")
        );
      } catch {
        return false;
      }
    },

    requireAuth() {
      if (this.isAuthenticated()) return true;

      this.notify(
        "Login required to place an order.",
        "warning"
      );

      if (window.AUTH?.openAuth) {
        window.AUTH.openAuth("login");
      } else if (window.AUTH?.showAuth) {
        window.AUTH.showAuth("login");
      } else {
        window.location.href = "/pages/auth.html#login";
      }

      return false;
    },

    /* =====================================================
       19. ORDER EXECUTION
    ===================================================== */

    async executeTrade() {
      if (this.submitting) return;

      if (!this.requireAuth()) return;

      const amount = number($("orderAmount")?.value);

      const price = this.orderType === "limit"
        ? number($("orderPrice")?.value)
        : 0;

      if (amount <= 0) {
        this.notify("Enter a valid amount.", "error");
        return;
      }

      if (
        this.orderType === "limit" &&
        price <= 0
      ) {
        this.notify("Enter a valid limit price.", "error");
        return;
      }

      if (
        this.orderType === "market" &&
        this.price <= 0
      ) {
        this.notify(
          "Live market price unavailable.",
          "error"
        );
        return;
      }

      const payload = {
        pair: this.pair,
        side: this.tradeSide,
        type: this.orderType,
        amount,
        timeInForce: $("bxTimeInForce")?.value || "GTC"
      };

      if (this.orderType === "limit") {
        payload.price = price;
      }

      if (
        !["GTC", "IOC", "FOK"].includes(payload.timeInForce)
      ) {
        this.notify("Invalid time in force.", "error");
        return;
      }

      if (this.marketMode === "futures") {
        const futures = window.BLOXIO_FUTURES;

        if (typeof futures?.submitOrder !== "function") {
          this.notify(
            "Futures engine is not loaded. No order was submitted.",
            "warning"
          );
          return;
        }

        payload.leverage = futures.leverage;
        payload.marginMode = futures.marginMode;

        const result = await futures.submitOrder(payload);

        if (result?.ok) {
          this.notify("Futures order submitted.", "success");
        }

        return result;
      }

      this.submitting = true;

      const button = $("actionBtn");

      const oldText = button?.textContent;

      if (button) {
        button.disabled = true;
        button.textContent = "Processing...";
        button.setAttribute("aria-busy", "true");
      }

      try {
        let result;

        if (
          typeof window.BLOXIO_SPOT?.submitOrder === "function"
        ) {
          result = await window.BLOXIO_SPOT.submitOrder(payload);

          if (!result?.ok) {
            throw new Error(
              result?.error || "ORDER_SUBMISSION_FAILED"
            );
          }
        } else {
          const endpoint =
            this.orderType === "limit"
              ? CONFIG.endpoints.limitOrder
              : CONFIG.endpoints.marketOrder;

          const response = await this.apiPost(
            endpoint,
            payload
          );

          result = this.unwrap(response, "order");
        }

        this.notify(
          "Order submitted successfully.",
          "success"
        );

        this.dispatch("bloxio:order-submitted", {
          pair: this.pair,
          side: this.tradeSide,
          order: result
        });

        if ($("orderAmount")) {
          $("orderAmount").value = "";
        }

        this.updateOrderTotal();

        await Promise.allSettled([
          this.refresh(),
          this.refreshTrades()
        ]);

        return {
          ok: true,
          order: result
        };
      } catch (error) {
        console.error("[MARKET ORDER]", error);

        this.notify(
          error.message || "Order submission failed.",
          "error"
        );

        this.dispatch("bloxio:market-error", {
          error: error.message
        });

        return {
          ok: false,
          error: error.message
        };
      } finally {
        this.submitting = false;

        if (button) {
          button.disabled = false;
          button.textContent = oldText || "PLACE ORDER";
          button.removeAttribute("aria-busy");
        }
      }
    },

    async cancelOrder(orderId) {
      if (!this.requireAuth()) return false;

      const id = Number(orderId);

      if (!Number.isInteger(id) || id <= 0) {
        this.notify("Invalid order ID.", "error");
        return false;
      }

      try {
        await this.apiPost(
          CONFIG.endpoints.cancel,
          { orderId: id }
        );

        this.notify("Order cancelled.", "success");

        await this.refresh();

        return true;
      } catch (error) {
        this.notify(
          error.message || "Cancel failed.",
          "error"
        );

        return false;
      }
    },

    /* =====================================================
       20. MARKET FILTERS
    ===================================================== */

    bindMarketFilters() {
      document.querySelectorAll(
        "[data-bx-market-mode]"
      ).forEach(button => {
        this.listen(button, "click", () => {
          const mode = button.dataset.bxMarketMode;

          if (!["spot", "futures"].includes(mode)) return;

          this.marketMode = mode;

          document.querySelectorAll(
            "[data-bx-market-mode]"
          ).forEach(item => {
            const active = item === button;

            item.classList.toggle("active", active);
            item.setAttribute(
              "aria-pressed",
              String(active)
            );
          });

          this.updatePairUI();
          this.renderBloxioPairs();
        });
      });

      document.querySelectorAll(
        "[data-market-category]"
      ).forEach(button => {
        this.listen(button, "click", () => {
          this.marketCategory =
            button.dataset.marketCategory || "crypto";

          document.querySelectorAll(
            "[data-market-category]"
          ).forEach(item => {
            const active = item === button;

            item.classList.toggle("active", active);
            item.setAttribute(
              "aria-selected",
              String(active)
            );
          });

          this.renderBloxioPairs();
        });
      });

      this.listen($("bxMarketQuote"), "change", () => {
        this.syncQuoteTriggerLabel();
        this.renderBloxioPairs();
      });

      this.listen($("marketBaseAssets"), "click", event => {
        const button = event.target.closest("[data-bx-category]");

        if (!button) return;

        this.marketCategory = button.dataset.bxCategory;

        this.renderBloxioPairs();
      });
    },

    syncQuoteTriggerLabel() {
      const select = $("bxMarketQuote");
      const label = $("bxQuoteValue");

      if (select && label) {
        label.textContent = select.value || "ALL";
      }
    },

    /* =====================================================
       21. PAIR SELECT & SEARCH
    ===================================================== */

    bindPairSelect() {
      const select = $("tradePairSelect");

      if (!select) return;

      if (
        [...select.options].some(
          option => option.value === this.pair
        )
      ) {
        select.value = this.pair;
      }

      this.listen(select, "change", () =>
        this.connectPair(select.value)
      );
    },

    bindSearch() {
      const input = $("marketSearch");

      if (!input) return;

      this.listen(input, "input", () => {
        clearTimeout(this.searchTimer);

        this.searchTimer = setTimeout(() => {
          this.renderBloxioPairs();
        }, 150);
      });
    },

    bindAssets() {
      this.listen($("marketPairAssets"), "click", event => {
        const button = event.target.closest(
          ".market-asset[data-pair]"
        );

        if (button) {
          this.connectPair(button.dataset.pair);
        }
      });
    },

    /* =====================================================
       22. CHART TOOLBAR
    ===================================================== */

    bindChartToolbar() {
      document.querySelectorAll(".chart-time").forEach(button => {
        this.listen(button, "click", () => {
          const timeframe =
            button.dataset.tf ||
            button.textContent.trim();

          if (!CONFIG.timeframes.includes(timeframe)) return;

          document.querySelectorAll(
            ".chart-time"
          ).forEach(item => {
            item.classList.toggle("active", item === button);
          });

          this.setTimeframe(timeframe);
        });
      });
    },

    /* =====================================================
       23. MOBILE TABS
    ===================================================== */

    bindMobileTabs() {
      document.querySelectorAll(
        "[data-trade-mobile-panel], .market-mobile-tab"
      ).forEach(tab => {
        this.listen(tab, "click", () => {
          document.querySelectorAll(
            "[data-trade-mobile-panel], .market-mobile-tab"
          ).forEach(item => {
            item.classList.remove("active");
            item.setAttribute("aria-selected", "false");
          });

          tab.classList.add("active");
          tab.setAttribute("aria-selected", "true");

          const panel = tab.dataset.tradeMobilePanel;

          if (panel) {
            document.querySelector(
              ".bx-trade-orderbook"
            )?.classList.toggle(
              "mobile-active",
              panel === "orderbook"
            );

            document.querySelector(
              ".bx-trade-recent"
            )?.classList.toggle(
              "mobile-active",
              panel === "recent"
            );
          }

          window.BXChart?.resize?.();
        });
      });
    },

    /* =====================================================
       24. TRADE MODE
    ===================================================== */

    bindTradeModeTabs() {
      document.querySelectorAll(
        "[data-bx-trade-mode]"
      ).forEach(button => {
        this.listen(button, "click", () => {
          const mode = button.dataset.bxTradeMode;

          if (!["spot", "futures"].includes(mode)) return;

          this.marketMode = mode;

          document.querySelectorAll(
            "[data-bx-trade-mode]"
          ).forEach(item => {
            const active = item === button;

            item.classList.toggle("active", active);
            item.setAttribute(
              "aria-pressed",
              String(active)
            );
          });

          if ($("tradeModeNotice")) {
            $("tradeModeNotice").hidden = mode !== "futures";
          }

          this.updatePairUI();
          this.renderBloxioPairs();
        });
      });
    },

    bindTradeViewTabs() {
      document.querySelectorAll(
        "[data-trade-view]"
      ).forEach(button => {
        this.listen(button, "click", () => {
          const view = button.dataset.tradeView;

          document.querySelectorAll(
            "[data-trade-view]"
          ).forEach(item => {
            const active = item === button;

            item.classList.toggle("active", active);
            item.setAttribute(
              "aria-selected",
              String(active)
            );
          });

          document.querySelector(
            ".bx-trade-workspace"
          )?.classList.toggle(
            "trade-chart-mode",
            view === "chart"
          );

          setTimeout(() => {
            if (!this.destroyed) {
              window.BXChart?.resize?.();
            }
          }, 50);
        });
      });
    },

    /* =====================================================
       25. WEBSOCKET
    ===================================================== */

    subscribeWS() {
      if (typeof window.WS?.on !== "function") return;

      const events = [
        "market:price",
        "market:depth",
        "market:trade",
        "market:candle",
        "market:kline",
        "market:update"
      ];

      events.forEach(event => {
        const handler = payload => {
          if (!payload || this.destroyed) return;

          if (
            payload.pair &&
            this.normalizePair(payload.pair) !== this.pair
          ) return;

          switch (event) {
            case "market:price": {
              const price = number(payload.price);

              if (price <= 0) return;

              this.prevPrice = this.price || price;
              this.price = price;
              this.lastUpdate = Date.now();

              this.updateStats();
              this.maybeRebuildDemoBook();

              break;
            }

            case "market:depth": {
              const depth = payload.depth || payload;

              const asks = this.normalizeBookRows(depth.asks);
              const bids = this.normalizeBookRows(depth.bids);

              this.orderBook = { asks, bids };
              this.orderBookDemo = false;

              this.renderOrderBook();

              break;
            }

            case "market:trade": {
              this.trades.unshift(payload);

              this.trades = this.trades.slice(
                0,
                CONFIG.historyLimit
              );

              this.renderHistory();

              break;
            }

            case "market:candle":
            case "market:kline": {
              const timeframe =
                payload.timeframe || this.timeframe;

              const candle =
                payload.candle ||
                payload.kline ||
                payload;

              this.dispatch("bloxio:market-candle", {
                pair: this.pair,
                timeframe,
                candle
              });

              break;
            }

            case "market:update": {
              this.refresh();
              break;
            }
          }
        };

        window.WS.on(event, handler);

        this.wsListeners.push({
          event,
          handler
        });
      });

      window.WS.subscribe?.("market");
    },

    /* =====================================================
       26. CONNECTION STATUS
    ===================================================== */

    updateConnectionStatus(status) {
      const system = $("systemStatus");

      if (system) {
        system.dataset.marketStatus = status;

        system.classList.toggle(
          "market-online",
          status === "online"
        );

        system.classList.toggle(
          "market-offline",
          status === "offline"
        );
      }

      const labels = {
        loading: "Connecting...",
        online: "Market Live",
        partial: "Partial Data",
        offline: "Market Offline"
      };

      const feeds = {
        loading: "Waiting for market feed...",
        online: "Live market feed",
        partial: "Partial market feed",
        offline: "Market feed offline"
      };

      if ($("marketConnectionStatus")) {
        $("marketConnectionStatus").textContent =
          labels[status] || status;
      }

      if ($("bxMarketFeedLabel")) {
        $("bxMarketFeedLabel").textContent =
          feeds[status] || status;

        $("bxMarketFeedLabel").dataset.state = status;
      }

      const overview = $("bxMarketOverviewFeedLabel");

      if (overview) {
        const label = overview.querySelector(
          ".bx-feed-label-text"
        );

        if (label) {
          label.textContent = feeds[status] || status;
        }

        overview.dataset.state = status;
      }
    },

    /* =====================================================
       27. HEARTBEAT & VISIBILITY
    ===================================================== */

    startHeartbeat() {
      clearInterval(this.heartbeat);

      this.heartbeat = setInterval(() => {
        if (this.destroyed || document.hidden) return;

        this.refresh();
        this.refreshTrades();
      }, CONFIG.refreshInterval);
    },

    bindVisibility() {
      this.listen(document, "visibilitychange", () => {
        if (
          document.hidden ||
          !this.initialized ||
          this.destroyed
        ) return;

        window.BXChart?.resize?.();

        this.refresh();
        this.refreshTrades();
        this.loadCandles();
      });
    },

    /* =====================================================
       28. NOTIFICATIONS
    ===================================================== */

    notify(message, type = "info") {
      const level = type === "error"
        ? "error"
        : "log";

      console[level]("[BLOXIO MARKET]", message);

      const status = $("marketStatus");

      if (status) {
        status.textContent = message;
        status.dataset.type = type;
        status.classList.remove("hidden");
        status.hidden = false;
      }

      this.dispatch("bloxio:market-message", {
        message,
        type
      });
    },

    /* =====================================================
       29. CLEANUP
    ===================================================== */

    destroy() {
      if (this.destroyed) return;

      this.destroyed = true;
      this.initialized = false;

      this.generation++;

      clearInterval(this.heartbeat);
      clearInterval(this.chartTimer);
      clearTimeout(this.searchTimer);

      this.heartbeat = null;
      this.chartTimer = null;
      this.searchTimer = null;

      this._abortAll();

      this.listeners.forEach(item => {
        item.target.removeEventListener(
          item.event,
          item.handler,
          item.options
        );
      });

      this.listeners = [];

      this.wsListeners.forEach(({ event, handler }) => {
        window.WS?.off?.(event, handler);
      });

      this.wsListeners = [];

      window.WS?.unsubscribe?.("market");

      window.BXChart?.destroy?.();

      this.chartReady = false;

      console.info("[BLOXIO MARKET] DESTROYED");
    },

    /* =====================================================
       30. PUBLIC STATE
    ===================================================== */

    getState() {
      return {
        version: CONFIG.version,

        pair: this.pair,
        displayPair: this.displayPair,

        price: this.price,
        previousPrice: this.prevPrice,

        volume: this.volume,
        change: this.change,
        spread: this.spread,

        tradeSide: this.tradeSide,
        orderType: this.orderType,
        marketMode: this.marketMode,

        timeframe: this.timeframe,

        orderBook: {
          asks: [...this.orderBook.asks],
          bids: [...this.orderBook.bids]
        },

        orderBookDemo: this.orderBookDemo,

        trades: [...this.trades],
        candles: [...this.candles],

        initialized: this.initialized,
        destroyed: this.destroyed,

        authenticated: this.isAuthenticated(),

        chartReady: this.chartReady,

        lastUpdate: this.lastUpdate,
        lastError: this.lastError
      };
    }
  };

  /* =======================================================
     31. GLOBAL EXPORT
  ======================================================= */

  window.MARKET = MARKET;
  window.BLOXIO_MARKET_PAIRS = PAIRS;

  window.BLOXIO_MARKET_CONFIG = CONFIG;

  /* =======================================================
     32. BOOTSTRAP
  ======================================================= */

  function bootMarket() {
    if (!window.MARKET) return;

    window.MARKET.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      bootMarket,
      { once: true }
    );
  } else {
    bootMarket();
  }

})();
