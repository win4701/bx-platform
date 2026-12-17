"use strict";

const WebSocket = require("ws");
const wsHub = require("./wsHub");
const tradesFeed = require("../engines/tradesFeed");
const marketEngine = require("../engines/marketEngine");
const redis = require("../core/redis");

let initialized = false;

function initMarketWS() {
  if (initialized) return;
  initialized = true;

  console.log("📡 Market WS initialized");
  tradesFeed.attachWS?.(wsHub);

  if (typeof redis?.subscribe === "function") {
    redis.subscribe("market_trade", (msg) => {
      const symbol = msg?.symbol || msg?.pair;
      if (symbol) {
        wsHub.broadcast(`market:${symbol}`, msg);
      }
    });
  }
}

async function sendSnapshot(ws, symbol) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;

  try {
    const cleanSymbol = String(symbol || "").trim().toUpperCase();
    const [price, orderbook, trades] = await Promise.all([
      marketEngine.getPrice(cleanSymbol),
      marketEngine.orderbook(cleanSymbol),
      typeof tradesFeed.getTrades === "function"
        ? tradesFeed.getTrades({ pair: cleanSymbol, limit: 100 }).catch(() => tradesFeed.getTrades(cleanSymbol))
        : []
    ]);

    ws.send(
      JSON.stringify({
        type: "snapshot",
        symbol: cleanSymbol,
        data: {
          price,
          orderbook,
          trades
        }
      })
    );
  } catch (e) {
    console.error("[MarketWS] Snapshot error:", e.message);
  }
}

function handleConnection(ws) {
  ws.on("message", (msg) => {
    try {
      const raw = typeof msg === "string" ? msg : msg.toString("utf8");
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;

      switch (data.type) {
        case "subscribe": {
          const symbol = String(data.symbol || "").trim().toUpperCase();
          if (!symbol) return;
          if (ws.symbol && ws.symbol !== symbol) {
            wsHub.unsubscribe(ws, `market:${ws.symbol}`);
          }
          ws.symbol = symbol;
          wsHub.subscribe(ws, `market:${symbol}`);
          sendSnapshot(ws, symbol);
          break;
        }
        case "unsubscribe": {
          const symbol = String(data.symbol || ws.symbol || "").trim().toUpperCase();
          if (symbol) {
            wsHub.unsubscribe(ws, `market:${symbol}`);
          }
          if (ws.symbol === symbol) {
            ws.symbol = null;
          }
          break;
        }
      }
    } catch (e) {
      console.error("[MarketWS] Message error:", e.message);
    }
  });
}

async function pushTrade(trade) {
  try {
    if (typeof redis?.publish === "function") {
      await redis.publish("market_trade", trade);
    } else {
      const symbol = trade?.symbol || trade?.pair;
      if (symbol) {
        wsHub.broadcast(`market:${symbol}`, trade);
      }
    }
  } catch (e) {
    console.error("[MarketWS] Push trade failed:", e.message);
  }
}

function pushOrderbook(symbol, data) {
  const cleanSymbol = String(symbol || "").trim().toUpperCase();
  if (!cleanSymbol) return;
  wsHub.broadcast(`market:${cleanSymbol}`, {
    type: "orderbook_update",
    symbol: cleanSymbol,
    data
  });
}

function pushPrice(symbol, price) {
  const cleanSymbol = String(symbol || "").trim().toUpperCase();
  if (!cleanSymbol) return;
  wsHub.broadcast(`market:${cleanSymbol}`, {
    type: "price",
    symbol: cleanSymbol,
    price
  });
}

module.exports = {
  initMarketWS,
  handleConnection,
  pushTrade,
  pushOrderbook,
  pushPrice
};
