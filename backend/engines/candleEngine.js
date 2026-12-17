// backend/engines/candleEngine.js
"use strict";

const db = require("../database");
const redis = require("../core/redis");
const ws = require("../ws/wsHub");

const TIMEFRAMES = Object.freeze({
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
});

const CACHE_TTL = 86400;
const ACTIVE_BUCKETS_KEY = "candle:active_buckets";

function bucket(time, tf) {
  return Math.floor(time / tf) * tf;
}

function key(pair, tf, time) {
  return `candle:${pair}:${tf}:${time}`;
}

async function updateCandle({ pair, price, amount }) {
  const p = Number(price);
  const a = Number(amount);

  if (!pair || !Number.isFinite(p) || p <= 0 || !Number.isFinite(a) || a <= 0) {
    return;
  }

  const now = Date.now();

  for (const tfKey of Object.keys(TIMEFRAMES)) {
    const tf = TIMEFRAMES[tfKey];
    const b = bucket(now, tf);
    const k = key(pair, tfKey, b);

    let candle = await redis.getCache(k);

    if (!candle) {
      candle = {
        pair,
        timeframe: tfKey,
        time: b,
        open: p,
        high: p,
        low: p,
        close: p,
        volume: a,
        trades: 1,
        vwapNumerator: p * a
      };
    } else {
      candle.high = Math.max(Number(candle.high), p);
      candle.low = Math.min(Number(candle.low), p);
      candle.close = p;
      candle.volume = Number(candle.volume) + a;
      candle.trades = Number(candle.trades || 0) + 1;
      candle.vwapNumerator = Number(candle.vwapNumerator || 0) + p * a;
    }

    candle.vwap = candle.volume > 0 ? candle.vwapNumerator / candle.volume : p;

    await redis.setCache(k, candle, CACHE_TTL);
    if (typeof redis.sAdd === "function") {
      await redis.sAdd(ACTIVE_BUCKETS_KEY, k);
    }

    try {
      await ws.publish(`kline:${pair}:${tfKey}`, candle);
    } catch (e) {
      console.error("[CandleEngine] WS publish failed:", e.message);
    }
  }
}

async function persist() {
  let keys = [];

  if (typeof redis.sMembers === "function") {
    keys = (await redis.sMembers(ACTIVE_BUCKETS_KEY)) || [];
  } else if (typeof redis.keys === "function") {
    keys = (await redis.keys("candle:*")) || [];
  }

  for (const k of keys) {
    const c = await redis.getCache(k);
    if (!c) {
      if (typeof redis.sRem === "function") {
        await redis.sRem(ACTIVE_BUCKETS_KEY, k);
      }
      continue;
    }

    await db.query(
      `INSERT INTO candles (pair, timeframe, time, open, high, low, close, volume, trades, vwap)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (pair, timeframe, time)
       DO UPDATE SET
         high = EXCLUDED.high,
         low = EXCLUDED.low,
         close = EXCLUDED.close,
         volume = EXCLUDED.volume,
         trades = EXCLUDED.trades,
         vwap = EXCLUDED.vwap`,
      [c.pair, c.timeframe, c.time, c.open, c.high, c.low, c.close, c.volume, c.trades, c.vwap]
    );
  }
}

let scheduler = null;

function start() {
  if (scheduler) return scheduler;
  console.log("📊 BXS Candle Engine started");
  scheduler = setInterval(() => {
    persist().catch((e) => console.error("[CandleEngine] Persist error:", e.message));
  }, 10_000);
  if (typeof scheduler.unref === "function") scheduler.unref();
  return scheduler;
}

async function getCandles({ pair, timeframe = "1m", limit = 100 }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const r = await db.query(
    `SELECT time, open, high, low, close, volume, trades, vwap
     FROM candles
     WHERE pair = $1 AND timeframe = $2
     ORDER BY time DESC
     LIMIT $3`,
    [pair, timeframe, safeLimit]
  );
  return r.rows.reverse();
}

async function getMarkPrice(pair) {
  const c = await getCandles({ pair, timeframe: "1m", limit: 1 });
  return c[0]?.close || 0;
}

async function getIndexPrice(pair) {
  return getMarkPrice(pair);
}

async function cleanup() {
  await db.query(
    `DELETE FROM candles
     WHERE time < EXTRACT(EPOCH FROM NOW() - INTERVAL '90 days') * 1000`
  );
}

module.exports = {
  updateCandle,
  getCandles,
  getMarkPrice,
  getIndexPrice,
  persist,
  cleanup,
  start
};
