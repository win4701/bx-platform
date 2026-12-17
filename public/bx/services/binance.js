/* =========================================================
   FILE: public/bx/services/binance.js
   BLOXIO ENTERPRISE BINANCE ENGINE 2026 (HARDENED)
========================================================= */

export const Binance = (function () {
  const BASE_WS = "wss://stream.binance.com:9443/ws";

  const PAIRS = Object.freeze({
    BTC: "btcusdt",
    ETH: "ethusdt",
    BNB: "bnbusdt",
    SOL: "solusdt",
    TON: "tonusdt",
    LTC: "ltcusdt",
    BCH: "bchusdt",
    ZEC: "zecusdt",
    AAVE: "aaveusdt",
    AVAX: "avaxusdt",
    DOT: "dotusdt",
    LINK: "linkusdt",
    DASH: "dashusdt",
    XMR: "xmrusdt"
  });

  const sockets = new Map();
  const reconnectTimers = new Map();
  const closedKeys = new Set();

  const handlers = {
    ticker: new Map(),
    depth: new Map(),
    bookTicker: new Map(),
    kline: new Map()
  };

  function normalize(symbol) {
    return String(symbol || "").toUpperCase().trim();
  }

  function getPair(symbol) {
    return PAIRS[normalize(symbol)] || null;
  }

  function clearReconnect(key) {
    const timer = reconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      reconnectTimers.delete(key);
    }
  }

  function scheduleReconnect(key, fn) {
    if (closedKeys.has(key)) return;
    clearReconnect(key);
    const timer = setTimeout(() => {
      reconnectTimers.delete(key);
      if (!closedKeys.has(key)) {
        fn();
      }
    }, 3000);
    reconnectTimers.set(key, timer);
  }

  function createSocket(url, key) {
    closedKeys.delete(key);
    clearReconnect(key);
    close(key, false);

    const ws = new WebSocket(url);
    sockets.set(key, ws);
    return ws;
  }

  function close(key, markClosed = true) {
    if (markClosed) {
      closedKeys.add(key);
      clearReconnect(key);
    }

    const ws = sockets.get(key);
    if (!ws) return;

    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;

    try {
      ws.close();
    } catch (_) {}

    sockets.delete(key);
  }

  function emit(type, symbol, payload) {
    const key = `${type}:${symbol}`;
    const callback = handlers[type]?.get(key);
    if (typeof callback === "function") {
      try {
        callback(payload);
      } catch (err) {
        console.error("BINANCE_HANDLER_ERROR", key, err);
      }
    }
  }

  function parseMessage(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function subscribeTicker(symbol, callback) {
    const sym = normalize(symbol);
    const pair = getPair(sym);
    if (!pair || typeof callback !== "function") return;

    const key = `ticker:${sym}`;
    handlers.ticker.set(key, callback);

    const connect = () => {
      const ws = createSocket(`${BASE_WS}/${pair}@miniTicker`, key);
      ws.onmessage = (e) => {
        const data = parseMessage(e.data);
        if (!data || data.c === undefined) return;
        emit("ticker", sym, {
          symbol: sym,
          price: Number(data.c),
          open: Number(data.o),
          high: Number(data.h),
          low: Number(data.l),
          volume: Number(data.q),
          eventTime: Number(data.E || Date.now())
        });
      };
      ws.onerror = () => console.error("TICKER_ERROR", sym);
      ws.onclose = () => scheduleReconnect(key, connect);
    };

    connect();
  }

  function subscribeDepth(symbol, callback) {
    const sym = normalize(symbol);
    const pair = getPair(sym);
    if (!pair || typeof callback !== "function") return;

    const key = `depth:${sym}`;
    handlers.depth.set(key, callback);

    const connect = () => {
      const ws = createSocket(`${BASE_WS}/${pair}@depth20@100ms`, key);
      ws.onmessage = (e) => {
        const data = parseMessage(e.data);
        if (!data) return;
        emit("depth", sym, {
          symbol: sym,
          bids: Array.isArray(data.bids) ? data.bids : [],
          asks: Array.isArray(data.asks) ? data.asks : []
        });
      };
      ws.onerror = () => console.error("DEPTH_ERROR", sym);
      ws.onclose = () => scheduleReconnect(key, connect);
    };

    connect();
  }

  function subscribeBookTicker(symbol, callback) {
    const sym = normalize(symbol);
    const pair = getPair(sym);
    if (!pair || typeof callback !== "function") return;

    const key = `bookTicker:${sym}`;
    handlers.bookTicker.set(key, callback);

    const connect = () => {
      const ws = createSocket(`${BASE_WS}/${pair}@bookTicker`, key);
      ws.onmessage = (e) => {
        const data = parseMessage(e.data);
        if (!data) return;
        emit("bookTicker", sym, {
          symbol: sym,
          bid: Number(data.b),
          bidQty: Number(data.B),
          ask: Number(data.a),
          askQty: Number(data.A)
        });
      };
      ws.onerror = () => console.error("BOOK_ERROR", sym);
      ws.onclose = () => scheduleReconnect(key, connect);
    };

    connect();
  }

  function subscribeKline(symbol, interval = "1m", callback) {
    const sym = normalize(symbol);
    const pair = getPair(sym);
    if (!pair || typeof callback !== "function") return;

    const key = `kline:${sym}`;
    handlers.kline.set(key, callback);

    const connect = () => {
      const ws = createSocket(`${BASE_WS}/${pair}@kline_${interval}`, key);
      ws.onmessage = (e) => {
        const data = parseMessage(e.data);
        const k = data?.k;
        if (!k) return;
        emit("kline", sym, {
          symbol: sym,
          interval,
          time: Math.floor(Number(k.t || Date.now()) / 1000),
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
          volume: Number(k.v),
          closed: Boolean(k.x)
        });
      };
      ws.onerror = () => console.error("KLINE_ERROR", sym);
      ws.onclose = () => scheduleReconnect(key, connect);
    };

    connect();
  }

  function unsubscribeTicker(symbol) {
    const sym = normalize(symbol);
    close(`ticker:${sym}`);
    handlers.ticker.delete(`ticker:${sym}`);
  }

  function unsubscribeDepth(symbol) {
    const sym = normalize(symbol);
    close(`depth:${sym}`);
    handlers.depth.delete(`depth:${sym}`);
  }

  function unsubscribeBookTicker(symbol) {
    const sym = normalize(symbol);
    close(`bookTicker:${sym}`);
    handlers.bookTicker.delete(`bookTicker:${sym}`);
  }

  function unsubscribeKline(symbol) {
    const sym = normalize(symbol);
    close(`kline:${sym}`);
    handlers.kline.delete(`kline:${sym}`);
  }

  function closeAll() {
    Array.from(sockets.keys()).forEach((key) => close(key, true));
    Array.from(reconnectTimers.keys()).forEach((key) => clearReconnect(key));
    handlers.ticker.clear();
    handlers.depth.clear();
    handlers.bookTicker.clear();
    handlers.kline.clear();
  }

  function getSupportedPairs() {
    return Object.keys(PAIRS);
  }

  return {
    PAIRS,
    getPair,
    getSupportedPairs,
    subscribeTicker,
    subscribeDepth,
    subscribeBookTicker,
    subscribeKline,
    unsubscribeTicker,
    unsubscribeDepth,
    unsubscribeBookTicker,
    unsubscribeKline,
    closeAll
  };
})();

window.Binance = Binance;
