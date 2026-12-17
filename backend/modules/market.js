// backend/modules/market.js
"use strict";

const express = require("express");
const Joi = require("joi");

const router = express.Router();

const matching = require("../engines/matchingEngine");
const market = require("../engines/marketEngine");
const tradesFeed = require("../engines/tradesFeed");
const orderbook = require("../engines/orderbookEngine");
const candle = require("../engines/candleEngine");
const auth = require("../middleware/auth");
const redis = require("../core/redis");
const ws = require("../ws/wsHub");

const DEFAULT_PAIR = "BX_USDT";
const MAX_ORDER_SIZE = 1_000_000;

const orderSchema = Joi.object({
  side: Joi.string().valid("buy", "sell").required(),
  pair: Joi.string().trim().default(DEFAULT_PAIR),
  price: Joi.number().positive().required(),
  amount: Joi.number().positive().max(MAX_ORDER_SIZE).required()
});

const marketSchema = Joi.object({
  side: Joi.string().valid("buy", "sell").required(),
  pair: Joi.string().trim().default(DEFAULT_PAIR),
  amount: Joi.number().positive().max(MAX_ORDER_SIZE).required()
});

function ok(res, data = {}) {
  return res.json({ success: true, ...data });
}

function fail(res, error = "error", code = 400) {
  return res.status(code).json({ success: false, error });
}

async function idempotency(req, res, next) {
  const key = req.headers["x-idempotency-key"];
  if (!key || !redis?.getCache || !redis?.setCache) return next();

  try {
    const cacheKey = `market:idem:${String(key).slice(0, 128)}`;
    const exists = await redis.getCache(cacheKey);
    if (exists) return fail(res, "duplicate_request", 409);
    await redis.setCache(cacheKey, true, 60);
    return next();
  } catch {
    return next();
  }
}

async function rateLimit(req, res, next) {
  if (!redis?.incr) return next();

  try {
    const key = `market:rl:${req.user.id}`;
    const count = Number(await redis.incr(key));
    if (count === 1 && typeof redis.expire === "function") {
      await redis.expire(key, 1);
    }
    if (count > 15) return fail(res, "rate_limited", 429);
    return next();
  } catch {
    return next();
  }
}

router.post("/order", auth, idempotency, rateLimit, async (req, res) => {
  try {
    const { error, value } = orderSchema.validate(req.body);
    if (error) return fail(res, error.details[0].message, 400);

    const submitOrder = typeof matching.addOrder === "function" ? matching.addOrder : market.placeOrder;
    const order = await submitOrder({
      userId: req.user.id,
      side: value.side,
      pair: value.pair,
      price: value.price,
      amount: value.amount
    });

    try {
      await ws?.sendToUser?.(req.user.id, { type: "order_created", orderId: order.id });
    } catch (_) {}

    return ok(res, { order });
  } catch (e) {
    console.error("[Market Order]", e.message);
    return fail(res, e.message || "order_failed", 400);
  }
});

router.post("/market", auth, idempotency, rateLimit, async (req, res) => {
  try {
    const { error, value } = marketSchema.validate(req.body);
    if (error) return fail(res, error.details[0].message, 400);

    if (typeof market.marketOrder !== "function") {
      return fail(res, "market_order_unavailable", 501);
    }

    const order = await market.marketOrder({
      userId: req.user.id,
      side: value.side,
      amount: value.amount,
      pair: value.pair
    });

    return ok(res, { order });
  } catch (e) {
    return fail(res, e.message || "market_order_failed", 400);
  }
});

router.get("/orderbook", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const depth = typeof matching.getOrderBook === "function"
      ? await matching.getOrderBook(pair)
      : orderbook.snapshot(pair);

    return ok(res, { depth });
  } catch {
    return fail(res, "orderbook_failed", 500);
  }
});

router.get("/trades", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const trades = await tradesFeed.getTrades({ pair, limit });
    return ok(res, { trades });
  } catch {
    return fail(res, "trades_failed", 500);
  }
});

router.get("/candles", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const timeframe = String(req.query.timeframe || "1m");
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const candles = await candle.getCandles({ pair, timeframe, limit });
    return ok(res, { candles });
  } catch {
    return fail(res, "candles_failed", 500);
  }
});

router.get("/price", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const price = await market.getPrice(pair);
    return ok(res, { pair, price });
  } catch {
    return fail(res, "price_failed", 500);
  }
});

router.get("/stats", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const stats = typeof matching.stats === "function" ? matching.stats() : await market.stats(pair);
    return ok(res, { stats });
  } catch {
    return fail(res, "stats_failed", 500);
  }
});

router.post("/cancel", auth, async (req, res) => {
  try {
    const orderId = String(req.body?.orderId || "").trim();
    if (!orderId) {
      return fail(res, "invalid_order_id", 400);
    }

    const cancelFn = typeof matching.cancelOrder === "function" ? matching.cancelOrder : market.cancelOrder;
    await cancelFn({ userId: req.user.id, orderId });
    return ok(res, { cancelled: true });
  } catch (e) {
    return fail(res, e.message || "cancel_failed", 400);
  }
});

router.get("/ticker", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const ticker = await tradesFeed.ticker(pair);
    return ok(res, { ticker });
  } catch {
    return fail(res, "ticker_failed", 500);
  }
});

router.get("/snapshot", async (req, res) => {
  try {
    const pair = String(req.query.pair || DEFAULT_PAIR).trim().toUpperCase();
    const snapshot = await tradesFeed.snapshot(pair);
    return ok(res, { snapshot });
  } catch {
    return fail(res, "snapshot_failed", 500);
  }
});

router.get("/health", async (_req, res) => {
  return ok(res, {
    status: "ok",
    ws: ws?.getStats?.() || null,
    time: Date.now()
  });
});

module.exports = router;
