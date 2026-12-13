/* =========================================================
   BLOXIO MARKET ENGINE V12.0
   public/bx/market.js
   - Full Chart integration (BXChart lifecycle)
   - Real Order Book (live + demo fallback + sync)
   - AbortController for race-free fetches
   - Optimized WS handling
   - Resilient reconnect + visibility handling
========================================================= */
"use strict";

(() => {
  /* ========== Icon adapter (unchanged) ========== */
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

  /* ========== Constants (unchanged pairs) ========== */
  const BLOXIO_MARKET_PAIRS = Object.freeze((() => {
    const pairs = [];
    const add = (base, quote, group, name, icon, extra = {}) => {
      if (!base || !quote || base === quote) return;
      pairs.push({ base, quote, group, name, icon, ...extra });
    };
    const coinIcon = (s) => `/assets/images/coins/${s.toLowerCase()}.png`;
    const companyIcon = (s) => `/assets/images/companies/${s.toLowerCase()}.png`;
    const metalIcon = (s) => `/assets/images/commodities/${({ XAU:"gold",XAG:"silver",XPT:"platinum",XPD:"palladium" })[s]||s.toLowerCase()}.png`;

    add("BX","USDT","core","Bloxio",coinIcon("BX"));
    add("EUBX","USDT","core","Bloxio Euro",coinIcon("EUBX"));
    add("USDC","EUBX","core","USD Coin",coinIcon("USDC"));

    const crypto = [
      ["BTC","Bitcoin"],["ETH","Ethereum"],["BNB","BNB"],["XRP","XRP"],
      ["ADA","Cardano"],["AVAX","Avalanche"],["DOT","Polkadot"],["LINK","Chainlink"],
      ["LTC","Litecoin"],["BCH","Bitcoin Cash"],["TON","Toncoin"],["DOGE","Dogecoin"],
      ["UNI","Uniswap"],["AAVE","Aave"],["MKR","Maker"],["TRX","TRON"]
    ];
    for (const [s,n] of crypto) {
      const icon = coinIcon(s);
      const quotes = s === "BNB" ? ["BX","EUBX"] : ["USDT","USDC","SOL","BX","EUBX"];
      for (const q of quotes) add(s,q,"crypto",n,icon);
    }
    const platformAssets = [
      ...crypto.map(([s])=>s), "STR","USDT","USDC","TUSD","DAI","SOL","PI","ZEC","DASH","XMR",
      "ATOM","ARB","APT","FIL","HBAR","ICP","NEAR","NEO","OP","POL","SUI","VET","ETC","XLM",
      "ALGO","XTZ","FLOW","WAVES","KCS","CAKE","SNX","1INCH","YFI","KSM","CHZ","APE","PEPE",
      "SHIB","BONK","BAT","ENJ","INJ","MASK","GMX","ICX","QTUM","HT","BGB"
    ];
    for (const s of [...new Set(platformAssets)].filter(x=>!["BX","EUBX","XBC"].includes(x))) {
      const icon = coinIcon(s);
      add(s,"BX","crypto",s,icon);
      add(s,"EUBX","crypto",s,icon);
    }
    const companies = [
      ["AMZN","Amazon"],["AAPL","Apple"],["BABA","Alibaba"],["COIN","Coinbase"],
      ["GOOGL","Google"],["INTC","Intel"],["META","Meta"],["MSFT","Microsoft"],
      ["NFLX","Netflix"],["NVDA","Nvidia"],["PLTR","Palantir"],["TSLA","Tesla"]
    ];
    for (const [s,n] of companies) {
      const icon = companyIcon(s);
      add(s,"BX","companies",n,icon);
      add(s,"EUBX","companies",n,icon);
    }
    const commodities = [
      ["XAU","Gold"],["XAG","Silver"],["XPT","Platinum"],["XPD","Palladium"],
      ["COPPER","Copper"],["OIL","Crude Oil"],["BRENT","Brent Oil"],["NG","Natural Gas"],
      ["RHODIUM","Rhodium"],["IRIDIUM","Iridium"]
    ];
    for (const [s,n] of commodities) {
      const icon = metalIcon(s);
      add(s,"BX","commodities",n,icon);
      add(s,"EUBX","commodities",n,icon);
    }
    const fanTokens = [
      ["PSG","Paris Saint-Germain","psg.png"],["BAR","Barcelona","bar.png"],
      ["JUV","Juventus","juv.png"],["CITY","Manchester City","city.png"],
      ["AFC","Arsenal","afc.png"],["ACM","AC Milan","acm.jpg"],
      ["INTER","Inter Milan","inter.jpg"],["ATM","Atletico Madrid","atm.png"],
      ["ASR","AS Roma","asr.jpg"],["GAL","Galatasaray","gal.jpg"],
      ["TRA","Trabzonspor","tra.jpg"],["LAZIO","Lazio","lazio.png"]
    ];
    for (const [s,n,f] of fanTokens) {
      const icon = `/assets/images/fan-tokens/${f}`;
      for (const q of ["BX","EUBX","USDT","USDC"]) add(s,q,"fan-tokens",n,icon);
    }
    return [...new Map(pairs.map(p=>[`${p.base}_${p.quote}`,p])).values()];
  })();

  /* ========== Helpers (unchanged) ========== */
  const byId = (id) => document.getElementById(id);
  const number = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const format = (v, d=8) => number(v).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:d});
  const escapeHTML = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"})[c]);
  const safeUrl = (v, fb="") => {
    const raw = String(v || "").trim();
    if (!raw) return fb;
    if (/^(?:https?:)?\/\//i.test(raw)) return raw;
    if (raw.startsWith("/")) return raw;
    if (/^data:image\//i.test(raw)) return raw;
    return fb;
  };

  const CONFIG = {
    pair: "BX_USDT",
    displayPair: "BX/USDT",
    referencePrice: 45,
    endpoints: {
      price: "/market/price", prices: "/market/prices",
      orderbook: "/market/orderbook", trades: "/market/trades",
      candles: "/market/candles", stats: "/market/stats",
      limitOrder: "/market/order", marketOrder: "/market/market",
      cancel: "/market/cancel"
    },
    refreshInterval: 5000,
    historyLimit: 50,
    depthLimit: 12,          // ← زيادة عمق order book
    tickerTTL: 30000,
    tickerBatchSize: 12,
    requestTimeout: 12000,    // ← مهلة الطلب
    candlesLimit: 300,
    demoDepth: 12,            // ← عمق DEMO
    timeframes: ["1m","5m","15m","1h","4h","1d","1w","1M"]
  };

  /* ========== State ========== */
  const MARKET = {
    initialized: false,
    destroyed: false,
    loading: false,
    submitting: false,

    pair: CONFIG.pair,
    displayPair: CONFIG.displayPair,
    price: 0,
    referencePrice: CONFIG.referencePrice,
    prevPrice: 0,
    fixedReference: false,
    volume: 0,
    change: 0,
    spread: 0,

    tradeSide: "buy",
    orderType: "limit",
    timeframe: "1m",

    orderBook: { asks: [], bids: [] },
    orderBookDemo: false,
    trades: [],
    candles: [],

    heartbeat: null,
    listeners: [],
    generation: 0,

    lastUpdate: null,
    lastError: null,
    pairTickerCache: Object.create(null),
    tickerQueue: Promise.resolve(),

    marketMode: "spot",
    marketCategory: "crypto",

    // ← V12: Abort & chart lifecycle
    inflight: new Map(),
    chartReady: false,
    chartFallback: false,

    /* ========== Init ========== */
    init() {
      if (this.initialized) { this.refresh(); return true; }
      this.initialized = true;
      this.destroyed = false;

      this.restoreSavedPair();
      this.renderBloxioPairs();
      this.bindBloxioMarketFilters();
      this.bindAssets();
      this.bindSearch();
      this.bindPairSelect();
      this.bindTradeTabs();
      this.bindTradeForm();
      this.bindBloxioTradeInputs();
      this.bindChartToolbar();
      this.bindMobileTabs();
      this.bindOrderTypeSelect();
      this.bindVisibility();
      this.bindTradeModeTabs();
      this.bindTradeViewTabs();

      this.updatePairUI();
      this.renderOrderBook();
      this.renderHistory();
      this.updateStats();
      this.updateConnectionStatus("loading");

      this.refresh();
      this.refreshTrades();
      this.loadCandles();

      this.initChart();          // ← V12
      this.subscribeWS();
      this.startHeartbeat();

      console.log("[BLOXIO MARKET] V12.0 READY");
      return true;
    },

    /* ========== Chart lifecycle (NEW in V12) ========== */
    initChart() {
      const container = byId("marketChart");
      if (!container) { this.chartFallback = true; return; }

      const tryInit = () => {
        if (!window.BXChart) return false;
        try {
          window.BXChart.init({
            container: "marketChart",
            pair: this.pair,
            timeframe: this.timeframe,
            theme: "dark",
            onReady: () => { this.chartReady = true; this._pushChartData(); }
          });
          // fallback: some versions don't call onReady
          setTimeout(() => { this.chartReady = true; this._pushChartData(); }, 400);
          return true;
        } catch (err) {
          console.warn("[MARKET] Chart init failed", err);
          return false;
        }
      };

      if (!tryInit()) {
        // wait for BXChart to load (up to 6s)
        let tries = 0;
        const timer = setInterval(() => {
          tries++;
          if (tryInit() || tries > 30) {
            clearInterval(timer);
            if (tries > 30) {
              this.chartFallback = true;
              this._renderChartFallback();
              this.notify("Chart engine unavailable — data still live", "warning");
            }
          }
        }, 200);
      }
    },

    _pushChartData() {
      if (!window.BXChart || !this.candles.length) return;
      try {
        window.BXChart.setData?.(this.candles);
        window.BXChart.setPair?.(this.pair);
        window.BXChart.setTimeframe?.(this.timeframe);
        window.BXChart.resize?.();
      } catch (e) { console.warn("[MARKET] chart push", e); }
    },

    _renderChartFallback() {
      const el = byId("marketChart");
      if (!el) return;
      el.innerHTML = `<div class="chart-fallback" style="display:flex;align-items:center;justify-content:center;height:100%;color:#888;font-size:14px">
        Chart engine unavailable — live data continues
      </div>`;
    },

    /* ========== Pair Management ========== */
    restoreSavedPair() {
      let stored = null;
      try { stored = localStorage.getItem("bloxio:selectedMarketPair"); } catch (_) {}
      if (!stored) return;
      const normalized = this.normalizePair(stored);
      if (BLOXIO_MARKET_PAIRS.some(p => `${p.base}_${p.quote}` === normalized)) {
        this.pair = normalized;
        this.displayPair = normalized.replace("_","/");
      }
    },

    normalizePair(pair) {
      const raw = String(pair || CONFIG.displayPair).toUpperCase().trim();
      const withU = raw.replace("/","_");
      if (withU.includes("_")) {
        const [b,q] = withU.split("_");
        const m = BLOXIO_MARKET_PAIRS.find(p => p.base===b && p.quote===q);
        return m ? `${m.base}_${m.quote}` : withU;
      }
      const sorted = [...BLOXIO_MARKET_PAIRS].sort((a,b)=>b.base.length-a.base.length);
      for (const p of sorted) if (raw === `${p.base}${p.quote}`) return `${p.base}_${p.quote}`;
      return withU;
    },

    connectPair(pair) {
      const normalized = this.normalizePair(pair);
      if (!BLOXIO_MARKET_PAIRS.some(p => `${p.base}_${p.quote}` === normalized)) {
        this.notify(`Unknown market pair: ${pair}`, "error"); return;
      }
      if (normalized === this.pair) { this.refresh(); return; }

      // abort all in-flight
      this._abortAll();

      this.pair = normalized;
      this.displayPair = normalized.replace("_","/");
      this.fixedReference = false;
      try { localStorage.setItem("bloxio:selectedMarketPair", this.displayPair); } catch {}

      window.BXChart?.setPair?.(this.pair);

      this.generation++;
      this.price = 0;
      this.prevPrice = 0;
      this.volume = 0;
      this.change = 0;
      this.orderBook = { asks: [], bids: [] };
      this.orderBookDemo = false;
      this.trades = [];
      this.candles = [];

      this.updatePairUI();
      this.renderOrderBook();
      this.renderHistory();
      this.renderBloxioPairs();

      document.querySelectorAll("#marketPairAssets .market-asset").forEach(btn => {
        const active = btn.dataset.pair === normalized;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });

      this.dispatch("bloxio:market-pair-changed", { pair: this.pair, displayPair: this.displayPair });
      this.refresh();
      this.refreshTrades();
      this.loadCandles();
    },

    updatePairUI() {
      if (byId("marketPair")) byId("marketPair").textContent = this.displayPair;
      document.querySelectorAll(".market-asset").forEach(b => {
        b.classList.toggle("active", this.normalizePair(b.dataset.pair) === this.pair);
      });
      const [base, quote] = this.displayPair.split("/");
      if (byId("bxBaseSymbol")) byId("bxBaseSymbol").textContent = base || "BX";
      if (byId("bxQuoteSymbol")) byId("bxQuoteSymbol").textContent = quote || "USDT";
      if (byId("bxTotalSymbol")) byId("bxTotalSymbol").textContent = quote || "USDT";
      if (byId("tradeTitle")) byId("tradeTitle").textContent = `${base || "BX"} Trading`;

      const baseIcon = byId("tradeBaseIcon");
      if (baseIcon) {
        baseIcon.src = safeUrl(this.assetIconPath(base || "BX"));
        baseIcon.alt = base || "BX";
      }
      if (byId("tradeContractLabel")) {
        byId("tradeContractLabel").textContent = this.marketMode === "futures" ? "Perpetual" : "Spot";
      }
      this.refreshActionButton();
    },

    assetIconPath(symbol, group="") {
      const code = String(symbol || "").toUpperCase();
      const pair = BLOXIO_MARKET_PAIRS.find(item => item.base === code);
      if (pair?.icon) return pair.icon;
      const aliases = { XAU:"gold",XAG:"silver",XPT:"platinum",XPD:"palladium" };
      const key = aliases[code] || code.toLowerCase();
      const folder = group === "commodities" ? "commodities" : "coins";
      if (window.BLOXIO_ICONS) {
        return folder === "commodities"
          ? BLOXIO_ICON.commodity(code, `/assets/images/commodities/${key}.png`)
          : BLOXIO_ICON.token(code, `/assets/images/${folder}/${key}.png`);
      }
      return `/assets/images/${folder}/${key}.png`;
    },

    assetMarkup(symbol, name, icon) {
      const src = safeUrl(icon || this.assetIconPath(symbol));
      const safe = escapeHTML(symbol);
      return `<span class="bx-token-icon"><img src="${src}" alt="${safe}" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden>${safe.slice(0,3)}</span></span>`;
    },

    /* ========== Rendering ========== */
    renderBloxioPairs() {
      const pairs = byId("marketPairAssets");
      if (!pairs) return;
      const activeCategory = this.marketCategory;
      const all = BLOXIO_MARKET_PAIRS.filter(pair =>
        pair.group === activeCategory ||
        (activeCategory === "crypto" && (pair.group === "core" || pair.group === "crypto"))
      );
      const quoteFilter = byId("bxMarketQuote")?.value || "ALL";
      const visible = all.filter(p => quoteFilter === "ALL" || p.quote === quoteFilter);
      const query = (byId("marketSearch")?.value || "").trim().toLowerCase();
      const filtered = visible.filter(p => `${p.base}${p.quote} ${p.name}`.toLowerCase().includes(query));

      pairs.innerHTML = filtered.map(pair => {
        const key = `${pair.base}_${pair.quote}`;
        const selected = this.pair === key;
        const cached = this.pairTickerCache[key] || {};
        const shownPrice = cached.price > 0 ? format(cached.price, 8) : "—";
        const cv = Number.isFinite(cached.change) ? cached.change : null;
        const shownChange = cv === null ? "—" : `${cv > 0 ? "+" : ""}${cv.toFixed(2)}%`;
        const changeClass = cv === null ? "is-neutral" : cv > 0 ? "is-positive" : cv < 0 ? "is-negative" : "is-neutral";
        const shownVolume = cached.volume > 0 ? this.formatMarketVolume(cached.volume) : "—";
        const displayName = pair.name && pair.name.toLowerCase() !== pair.base.toLowerCase() ? pair.name : pair.base;
        const displayIcon = pair.icon || this.assetIconPath(pair.base, pair.group);
        const catLabel = ({ commodities:"Commodity","fan-tokens":"Fan Token",companies:"Stock",core:"Crypto",crypto:"Crypto" })[pair.group] || pair.group;

        return `<button type="button" class="market-asset bx-market-asset ${selected?"active":""}" data-pair="${key}" aria-pressed="${selected}">
          <span class="bx-market-card-identity">
            ${this.assetMarkup(pair.base, displayName, displayIcon)}
            <span class="bx-token-copy">
              <strong>${escapeHTML(displayName)}</strong>
              <small>${escapeHTML(pair.base)}/${escapeHTML(pair.quote)} · ${escapeHTML(catLabel)}${this.marketMode==="futures"?" · Perpetual":""}</small>
            </span>
          </span>
          <span class="bx-market-card-metrics">
            <span class="bx-market-metric bx-market-price-cell">
              <small>Last Price</small>
              <strong data-market-last="${key}">${shownPrice}</strong>
            </span>
            <span class="bx-market-metric bx-market-change-cell ${changeClass}">
              <small>24h Change</small>
              <strong data-market-change="${key}">${shownChange}</strong>
            </span>
            <span class="bx-market-metric bx-market-volume-cell">
              <small>Volume</small>
              <strong data-market-volume="${key}">${shownVolume}</strong>
            </span>
          </span>
        </button>`;
      }).join("") || `<p class="market-empty">No markets match your filters.</p>`;

      const empty = byId("bxMarketEmpty");
      if (empty) empty.hidden = filtered.length > 0;

      this.loadPairTickers(filtered);

      const title = byId("marketPairsTitle");
      const count = byId("marketPairsCount");
      const desc = byId("marketCategoryDescription");
      if (title) { title.textContent = `${this.marketMode==="futures"?"Futures":"Spot"} markets`; title.hidden=false; }
      if (count) { count.textContent = `${filtered.length} pairs`; count.hidden=false; }
      if (desc) {
        desc.textContent = this.marketMode==="futures"
          ? "Perpetual contract market list. Order execution depends on enabled backend support."
          : ({ crypto:"Digital assets and spot trading pairs","fan-tokens":"12 football club Fan Tokens",companies:"Company markets quoted only in BX and EUBX",commodities:"Precious metals and energy markets, including Rhodium and Iridium" })[this.marketCategory] || "Market listings";
        desc.hidden = false;
      }
    },

    formatMarketVolume(value) {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return "—";
      return new Intl.NumberFormat(undefined,{notation:"compact",maximumFractionDigits:2}).format(n);
    },

    /* ========== Tickers ========== */
    loadPairTickers(pairs=[]) {
      const now = Date.now();
      const requested = (Array.isArray(pairs)?pairs:[]).filter(p => {
        const k = `${p.base}_${p.quote}`;
        const c = this.pairTickerCache[k];
        if (!c || !c.loaded) return true;
        return (now - c.loadedAt) > CONFIG.tickerTTL;
      });
      if (!requested.length) return this.tickerQueue;
      this.tickerQueue = this.tickerQueue.then(async () => {
        const batch = await this.tryBatchTickers(requested);
        if (batch) return;
        for (let i=0;i<requested.length;i+=CONFIG.tickerBatchSize) {
          const slice = requested.slice(i,i+CONFIG.tickerBatchSize);
          await Promise.allSettled(slice.map(p => this.loadOneTicker(p)));
        }
      }).catch(e => console.warn("[MARKET TICKERS]", e));
      return this.tickerQueue;
    },

    async tryBatchTickers(pairs) {
      if (typeof window.API?.get !== "function") return false;
      try {
        const keys = pairs.map(p=>`${p.base}_${p.quote}`).join(",");
        const r = await this.apiGet(CONFIG.endpoints.prices, { pairs: keys }, { signal: this._signal("tickers") });
        const data = this.unwrap(r,"prices");
        const map = Array.isArray(data)
          ? Object.fromEntries(data.map(it=>[it.pair||it.symbol,it]))
          : (data && typeof data==="object" ? data : null);
        if (!map) return false;
        pairs.forEach(p=>{
          const k = `${p.base}_${p.quote}`;
          if (map[k]) this.applyTicker(k, map[k]);
        });
        return true;
      } catch { return false; }
    },

    async loadOneTicker(pair) {
      const k = `${pair.base}_${pair.quote}`;
      try {
        const r = await this.apiGet(CONFIG.endpoints.price, { pair: k }, { signal: this._signal("tickers") });
        const data = this.unwrap(r,"price");
        const rec = data && typeof data==="object" ? data : { price: data };
        this.applyTicker(k, rec);
      } catch {
        this.pairTickerCache[k] = { price:0, change:NaN, volume:0, loaded:true, loadedAt:Date.now() };
      }
    },

    applyTicker(key, record) {
      if (!record) return;
      const price = number(record.price ?? record.last ?? record.lastPrice);
      const rawC = record.change24h ?? record.change_percent ?? record.change ?? record.priceChangePercent;
      const rawV = record.volume24h ?? record.quoteVolume24h ?? record.quote_volume ?? record.volume ?? record.baseVolume;
      const cv = rawC == null || rawC === "" ? NaN : Number(rawC);
      const vv = rawV == null || rawV === "" ? NaN : Number(rawV);
      this.pairTickerCache[key] = {
        price: price > 0 ? price : 0,
        change: Number.isFinite(cv) ? cv : NaN,
        volume: Number.isFinite(vv) && vv > 0 ? vv : 0,
        loaded: true, loadedAt: Date.now()
      };
      const sel = (attr) => {
        try { return document.querySelector(`[${attr}="${CSS.escape(key)}"]`); }
        catch { return document.querySelector(`[${attr}="${key}"]`); }
      };
      const pNode = sel("data-market-last");
      const cNode = sel("data-market-change");
      const vNode = sel("data-market-volume");
      if (pNode) pNode.textContent = price > 0 ? format(price,8) : "—";
      if (cNode) {
        cNode.textContent = Number.isFinite(cv) ? `${cv>0?"+":""}${cv.toFixed(2)}%` : "—";
        cNode.parentElement?.classList.toggle("is-positive", Number.isFinite(cv) && cv > 0);
        cNode.parentElement?.classList.toggle("is-negative", Number.isFinite(cv) && cv < 0);
        cNode.parentElement?.classList.toggle("is-neutral", !Number.isFinite(cv) || cv === 0);
      }
      if (vNode) vNode.textContent = Number.isFinite(vv) && vv > 0 ? this.formatMarketVolume(vv) : "—";
    },

    /* ========== Abort helpers (NEW) ========== */
    _signal(key) {
      this._abort(key);
      const ctrl = new AbortController();
      this.inflight.set(key, ctrl);
      // auto-timeout
      setTimeout(() => { try { ctrl.abort(); } catch {} }, CONFIG.requestTimeout);
      return ctrl.signal;
    },
    _abort(key) {
      const ctrl = this.inflight.get(key);
      if (ctrl) { try { ctrl.abort(); } catch {} this.inflight.delete(key); }
    },
    _abortAll() {
      this.inflight.forEach(c => { try { c.abort(); } catch {} });
      this.inflight.clear();
    },

    /* ========== Fetch ========== */
    async apiGet(endpoint, params={}, opts={}) {
      if (!window.API?.get) throw new Error("API_UNAVAILABLE");
      const q = new URLSearchParams();
      Object.entries(params).forEach(([k,v]) => { if (v!=null) q.set(k,String(v)); });
      const url = endpoint + (q.toString() ? "?" + q.toString() : "");
      const res = await window.API.get(url, {
        auth: false, cache: false,
        signal: opts.signal
      });
      return this.unwrapResponse(res);
    },

    async apiPost(endpoint, body) {
      if (!window.API?.post) throw new Error("API_UNAVAILABLE");
      const res = await window.API.post(endpoint, body, { auth:true, cache:false });
      return this.unwrapResponse(res);
    },

    unwrapResponse(res) {
      if (!res || typeof res !== "object") throw new Error("INVALID_SERVER_RESPONSE");
      if (res.error) {
        const m = typeof res.error === "string" ? res.error : res.error.message;
        throw new Error(m || "REQUEST_FAILED");
      }
      if (res.success === false) throw new Error(res.message || "REQUEST_FAILED");
      return res;
    },

    unwrap(res, key) {
      let d = res;
      if (d?.data !== undefined) d = d.data;
      if (key && d && d[key] !== undefined) return d[key];
      return d;
    },

    /* ========== Refresh ========== */
    async refresh() {
      if (this.destroyed || this.loading) return;
      this.loading = true;
      const gen = this.generation;

      // ← V12: always fetch price; book+stats in parallel when possible
      const tasks = [
        this.loadPrice(gen),
        this.loadOrderBook(gen),
        this.loadStats(gen)
      ];
      const results = await Promise.allSettled(tasks);
      if (gen !== this.generation) { this.loading = false; return; }
      const failed = results.some(r => r.status === "rejected");
      this.updateConnectionStatus(failed ? (this.price > 0 ? "partial" : "offline") : "online");
      this.loading = false;
    },

    async loadPrice(gen = this.generation) {
      try {
        const r = await this.apiGet(CONFIG.endpoints.price, { pair: this.pair }, { signal: this._signal("price") });
        if (gen !== this.generation || this.destroyed) return;
        const d = this.unwrap(r,"price");
        const price = number(typeof d === "object" ? d.price : d);
        if (price <= 0) throw new Error("INVALID_MARKET_PRICE");
        this.prevPrice = this.price || price;
        this.price = price;
        this.lastUpdate = Date.now();
        this.lastError = null;
        this.updateStats();
        this.maybeRebuildDemoBook();   // ← V12
      } finally {
        this._abort("price");
      }
    },

    async loadOrderBook(gen = this.generation) {
      try {
        const r = await this.apiGet(CONFIG.endpoints.orderbook, { pair: this.pair }, { signal: this._signal("orderbook") });
        if (gen !== this.generation || this.destroyed) return;
        const d = this.unwrap(r,"depth");
        const book = d?.depth || d;
        this.orderBook.asks = Array.isArray(book?.asks) ? book.asks : [];
        this.orderBook.bids = Array.isArray(book?.bids) ? book.bids : [];
        this.orderBookDemo = false;
        this.renderOrderBook();
      } catch (err) {
        if (err?.name === "AbortError") return;
        // fallback handled in renderOrderBook
        this.renderOrderBook();
      } finally {
        this._abort("orderbook");
      }
    },

    normalizeBookRows(rows) {
      if (!Array.isArray(rows)) return [];
      return rows.map(row => ({
        price: number(Array.isArray(row)?row[0]:row.price),
        amount: number(Array.isArray(row)?row[1]:(row.amount ?? row.quantity))
      })).filter(r => r.price > 0 && r.amount > 0);
    },

    maybeRebuildDemoBook() {
      // rebuild demo when price moved >0.5% since last demo build
      if (!this.orderBookDemo) return;
      const mid = this._demoMid || 0;
      if (mid > 0 && Math.abs(this.price - mid) / mid > 0.005) {
        this.orderBook = { asks: [], bids: [] };
        this.renderOrderBook();
      }
    },

    renderOrderBook() {
      const grid = byId("orderBookGrid");
      if (!grid) return;
      const [base, quote] = this.displayPair.split("/");

      let asks = this.normalizeBookRows(this.orderBook.asks).sort((a,b)=>b.price-a.price).slice(0, CONFIG.depthLimit);
      let bids = this.normalizeBookRows(this.orderBook.bids).sort((a,b)=>b.price-a.price).slice(0, CONFIG.depthLimit);

      // ← V12: use live price as fallback mid
      if (!asks.length && !bids.length) {
        const mid = number(this.price || this.referencePrice || 0);
        if (mid > 0) {
          const step = Math.max(mid * 0.00035, 0.00000001);
          this.orderBook.asks = Array.from({length:CONFIG.demoDepth},(_,i)=>({
            price: mid + step*(i+1),
            amount: Number((0.18 + ((i*7)%13)*0.11).toFixed(6))
          }));
          this.orderBook.bids = Array.from({length:CONFIG.demoDepth},(_,i)=>({
            price: Math.max(mid - step*(i+1), mid*0.5),
            amount: Number((0.22 + ((i*5)%11)*0.13).toFixed(6))
          }));
          this.orderBookDemo = true;
          this._demoMid = mid;
          asks = this.normalizeBookRows(this.orderBook.asks).sort((a,b)=>b.price-a.price).slice(0, CONFIG.depthLimit);
          bids = this.normalizeBookRows(this.orderBook.bids).sort((a,b)=>b.price-a.price).slice(0, CONFIG.depthLimit);
        }
      }

      if (!asks.length && !bids.length) {
        grid.innerHTML = `
          <div class="orderbook-heading"><span>Price</span><span>Amount</span><span>Total</span></div>
          <div class="market-empty">Order book data unavailable</div>`;
        return;
      }

      const maxAmount = Math.max(...asks.map(r=>r.amount), ...bids.map(r=>r.amount), 1);

      const renderRows = (rows, side) => {
        let total = 0;
        return rows.map(row => {
          total += row.amount;
          const width = Math.min(100, row.amount / maxAmount * 100);
          return `<div class="orderbook-row ${side}">
            <span class="orderbook-price">${format(row.price,8)}</span>
            <span class="orderbook-amount">${format(row.amount,6)}</span>
            <span class="orderbook-total">${format(total*row.price,4)}</span>
            <span class="orderbook-depth" style="width:${width}%"></span>
          </div>`;
        }).join("");
      };

      const bestAsk = asks.length ? Math.min(...asks.map(r=>r.price)) : 0;
      const bestBid = bids.length ? Math.max(...bids.map(r=>r.price)) : 0;
      this.spread = bestAsk>0 && bestBid>0 ? ((bestAsk-bestBid)/bestAsk)*100 : 0;

      grid.innerHTML = `
        <div class="orderbook-heading">
          <span>Price (${escapeHTML(quote)})</span>
          <span>Amount (${escapeHTML(base)})</span>
          <span>Total (${escapeHTML(quote)})</span>
        </div>
        <div class="orderbook-asks">${renderRows(asks,"ask")}</div>
        <div class="orderbook-spread">
          <span>${escapeHTML(this.displayPair)}${this.orderBookDemo?" · DEMO":""}</span>
          <strong>${format(this.price||this.referencePrice,4)}</strong>
        </div>
        <div class="orderbook-bids">${renderRows(bids,"bid")}</div>`;
      grid.classList.add("orderbook-enhanced");

      if (byId("spread")) byId("spread").textContent = this.spread.toFixed(4) + "%";
      this.updateIntel();
      this.dispatch("bloxio:market-depth", {
        pair: this.pair, displayPair: this.displayPair,
        asks: asks.map(r=>[r.price,r.amount]),
        bids: bids.map(r=>[r.price,r.amount]),
        spread: this.spread, demo: Boolean(this.orderBookDemo)
      });
    },

    async loadStats(gen = this.generation) {
      try {
        const r = await this.apiGet(CONFIG.endpoints.stats, { pair: this.pair }, { signal: this._signal("stats") });
        if (gen !== this.generation || this.destroyed) return;
        const d = this.unwrap(r,"stats");
        if (!d || typeof d !== "object") return;
        this.volume = number(d.volume ?? d.quoteVolume ?? d.totalVolume);
        if (d.change !== undefined) this.change = number(d.change);
        this.updateStats();
      } catch (err) {
        if (err?.name !== "AbortError") console.warn("[MARKET STATS]", err);
      } finally {
        this._abort("stats");
      }
    },

    updateStats() {
      const dp = this.price > 0 ? this.price : this.referencePrice;
      if (byId("marketPrice")) byId("marketPrice").textContent = format(dp,8);
      if (byId("marketVolume")) byId("marketVolume").textContent = "$" + Math.round(this.volume).toLocaleString();
      if (byId("marketChange")) {
        const c = this.change !== 0 ? this.change
          : this.prevPrice > 0 ? ((this.price-this.prevPrice)/this.prevPrice)*100 : 0;
        byId("marketChange").textContent = c.toFixed(2) + "%";
        byId("marketChange").classList.toggle("positive", c >= 0);
        byId("marketChange").classList.toggle("negative", c < 0);
      }
      if (this.orderType === "market" && byId("orderPrice")) byId("orderPrice").value = format(dp,8);
      if (byId("marketTooltip")) byId("marketTooltip").textContent = `${this.displayPair} ${format(dp,8)}`;
      this.updateOrderTotal();
      this.updateIntel();
      this.dispatch("bloxio:market-price", { pair: this.pair, displayPair: this.displayPair, price: dp });
    },

    async refreshTrades() {
      const gen = this.generation;
      try {
        const r = await this.apiGet(CONFIG.endpoints.trades,
          { pair: this.pair, limit: CONFIG.historyLimit },
          { signal: this._signal("trades") });
        if (gen !== this.generation || this.destroyed) return;
        const d = this.unwrap(r,"trades");
        if (!Array.isArray(d)) throw new Error("INVALID_TRADES_RESPONSE");
        this.trades = d;
        this.renderHistory();
      } catch (err) {
        if (err?.name !== "AbortError") {
          console.warn("[MARKET TRADES]", err);
          this.showEmptyHistory("Trade history unavailable");
        }
      } finally {
        this._abort("trades");
      }
    },

    renderHistory() {
      const grid = byId("tradeHistoryGrid");
      if (!grid) return;
      if (!this.trades.length) { this.showEmptyHistory("No completed trades"); return; }
      grid.innerHTML = this.trades.slice(0, CONFIG.historyLimit).map(t => {
        const side = String(t.side || t.type || "buy").toLowerCase();
        const price = number(t.price);
        const amount = number(t.amount ?? t.quantity);
        const ts = t.time || t.timestamp || t.createdAt;
        const time = ts ? new Date(ts).toLocaleTimeString() : "--";
        return `<div class="trade-row ${escapeHTML(side)}">
          <span>${escapeHTML(time)}</span>
          <span>${escapeHTML(side.toUpperCase())}</span>
          <span>${format(price,8)}</span>
          <span>${format(amount,6)}</span>
        </div>`;
      }).join("");
      this.dispatch("bloxio:market-trades", {
        pair: this.pair, displayPair: this.displayPair,
        trades: this.trades.slice(0, CONFIG.historyLimit)
      });
    },

    showEmptyHistory(msg) {
      const g = byId("tradeHistoryGrid");
      if (g) g.innerHTML = `<div class="trade-empty">${escapeHTML(msg)}</div>`;
    },

    async loadCandles() {
      const gen = this.generation;
      const tf = this.timeframe;
      try {
        const r = await this.apiGet(CONFIG.endpoints.candles,
          { pair: this.pair, timeframe: tf, limit: CONFIG.candlesLimit },
          { signal: this._signal("candles") });
        if (gen !== this.generation || this.destroyed || tf !== this.timeframe) return;
        const d = this.unwrap(r,"candles");
        if (!Array.isArray(d)) throw new Error("INVALID_CANDLES_RESPONSE");
        this.candles = d;
        this.dispatch("bloxio:market-candles", {
          pair: this.pair, timeframe: tf,
          currency: this.displayPair.split("/")[1] || "USDT",
          fixedReference: false, candles: this.candles
        });
        this._pushChartData();   // ← V12: unified push
      } catch (err) {
        if (err?.name !== "AbortError") {
          console.warn("[MARKET CANDLES]", err);
          this.notify("Market chart data unavailable", "warning");
        }
      } finally {
        this._abort("candles");
      }
    },

    setTimeframe(tf) {
      if (!CONFIG.timeframes.includes(tf)) return;
      this.timeframe = tf;
      window.BXChart?.setTimeframe?.(tf);
      // abort previous candle request
      this._abort("candles");
      this.loadCandles();
    },

    updateIntel() {
      const diff = Math.abs(this.price - this.prevPrice);
      const trend = this.price >= this.prevPrice ? "Bullish" : "Bearish";
      const vol = diff < 0.001 ? "Low" : diff < 0.01 ? "Medium" : "High";
      const sentiment = diff < 0.001 ? "Stable" : trend;
      if (byId("marketTrend")) byId("marketTrend").textContent = trend;
      if (byId("marketSentiment")) byId("marketSentiment").textContent = sentiment;
      if (byId("marketVolatility")) byId("marketVolatility").textContent = vol;
      if (byId("marketLiquidity")) {
        const depth = this.orderBook.asks.length + this.orderBook.bids.length;
        byId("marketLiquidity").textContent = depth > 10 ? "Available" : "Limited";
      }
    },

    /* ========== Trade actions (unchanged) ========== */
    bindTradeTabs() {
      byId("buyTab")?.addEventListener("click", () => this.setTradeSide("buy"));
      byId("sellTab")?.addEventListener("click", () => this.setTradeSide("sell"));
      this.setTradeSide("buy");
    },

    setTradeSide(side) {
      if (!["buy","sell"].includes(side)) return;
      this.tradeSide = side;
      byId("buyTab")?.classList.toggle("active", side === "buy");
      byId("sellTab")?.classList.toggle("active", side === "sell");
      this.refreshActionButton();
      this.updateOrderTotal();
    },

    refreshActionButton() {
      const b = byId("actionBtn");
      if (!b) return;
      b.textContent = `PLACE ${this.tradeSide.toUpperCase()} ORDER`;
      b.classList.toggle("is-buy", this.tradeSide === "buy");
      b.classList.toggle("is-sell", this.tradeSide === "sell");
    },

    bindOrderTypeSelect() {
      const s = byId("bxOrderType");
      if (!s || s.dataset.bound === "1") return;
      s.dataset.bound = "1";
      s.addEventListener("change", () => {
        const t = s.value;
        if (!["limit","market"].includes(t)) return;
        this.orderType = t;
        const p = byId("orderPrice");
        if (p) {
          p.disabled = t === "market";
          if (t === "market") p.value = format(this.price || this.referencePrice, 8);
        }
        this.updateOrderTotal();
      });
    },

    bindTradeForm() {
      byId("orderAmount")?.addEventListener("input", () => this.updateOrderTotal());
      byId("orderPrice")?.addEventListener("input", () => this.updateOrderTotal());
      byId("actionBtn")?.addEventListener("click", () => this.executeTrade());
    },

    bindBloxioTradeInputs() {
      const s = byId("bxTradePercent");
      if (!s || s.dataset.bound === "1") return;
      s.dataset.bound = "1";
      s.addEventListener("input", () => {
        const pct = Number(s.value) || 0;
        const o = byId("tradePercentOutput");
        if (o) o.textContent = `${pct}%`;
        s.style.setProperty("--trade-progress", `${pct}%`);
        this.applyPercentToAmount(pct);
      });
    },

    applyPercentToAmount(pct) {
      if (pct <= 0) return;
      const avail = Number(window.BLOXIO_AVAILABLE_BALANCE);
      const price = this.orderType === "market" ? this.price
        : number(byId("orderPrice")?.value) || this.price || this.referencePrice;
      if (!Number.isFinite(avail) || avail <= 0 || price <= 0) return;
      const amt = (avail * (pct/100)) / price;
      if (byId("orderAmount")) byId("orderAmount").value = amt.toFixed(8).replace(/0+$/,"").replace(/\.$/,"");
      this.updateOrderTotal();
    },

    updateOrderTotal() {
      const amt = number(byId("orderAmount")?.value);
      const price = this.orderType === "market" ? this.price
        : number(byId("orderPrice")?.value) || this.price || this.referencePrice;
      const total = amt * price;
      if (byId("orderTotal")) byId("orderTotal").value = format(total, 8);
      return total;
    },

    async executeTrade() {
      if (this.submitting) return;
      if (this.marketMode === "futures") {
        this.notify("Futures order execution is not connected to a backend yet.", "warning"); return;
      }
      if (!this.requireAuth()) return;
      const amount = number(byId("orderAmount")?.value);
      const price = this.orderType === "limit" ? number(byId("orderPrice")?.value) : 0;
      if (amount <= 0) { this.notify("Enter a valid amount", "error"); return; }
      if (this.orderType === "limit" && price <= 0) { this.notify("Enter a valid limit price", "error"); return; }
      if (this.orderType === "market" && this.price <= 0) { this.notify("Live market price unavailable", "error"); return; }

      const btn = byId("actionBtn");
      this.submitting = true;
      if (btn) { btn.disabled = true; btn.dataset.previousText = btn.textContent; btn.textContent = "Processing..."; }
      try {
        const payload = { pair: this.pair, side: this.tradeSide, amount, timeInForce: byId("bxTimeInForce")?.value || "GTC" };
        let res;
        if (this.orderType === "limit") { payload.price = price; res = await this.apiPost(CONFIG.endpoints.limitOrder, payload); }
        else { res = await this.apiPost(CONFIG.endpoints.marketOrder, payload); }
        this.notify("Order submitted successfully", "success");
        this.dispatch("bloxio:order-submitted", { pair: this.pair, side: this.tradeSide, order: res.order || res });
        await Promise.allSettled([this.refresh(), this.refreshTrades()]);
        if (byId("orderAmount")) byId("orderAmount").value = "";
        this.updateOrderTotal();
      } catch (err) {
        console.error("[MARKET ORDER]", err);
        this.notify(err.message || "Order submission failed", "error");
      } finally {
        this.submitting = false;
        if (btn) { btn.disabled = false; btn.textContent = btn.dataset.previousText || "PLACE ORDER"; }
      }
    },

    async cancelOrder(orderId) {
      if (!this.requireAuth()) return false;
      const id = Number(orderId);
      if (!Number.isInteger(id) || id <= 0) { this.notify("Invalid order ID", "error"); return false; }
      try {
        await this.apiPost(CONFIG.endpoints.cancel, { orderId: id });
        this.notify("Order cancelled", "success");
        await this.refresh();
        return true;
      } catch (err) {
        this.notify(err.message || "Cancel failed", "error");
        return false;
      }
    },

    isAuthenticated() {
      if (window.AUTH?.state?.authenticated === true) return true;
      try {
        return Boolean(window.API?.token?.() || localStorage.getItem("accessToken") || localStorage.getItem("token"));
      } catch { return false; }
    },

    requireAuth() {
      if (this.isAuthenticated()) return true;
      this.notify("Login required to place an order", "warning");
      if (window.AUTH?.openAuth) window.AUTH.openAuth("login");
      else if (window.AUTH?.showAuth) window.AUTH.showAuth("login");
      else byId("headerLoginBtn")?.click();
      return false;
    },

    /* ========== Bindings (unchanged + chart tweaks) ========== */
    bindBloxioMarketFilters() {
      document.querySelectorAll("[data-bx-market-mode]").forEach(b => {
        if (b.dataset.bound === "1") return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => {
          const m = b.dataset.bxMarketMode;
          if (!["spot","futures"].includes(m)) return;
          this.marketMode = m;
          document.querySelectorAll("[data-bx-market-mode]").forEach(t => {
            const a = t === b;
            t.classList.toggle("active", a);
            t.setAttribute("aria-pressed", String(a));
          });
          this.renderBloxioPairs();
          window.BXChart?.resize?.();
        });
      });
      document.querySelectorAll("[data-market-category]").forEach(b => {
        if (b.dataset.bound === "1") return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => {
          this.marketCategory = b.dataset.marketCategory || "crypto";
          document.querySelectorAll("[data-market-category]").forEach(t => {
            const a = t === b;
            t.classList.toggle("active", a);
            t.setAttribute("aria-selected", String(a));
          });
          this.renderBloxioPairs();
        });
      });
      byId("bxMarketQuote")?.addEventListener("change", () => {
        this.syncQuoteTriggerLabel();
        this.renderBloxioPairs();
      });
      byId("marketBaseAssets")?.addEventListener("click", e => {
        const b = e.target.closest("[data-bx-category]");
        if (!b) return;
        this.marketCategory = b.dataset.bxCategory;
        document.querySelectorAll("[data-market-category]").forEach(t => {
          const a = t.dataset.marketCategory === this.marketCategory;
          t.classList.toggle("active", a);
          t.setAttribute("aria-selected", String(a));
        });
        this.renderBloxioPairs();
      });
    },

    syncQuoteTriggerLabel() {
      const s = byId("bxMarketQuote");
      const l = byId("bxQuoteValue");
      if (s && l) l.textContent = s.value || "ALL";
    },

    bindPairSelect() {
      const s = byId("tradePairSelect");
      if (!s || s.dataset.bound === "1") return;
      s.dataset.bound = "1";
      if (Array.from(s.options).some(o => o.value === this.pair)) s.value = this.pair;
      s.addEventListener("change", () => this.connectPair(s.value));
    },

    bindSearch() {
      const i = byId("marketSearch");
      if (!i || i.dataset.bound === "1") return;
      i.dataset.bound = "1";
      let t = null;
      i.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => this.renderBloxioPairs(), 120); });
    },

    bindAssets() {
      const c = byId("marketPairAssets");
      if (!c || c.dataset.bound === "1") return;
      c.dataset.bound = "1";
      c.addEventListener("click", e => {
        const a = e.target.closest(".market-asset[data-pair]");
        if (a) this.connectPair(a.dataset.pair);
      });
    },

    bindChartToolbar() {
      const buttons = document.querySelectorAll(".chart-time");
      buttons.forEach(b => {
        if (b.dataset.bound === "1") return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => {
          buttons.forEach(i => i.classList.remove("active"));
          b.classList.add("active");
          const tf = b.dataset.tf || b.textContent.trim().toLowerCase();
          const n = { "1m":"1m","5m":"5m","15m":"15m","1h":"1h","4h":"4h","1d":"1d","1w":"1w","1ma":"1M","1M":"1M" }[tf];
          if (n) this.setTimeframe(n);
        });
      });
      // V12: sync active TF button with state
      const active = Array.from(buttons).find(b => (b.dataset.tf || b.textContent.trim().toLowerCase()) === this.timeframe);
      if (active) {
        buttons.forEach(i => i.classList.remove("active"));
        active.classList.add("active");
      }
    },

    bindMobileTabs() {
      document.querySelectorAll("[data-trade-mobile-panel], .market-mobile-tab").forEach(tab => {
        if (tab.dataset.bound === "1") return;
        tab.dataset.bound = "1";
        tab.addEventListener("click", () => {
          document.querySelectorAll("[data-trade-mobile-panel], .market-mobile-tab").forEach(b => {
            b.classList.remove("active");
            b.setAttribute("aria-selected","false");
          });
          tab.classList.add("active");
          tab.setAttribute("aria-selected","true");
          const p = tab.dataset.tradeMobilePanel;
          if (p) {
            const ob = document.querySelector(".bx-trade-orderbook");
            const rc = document.querySelector(".bx-trade-recent");
            if (ob) ob.classList.toggle("mobile-active", p === "orderbook");
            if (rc) rc.classList.toggle("mobile-active", p === "recent");
          }
          window.BXChart?.resize?.();
        });
      });
    },

    bindTradeModeTabs() {
      document.querySelectorAll("[data-bx-trade-mode]").forEach(b => {
        if (b.dataset.bound === "1") return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => {
          const m = b.dataset.bxTradeMode;
          if (!["spot","futures"].includes(m)) return;
          this.marketMode = m;
          document.querySelectorAll("[data-bx-trade-mode]").forEach(t => {
            const a = t === b;
            t.classList.toggle("active", a);
            t.setAttribute("aria-pressed", String(a));
          });
          document.querySelectorAll("[data-bx-market-mode]").forEach(t => {
            const a = t.dataset.bxMarketMode === m;
            t.classList.toggle("active", a);
            t.setAttribute("aria-pressed", String(a));
          });
          if (byId("tradeModeNotice")) byId("tradeModeNotice").hidden = m !== "futures";
          this.updatePairUI();
          this.renderBloxioPairs();
        });
      });
    },

    bindTradeViewTabs() {
      document.querySelectorAll("[data-trade-view]").forEach(b => {
        if (b.dataset.bound === "1") return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => {
          const v = b.dataset.tradeView;
          document.querySelectorAll("[data-trade-view]").forEach(t => {
            const a = t === b;
            t.classList.toggle("active", a);
            t.setAttribute("aria-selected", String(a));
          });
          const w = document.querySelector(".bx-trade-workspace");
          if (w) w.classList.toggle("trade-chart-mode", v === "chart");
          setTimeout(() => window.BXChart?.resize?.(), 50);
        });
      });
    },

    /* ========== WS (optimized) ========== */
    subscribeWS() {
      if (!window.WS?.on) return;
      const events = ["market:price","market:depth","market:trade","market:candle","market:kline","market:update"];
      events.forEach(event => {
        const handler = payload => {
          if (!payload || this.destroyed) return;
          const inc = payload.pair;
          if (inc && this.normalizePair(inc) !== this.pair) return;
          if (event === "market:price") {
            const price = number(payload.price);
            if (price > 0) {
              this.prevPrice = this.price || price;
              this.price = price;
              this.updateStats();
              this.maybeRebuildDemoBook();
            }
          } else if (event === "market:depth") {
            const d = payload.depth || payload;
            this.orderBook.asks = d.asks || [];
            this.orderBook.bids = d.bids || [];
            this.orderBookDemo = false;
            this.renderOrderBook();
          } else if (event === "market:trade") {
            this.trades.unshift(payload);
            this.trades = this.trades.slice(0, CONFIG.historyLimit);
            this.renderHistory();
          } else if (event === "market:candle" || event === "market:kline") {
            this.dispatch("bloxio:market-candle", {
              pair: this.pair,
              timeframe: payload.timeframe || this.timeframe,
              candle: payload.candle || payload.kline || payload
            });
          } else if (event === "market:update") {
            // V12: don't do full refresh — just price+book
            this.refresh();
          }
        };
        window.WS.on(event, handler);
        this.listeners.push({ event, handler });
      });
      window.WS.subscribe?.("market");
    },

    updateConnectionStatus(status) {
      const el = byId("systemStatus");
      if (el) {
        el.dataset.marketStatus = status;
        el.classList.toggle("market-online", status === "online");
        el.classList.toggle("market-offline", status === "offline");
      }
      const msgs = { loading:"Connecting...", online:"Market Live", partial:"Partial Data", offline:"Market Offline" };
      const lbl = byId("marketConnectionStatus");
      if (lbl) lbl.textContent = msgs[status] || status;
      const feeds = { loading:"Waiting for market feed...", online:"Live market feed", partial:"Partial market feed", offline:"Market feed offline" };
      const feed = byId("bxMarketFeedLabel");
      if (feed) { feed.textContent = feeds[status] || status; feed.dataset.state = status; }
      const o = byId("bxMarketOverviewFeedLabel");
      if (o) {
        let t = o.querySelector(".bx-feed-label-text");
        if (!t) { t = document.createElement("span"); t.className = "bx-feed-label-text"; o.appendChild(t); }
        t.textContent = " " + (feeds[status] || status);
        o.dataset.state = status;
      }
    },

    startHeartbeat() {
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (this.destroyed || document.hidden) return;
        this.refresh();
        this.refreshTrades();
      }, CONFIG.refreshInterval);
    },

    bindVisibility() {
      this.visibilityHandler = () => {
        if (!document.hidden && this.initialized && !this.destroyed) {
          window.BXChart?.resize?.();
          this.refresh();
          this.refreshTrades();
          this.loadCandles();
        }
      };
      document.addEventListener("visibilitychange", this.visibilityHandler);
    },

    notify(message, type = "info") {
      console[type === "error" ? "error" : "log"]("[MARKET]", message);
      const s = byId("marketStatus");
      if (s) {
        s.textContent = message;
        s.dataset.type = type;
        s.classList.remove("hidden");
      }
      this.dispatch("bloxio:market-message", { message, type });
    },

    dispatch(name, detail = {}) {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    },

    destroy() {
      this.destroyed = true;
      this.initialized = false;
      this.generation++;
      clearInterval(this.heartbeat);
      this._abortAll();
      if (this.visibilityHandler) document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.listeners.forEach(({ event, handler }) => window.WS?.off?.(event, handler));
      this.listeners = [];
      window.WS?.unsubscribe?.("market");
      window.BXChart?.destroy?.();
      console.log("[BLOXIO MARKET] DESTROYED");
    },

    getState() {
      return {
        pair: this.pair, displayPair: this.displayPair,
        price: this.price, referencePrice: this.referencePrice,
        fixedReference: this.fixedReference,
        volume: this.volume, change: this.change, spread: this.spread,
        orderBook: { asks:[...this.orderBook.asks], bids:[...this.orderBook.bids] },
        orderBookDemo: this.orderBookDemo,
        trades: [...this.trades],
        candles: [...this.candles],
        timeframe: this.timeframe, tradeSide: this.tradeSide,
        initialized: this.initialized, authenticated: this.isAuthenticated(),
        chartReady: this.chartReady,
        lastUpdate: this.lastUpdate
      };
    }
  };

  window.MARKET = MARKET;
  window.BLOXIO_MARKET_PAIRS = BLOXIO_MARKET_PAIRS;

  function bootMarket() { if (window.MARKET) window.MARKET.init(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootMarket, { once: true });
  else bootMarket();
})();
