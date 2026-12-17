// server/websocket/index.js
"use strict";

const initMarket = require("./market");
const initCasino = require("./casino");
const initMining = require("./mining");
const initWallet = require("./wallet");
const initAirdrop = require("./airdrop");
const initSystem = require("./system");

module.exports = function initWebSocketGateway(io) {
  if (!io || typeof io.on !== "function") {
    throw new Error("INVALID_IO_INSTANCE");
  }

  const modules = {
    market: initMarket(io),
    casino: initCasino(io),
    mining: initMining(io),
    wallet: initWallet(io),
    airdrop: initAirdrop(io),
    system: initSystem(io)
  };

  console.log("✅ BLOXIO WEBSOCKET READY");
  return modules;
};
```[span_22](start_span)[span_22](end_span)

```javascript
// server/websocket/system.js
"use strict";

const crypto = require("crypto");

module.exports = function initSystemSocket(io) {
  const onlineUsers = new Map();

  const metrics = {
    online: 0,
    wallets: 0,
    casinoPlayers: 0,
    miners: 0,
    activeSwaps: 0,
    activeGames: 0,
    activeTournaments: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    totalTrades: 0,
    totalRewards: 0,
    updatedAt: Date.now()
  };

  const announcements = [];
  const notifications = [];

  function now() {
    return Date.now();
  }

  function createId() {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `sys_${now()}_${crypto.randomBytes(6).toString("hex")}`;
  }

  function emitMetrics() {
    metrics.online = onlineUsers.size;
    metrics.updatedAt = now();
    io.emit("system:metrics", { ...metrics });
  }

  function broadcast(event, payload) {
    io.emit(event, payload);
  }

  function notify(userId, title, message, type = "info") {
    const uid = String(userId ?? "").trim();
    if (!uid) return null;

    const payload = {
      id: createId(),
      title: String(title || "Notification"),
      message: String(message || ""),
      type: String(type || "info"),
      time: now()
    };

    notifications.unshift(payload);
    if (notifications.length > 200) {
      notifications.length = 200;
    }

    io.to(`user:${uid}`).emit("system:notification", payload);
    return payload;
  }

  function announcement(title, message) {
    const payload = {
      id: createId(),
      title: String(title || "Announcement"),
      message: String(message || ""),
      time: now()
    };

    announcements.unshift(payload);
    if (announcements.length > 100) {
      announcements.length = 100;
    }

    broadcast("system:announcement", payload);
    return payload;
  }

  function setMetric(key, value) {
    if (!Object.prototype.hasOwnProperty.call(metrics, key) || key === "online") {
      return;
    }
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) {
      metrics[key] = num;
      emitMetrics();
    }
  }

  io.on("connection", (socket) => {
    socket.on("system:auth", (payload) => {
      const uid = String(payload?.userId ?? "").trim();
      if (!uid) return;

      socket.userId = uid;
      socket.join(`user:${uid}`);
      onlineUsers.set(uid, {
        socketId: socket.id,
        connectedAt: now()
      });

      socket.emit("system:ready", {
        connected: true,
        serverTime: now()
      });

      emitMetrics();
    });

    socket.on("system:ping", () => {
      socket.emit("system:pong", { time: now() });
    });

    socket.on("system:sync", () => {
      socket.emit("system:sync", {
        metrics: { ...metrics },
        announcements: announcements.slice(0, 20),
        notifications: notifications.slice(0, 20)
      });
    });

    socket.on("system:status", (payload) => {
      if (!socket.userId) return;
      broadcast("system:status", payload);
    });

    socket.on("disconnect", () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId);
        emitMetrics();
      }
    });
  });

  const metricsTimer = setInterval(() => {
    emitMetrics();
  }, 10000);

  if (typeof metricsTimer.unref === "function") {
    metricsTimer.unref();
  }

  return {
    onlineUsers,
    metrics,
    announcement,
    notify,
    broadcast,
    emitMetrics,
    setMetric
  };
};
```[span_23](start_span)[span_23](end_span)

---

### 2. النسخة المحسّنة لـ `server/websocket/market.js` و`server/websocket/wallet.js`

```javascript
// server/websocket/market.js
"use strict";

const crypto = require("crypto");

const PAIRS = Object.freeze([
  "BX/USDT",
  "BX/USDC",
  "BX/BTC",
  "BX/ETH",
  "BX/BNB",
  "BX/SOL",
  "BX/TON",
  "BX/XRP",
  "BX/TRX",
  "BX/LTC",
  "BX/DOGE"
]);

module.exports = function initMarketSocket(io) {
  const subscribers = new Map();
  const trades = [];
  const candles = [];
  const orderBook = {
    bids: [],
    asks: []
  };

  const market = {
    status: "prelaunch",
    dao: true,
    launchAt: new Date("2026-01-01T00:00:00Z").getTime(),
    pair: "BX/USDT",
    price: 0.5,
    open: 0.5,
    high: 0.5,
    low: 0.5,
    close: 0.5,
    change: 0,
    volume: 0,
    spread: 0,
    holders: 0,
    updatedAt: Date.now()
  };

  function now() {
    return Date.now();
  }

  function createTradeId() {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `trd_${now()}_${crypto.randomBytes(6).toString("hex")}`;
  }

  function broadcast(event, payload) {
    io.emit(event, payload);
  }

  function updateMarket() {
    market.updatedAt = now();
    broadcast("market:update", { ...market });
  }

  function pushTrade(trade) {
    if (!trade || typeof trade !== "object") return;
    const normalized = {
      id: trade.id || createTradeId(),
      type: trade.type === "sell" ? "sell" : "buy",
      userId: trade.userId ? String(trade.userId) : undefined,
      pair: String(trade.pair || market.pair),
      amount: String(trade.amount ?? "0"),
      price: String(trade.price ?? market.price),
      time: Number(trade.time) || now()
    };

    trades.unshift(normalized);
    if (trades.length > 500) {
      trades.length = 500;
    }

    broadcast("market:trade", normalized);
  }

  function updatePrice(price) {
    const nextPrice = Number(price);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;

    market.price = nextPrice;
    market.close = nextPrice;
    market.high = Math.max(Number(market.high) || nextPrice, nextPrice);
    market.low = market.low > 0 ? Math.min(Number(market.low), nextPrice) : nextPrice;
    market.change = market.open > 0
      ? ((market.close - market.open) / market.open) * 100
      : 0;

    updateMarket();
  }

  function addVolume(volume) {
    const add = Number(volume);
    if (!Number.isFinite(add) || add <= 0) return;
    market.volume = Number(market.volume || 0) + add;
    updateMarket();
  }

  function setOrderBook(nextBook) {
    if (!nextBook || typeof nextBook !== "object") return;
    orderBook.bids = Array.isArray(nextBook.bids) ? nextBook.bids : [];
    orderBook.asks = Array.isArray(nextBook.asks) ? nextBook.asks : [];
    broadcast("market:orderbook", orderBook);
  }

  function createCandle() {
    candles.unshift({
      time: now(),
      open: market.open,
      high: market.high,
      low: market.low,
      close: market.close,
      volume: market.volume
    });

    if (candles.length > 1000) {
      candles.length = 1000;
    }
  }

  function checkLaunch() {
    if (market.dao && now() >= market.launchAt) {
      market.dao = false;
      market.status = "live";
      broadcast("market:live", { ...market });
    }
  }

  io.on("connection", (socket) => {
    socket.on("market:auth", (payload) => {
      const uid = String(payload?.userId ?? "").trim();
      if (!uid) return;

      socket.userId = uid;
      socket.join(`market:${uid}`);
      subscribers.set(uid, socket.id);

      socket.emit("market:ready", {
        status: market.status,
        dao: market.dao,
        launchAt: market.launchAt,
        pair: market.pair
      });
    });

    socket.on("market:sync", () => {
      socket.emit("market:sync", {
        market: { ...market },
        pairs: PAIRS,
        trades: trades.slice(0, 100),
        candles: candles.slice(0, 200),
        orderBook
      });
    });

    socket.on("market:pair", (payload) => {
      const pair = String(payload?.pair || "").trim().toUpperCase();
      if (!PAIRS.includes(pair)) return;
      socket.emit("market:pair", { pair });
    });

    socket.on("market:book", () => {
      socket.emit("market:orderbook", orderBook);
    });

    socket.on("market:watch", (payload) => {
      if (!socket.userId) return;
      socket.emit("market:watch", payload);
    });

    socket.on("market:ping", () => {
      socket.emit("market:pong", { time: now() });
    });

    socket.on("disconnect", () => {
      if (socket.userId) {
        subscribers.delete(socket.userId);
      }
    });
  });

  const launchTimer = setInterval(() => {
    checkLaunch();
  }, 3000);

  const candleTimer = setInterval(() => {
    createCandle();
  }, 60000);

  if (typeof launchTimer.unref === "function") launchTimer.unref();
  if (typeof candleTimer.unref === "function") candleTimer.unref();

  return {
    market,
    trades,
    candles,
    orderBook,
    subscribers,
    updatePrice,
    addVolume,
    setOrderBook,
    pushTrade,
    broadcast
  };
};
```[span_24](start_span)[span_24](end_span)

```javascript
// server/websocket/wallet.js
"use strict";

module.exports = function initWalletSocket(io) {
  const onlineUsers = new Map();

  function room(userId) {
    return `wallet:${String(userId ?? "").trim()}`;
  }

  function emitToUser(userId, event, payload) {
    const uid = String(userId ?? "").trim();
    if (!uid) return;
    io.to(room(uid)).emit(event, payload);
  }

  function emitWallet(userId, payload) {
    emitToUser(userId, "wallet:update", payload);
  }

  function emitBalance(userId, coin, balance) {
    emitToUser(userId, "wallet:balance", {
      coin,
      balance,
      time: Date.now()
    });
  }

  function emitDeposit(userId, payload) {
    emitToUser(userId, "wallet:deposit", payload);
  }

  function emitWithdraw(userId, payload) {
    emitToUser(userId, "wallet:withdraw", payload);
  }

  function emitTransfer(userId, payload) {
    emitToUser(userId, "wallet:transfer", payload);
  }

  function emitSwap(userId, payload) {
    emitToUser(userId, "wallet:swap", payload);
  }

  function emitMining(userId, payload) {
    emitToUser(userId, "wallet:mining", payload);
  }

  function emitReward(userId, payload) {
    emitToUser(userId, "wallet:reward", payload);
  }

  function emitVIP(userId, payload) {
    emitToUser(userId, "wallet:vip", payload);
  }

  function emitNotification(userId, title, message) {
    emitToUser(userId, "wallet:notification", {
      title: String(title || "Wallet"),
      message: String(message || ""),
      time: Date.now()
    });
  }

  io.on("connection", (socket) => {
    socket.on("wallet:auth", (payload) => {
      const uid = String(payload?.userId ?? "").trim();
      if (!uid) return;

      socket.userId = uid;
      socket.join(room(uid));
      onlineUsers.set(uid, socket.id);

      socket.emit("wallet:ready", {
        connected: true,
        time: Date.now()
      });
    });

    socket.on("wallet:ping", () => {
      socket.emit("wallet:pong", { time: Date.now() });
    });

    socket.on("disconnect", () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId);
      }
    });
  });

  return {
    onlineUsers,
    emitWallet,
    emitBalance,
    emitDeposit,
    emitWithdraw,
    emitTransfer,
    emitSwap,
    emitMining,
    emitReward,
    emitVIP,
    emitNotification
  };
};
```[span_25](start_span)[span_25](end_span)

