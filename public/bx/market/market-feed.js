/* =========================================================
   BLOXIO MARKET FEED MODULE
   public/bx/market/market-feed.js

   Loaded before market.js. Exposes an installer so the main
   market engine can attach the feed lifecycle after creation.
========================================================= */
(function (window) {
  "use strict";

  if (window.BLOXIO_MARKET_FEED) return;

  const toNumber = value => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const FEED_EVENTS = Object.freeze([
    "market:price",
    "market:depth",
    "market:trade",
    "market:candle",
    "market:kline",
    "market:update"
  ]);

  function createMethods(config) {
    const endpoints = config.endpoints;
    const historyLimit = config.historyLimit || 50;

    return {
      async refresh() {
        if (this.destroyed || this.loading) return;
        this.loading = true;
        const generation = this.generation;

        const tasks = this.fixedReference
          ? [this.loadPrice(generation)]
          : [
              this.loadPrice(generation),
              this.loadOrderBook(generation),
              this.loadStats(generation)
            ];

        if (this.fixedReference) {
          this.orderBook = { asks: [], bids: [] };
          this.trades = [];
          this.volume = 0;
          this.change = 0;
          this.renderOrderBook();
          this.showEmptyHistory("Reference asset");
        }

        try {
          const results = await Promise.allSettled(tasks);
          if (generation !== this.generation || this.destroyed) return;
          const failed = results.some(result => result.status === "rejected");
          this.updateConnectionStatus(failed ? (this.price > 0 ? "partial" : "offline") : "online");
        } finally {
          if (generation === this.generation) this.loading = false;
        }
      },

      async loadPrice(generation = this.generation) {
        const response = await this.apiGet(endpoints.price, { pair: this.pair });
        if (generation !== this.generation || this.destroyed) return;
        const data = this.unwrap(response, "price");
        const price = toNumber(typeof data === "object" ? data.price : data);
        if (price <= 0) throw new Error("INVALID_MARKET_PRICE");
        this.prevPrice = this.price || price;
        this.price = price;
        this.lastUpdate = Date.now();
        this.lastError = null;
        this.updateStats();
      },

      async loadOrderBook(generation = this.generation) {
        const response = await this.apiGet(endpoints.orderbook, { pair: this.pair });
        if (generation !== this.generation || this.destroyed) return;
        const data = this.unwrap(response, "depth");
        const book = data?.depth || data;
        this.orderBook.asks = Array.isArray(book?.asks) ? book.asks : [];
        this.orderBook.bids = Array.isArray(book?.bids) ? book.bids : [];
        this.orderBookDemo = false;
        this.renderOrderBook();
        this.updateIntel();
      },

      async refreshTrades() {
        const generation = this.generation;
        try {
          const response = await this.apiGet(endpoints.trades, {
            pair: this.pair,
            limit: historyLimit
          });
          if (generation !== this.generation || this.destroyed) return;
          const data = this.unwrap(response, "trades");
          if (!Array.isArray(data)) throw new Error("INVALID_TRADES_RESPONSE");
          this.trades = data;
          this.renderHistory();
        } catch (error) {
          if (generation !== this.generation || this.destroyed) return;
          console.warn("[MARKET TRADES]", error);
          this.showEmptyHistory("Trade history unavailable");
        }
      },

      async loadCandles() {
        const generation = this.generation;
        try {
          const response = await this.apiGet(endpoints.candles, {
            pair: this.pair,
            timeframe: this.timeframe,
            limit: 300
          });
          if (generation !== this.generation || this.destroyed) return;
          const data = this.unwrap(response, "candles");
          if (!Array.isArray(data)) throw new Error("INVALID_CANDLES_RESPONSE");
          this.candles = data;
          this.dispatch("bloxio:market-candles", {
            pair: this.pair,
            timeframe: this.timeframe,
            currency: this.displayPair.split("/")[1] || "USDT",
            fixedReference: false,
            candles: this.candles
          });
        } catch (error) {
          if (generation !== this.generation || this.destroyed) return;
          console.warn("[MARKET CANDLES]", error);
          this.notify("Market chart data unavailable", "warning");
        }
      },

      subscribeWS() {
        if (!window.WS || typeof window.WS.on !== "function") return;
        if (this.listeners?.some(item => item.feedModule)) return;

        FEED_EVENTS.forEach(event => {
          const handler = payload => {
            if (!payload || this.destroyed) return;
            const incomingPair = payload.pair;
            if (incomingPair && this.normalizePair(incomingPair) !== this.pair) return;

            if (event === "market:price") {
              const price = toNumber(payload.price);
              if (price > 0) {
                this.prevPrice = this.price || price;
                this.price = price;
                this.lastUpdate = Date.now();
                this.updateStats();
              }
            } else if (event === "market:depth") {
              const depth = payload.depth || payload;
              this.orderBook.asks = Array.isArray(depth.asks) ? depth.asks : [];
              this.orderBook.bids = Array.isArray(depth.bids) ? depth.bids : [];
              this.orderBookDemo = false;
              this.renderOrderBook();
            } else if (event === "market:trade") {
              this.trades.unshift(payload);
              this.trades = this.trades.slice(0, historyLimit);
              this.renderHistory();
            } else if (event === "market:candle" || event === "market:kline") {
              this.dispatch("bloxio:market-candle", {
                pair: this.pair,
                timeframe: payload.timeframe || this.timeframe,
                candle: payload.candle || payload.kline || payload
              });
            } else {
              this.refresh();
            }
          };
          window.WS.on(event, handler);
          this.listeners.push({ event, handler, feedModule: true });
        });
        window.WS.subscribe?.("market");
      },

      updateConnectionStatus(status) {
        const messages = {
          loading: "Connecting...",
          online: "Market Live",
          partial: "Partial Data",
          offline: "Market Offline"
        };
        const element = document.getElementById("systemStatus");
        if (element) {
          element.dataset.marketStatus = status;
          element.classList.toggle("market-online", status === "online");
          element.classList.toggle("market-offline", status === "offline");
        }
        const label = document.getElementById("marketConnectionStatus");
        if (label) label.textContent = messages[status] || status;

        const feedMessages = {
          loading: "Waiting for market feed...",
          online: "Live market feed",
          partial: "Partial market feed",
          offline: "Market feed offline"
        };
        ["bxMarketFeedLabel", "bxMarketOverviewFeedLabel"].forEach(id => {
          const node = document.getElementById(id);
          if (!node) return;
          const message = feedMessages[status] || status;
          if (id === "bxMarketOverviewFeedLabel") {
            const textNode = Array.from(node.childNodes).find(child => child.nodeType === 3);
            if (textNode) textNode.textContent = " " + message;
            else node.append(" " + message);
          } else {
            node.textContent = message;
          }
          node.dataset.state = status;
        });
      },

      startHeartbeat() {
        if (this.heartbeat) window.clearInterval(this.heartbeat);
        this.heartbeat = window.setInterval(() => {
          if (this.destroyed || document.hidden) return;
          this.refresh();
          this.refreshTrades();
        }, config.refreshInterval || 5000);
      }
    };
  }

  window.BLOXIO_MARKET_FEED = Object.freeze({
    version: "1.0.0",
    events: FEED_EVENTS,
    install(market, config) {
      if (!market || typeof market !== "object") {
        throw new TypeError("BLOXIO_MARKET_FEED requires a MARKET instance");
      }
      if (!config || !config.endpoints) {
        throw new TypeError("BLOXIO_MARKET_FEED requires endpoint configuration");
      }
      Object.assign(market, createMethods(config));
      return market;
    }
  });
})(window);
