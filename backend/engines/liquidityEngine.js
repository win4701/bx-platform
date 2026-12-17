"use strict";

/* =========================================================
   BXS LIQUIDITY ENGINE — ENTERPRISE MARKET MAKER (HARDENED)
========================================================= */

const redis = require("../core/redis");
const db = require("../database");
const ws = require("../ws/wsHub");
const market = require("../engines/marketEngine");

const PAIRS = ["BX_USDT"];
const BOT_ID = 0;
const LEVELS = 20;
const BASE_SPREAD = 0.002;
const MAX_EXPOSURE = 500_000;
const REFRESH_MS = 2000;

const state = {
  inventory: {},
  lastPrice: {},
  volatility: {}
};

let timer = null;
let running = false;

function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

async function nextPrice(pair) {
  const fetched = typeof market?.getPrice === "function" ? Number(await market.getPrice(pair)) : NaN;
  const fallbackPrice = Number.isFinite(fetched) && fetched > 0 ? fetched : 1;
  const current = Number.isFinite(state.lastPrice[pair]) && state.lastPrice[pair] > 0
    ? state.lastPrice[pair]
    : fallbackPrice;

  const volatility = Number.isFinite(state.volatility[pair]) && state.volatility[pair] > 0
    ? state.volatility[pair]
    : 0.002;

  const drift = gaussian() * volatility;
  let next = current * (1 + drift);
  if (!Number.isFinite(next) || next < 1) {
    next = 1;
  }

  const rounded = Number(next.toFixed(4));
  state.lastPrice[pair] = rounded;
  return rounded;
}

function getInventory(pair) {
  const val = Number(state.inventory[pair] || 0);
  return Number.isFinite(val) ? val : 0;
}

function getSpread(pair) {
  const inv = getInventory(pair);
  let spread = BASE_SPREAD;
  if (Math.abs(inv) > MAX_EXPOSURE * 0.5) {
    spread *= 2;
  }
  return spread;
}

function levelSize() {
  return Number((5 + Math.random() * 20).toFixed(4));
}

async function clearOld(pair) {
  await db.query(
    `DELETE FROM orders
     WHERE user_id = $1
       AND pair = $2
       AND status = 'open'`,
    [BOT_ID, pair]
  );
}

async function generate(pair) {
  const price = await nextPrice(pair);
  const s = getSpread(pair);

  await clearOld(pair);

  for (let i = 1; i <= LEVELS; i++) {
    const bid = Number(Math.max(0.0001, price - price * s * i).toFixed(4));
    const ask = Number((price + price * s * i).toFixed(4));
    const bidSize = levelSize();
    const askSize = levelSize();

    await db.query(
      `INSERT INTO orders (user_id, pair, side, price, amount, remaining, status, is_bot)
       VALUES ($1, $2, 'buy', $3, $4, $4, 'open', true)`,
      [BOT_ID, pair, bid, bidSize]
    );

    await db.query(
      `INSERT INTO orders (user_id, pair, side, price, amount, remaining, status, is_bot)
       VALUES ($1, $2, 'sell', $3, $4, $4, 'open', true)`,
      [BOT_ID, pair, ask, askSize]
    );
  }

  await redis.setCache(`mid:${pair}`, price, 5);

  try {
    await ws.publish(`market:${pair}`, {
      type: "liquidity",
      pair,
      price
    });
  } catch (_) {}

  return price;
}

async function loop() {
  for (const pair of PAIRS) {
    try {
      const price = await generate(pair);
      console.log("💧 MM", pair, price);
    } catch (e) {
      console.error("Liquidity:", e.message);
    }
  }
}

function start() {
  if (running) return;
  running = true;
  console.log("💧 BXS Market Maker LIVE");
  timer = setInterval(loop, REFRESH_MS);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}

function stop() {
  running = false;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function stats() {
  return {
    pairs: PAIRS,
    inventory: state.inventory,
    volatility: state.volatility
  };
}

module.exports = {
  start,
  stop,
  stats
};
