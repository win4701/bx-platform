"use strict";

/* =========================================================
   BXS TRADES FEED — ENTERPRISE MARKET STREAM (HARDENED)
========================================================= */

const crypto = require("crypto");
const redis = require("../core/redis");
const ws = require("../ws/wsHub");
const candle = require("../engines/candleEngine");

const MAX_TRADES = 500;
const FEED_TTL = 86400;

function tradeId() {
  return crypto.randomBytes(12).toString("hex");
}

function safeParseTrade(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object") return null;
    const price = Number(parsed.price);
    const amount = Number(parsed.amount);
    if (!Number.isFinite(price) || !Number.isFinite(amount)) return null;
    return {
      ...parsed,
      price,
      amount,
      timestamp: Number(parsed.timestamp) || Date.now()
    };
  } catch (_) {
    return null;
  }
}

async function publishTrade({ pair, price, amount, side = "buy", buyer = null, seller = null }) {
  const numericPrice = Number(price);
  const numericAmount = Number(amount);

  if (!pair || !Number.isFinite(numericPrice) || numericPrice <= 0 || !Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("invalid_trade_payload");
  }

  const trade = {
    id: tradeId(),
    pair: String(pair),
    price: numericPrice,
    amount: numericAmount,
    side: side === "sell" ? "sell" : "buy",
    buyer,
    seller,
    timestamp: Date.now()
  };

  await redis.lPush(`trades:${trade.pair}`, JSON.stringify(trade));
  await redis.lTrim(`trades:${trade.pair}`, 0, MAX_TRADES - 1);
  await redis.expire(`trades:${trade.pair}`, FEED_TTL);

  await redis.publish(`stream:trades:${trade.pair}`, JSON.stringify(trade));

  if (typeof candle?.updateCandle === "function") {
    await candle.updateCandle({
      pair: trade.pair,
      price: numericPrice,
      amount: numericAmount
    });
  }

  try {
    await ws.publish(`trades:${trade.pair}`, {
      type: "trade",
      ...trade
    });

    await ws.publish(`ticker:${trade.pair}`, {
      type: "ticker",
      pair: trade.pair,
      price: numericPrice,
      volume: numericAmount,
      timestamp: trade.timestamp
    });
  } catch (_) {}

  return trade;
}

async function getTrades({ pair, limit = 100 }) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, MAX_TRADES));
  const data = (await redis.lRange(`trades:${pair}`, 0, safeLimit - 1)) || [];
  return data.map(safeParseTrade).filter(Boolean);
}

async function lastPrice(pair) {
  const trades = await getTrades({ pair, limit: 1 });
  return trades[0]?.price || 0;
}

async function ticker(pair) {
  const trades = await getTrades({ pair, limit: 100 });
  if (!trades.length) {
    return null;
  }

  const prices = trades.map((t) => t.price);
  const volumes = trades.map((t) => t.amount);

  return {
    pair,
    last: trades[0].price,
    high: Math.max(...prices),
    low: Math.min(...prices),
    volume: Number(volumes.reduce((a, b) => a + b, 0).toFixed(8)),
    trades: trades.length
  };
}

async function snapshot(pair) {
  return {
    ticker: await ticker(pair),
    trades: await getTrades({ pair, limit: 50 })
  };
}

function start() {
  console.log("📡 BXS Trades Feed LIVE");
}

module.exports = {
  start,
  publishTrade,
  getTrades,
  lastPrice,
  ticker,
  snapshot
};
