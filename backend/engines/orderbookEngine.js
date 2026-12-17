"use strict";

/* =========================================================
   BLOXIO ORDERBOOK ENGINE — DECIMAL HARDENED DEPTH SYSTEM
========================================================= */

const redis = require("../core/redis");
const ws = require("../ws/wsHub");

const MAX_DEPTH = 50;
const SCALE = 10n ** 18n;
const books = Object.create(null);

function toUnits(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error("invalid_decimal");
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error("invalid_decimal");
  }
  const s = String(value).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(s)) {
    throw new Error("invalid_decimal");
  }
  const [whole, fraction = ""] = s.split(".");
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(18, "0"));
}

function fromUnits(units) {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const whole = abs / SCALE;
  const frac = String(abs % SCALE).padStart(18, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

function compareUnitsDesc(a, b) {
  if (b > a) return 1;
  if (b < a) return -1;
  return 0;
}

function compareUnitsAsc(a, b) {
  if (a > b) return 1;
  if (a < b) return -1;
  return 0;
}

function initPair(pair) {
  if (books[pair]) return;
  books[pair] = {
    bids: new Map(), // priceUnits -> amountUnits
    asks: new Map(), // priceUnits -> amountUnits
    sequence: 0,
    updatedAt: Date.now()
  };
}

function sorted(map, side) {
  const entries = [];
  for (const [priceUnits, amountUnits] of map.entries()) {
    if (amountUnits <= 0n) continue;
    entries.push({ priceUnits, amountUnits });
  }

  entries.sort((a, b) =>
    side === "bids"
      ? compareUnitsDesc(a.priceUnits, b.priceUnits)
      : compareUnitsAsc(a.priceUnits, b.priceUnits)
  );

  return entries.slice(0, MAX_DEPTH).map((item) => ({
    price: fromUnits(item.priceUnits),
    amount: fromUnits(item.amountUnits)
  }));
}

function snapshot(pair) {
  initPair(pair);
  const b = books[pair];

  return {
    pair,
    sequence: b.sequence,
    bids: sorted(b.bids, "bids"),
    asks: sorted(b.asks, "asks"),
    updatedAt: b.updatedAt
  };
}

async function update({ pair, side, price, amount }) {
  initPair(pair);
  const b = books[pair];
  const map = side === "buy" ? b.bids : b.asks;

  const priceUnits = toUnits(price);
  const amountUnits = toUnits(amount);

  if (amountUnits <= 0n) {
    map.delete(priceUnits);
  } else {
    map.set(priceUnits, amountUnits);
  }

  b.sequence += 1;
  b.updatedAt = Date.now();

  const snap = snapshot(pair);

  try {
    if (typeof redis?.setCache === "function") {
      await redis.setCache(`orderbook:${pair}`, snap, 60);
    }
  } catch (e) {
    console.error("[Orderbook] Redis cache failed:", e.message);
  }

  try {
    if (typeof ws?.publish === "function") {
      await ws.publish(`depth:${pair}`, {
        type: "depth",
        pair,
        sequence: b.sequence,
        side,
        price: fromUnits(priceUnits),
        amount: fromUnits(amountUnits)
      });
    }
  } catch (e) {
    console.error("[Orderbook] WS publish failed:", e.message);
  }
}

async function load(pair) {
  initPair(pair);

  try {
    const cached = typeof redis?.getCache === "function"
      ? await redis.getCache(`orderbook:${pair}`)
      : null;

    if (cached && Array.isArray(cached.bids) && Array.isArray(cached.asks)) {
      const bidsMap = new Map();
      const asksMap = new Map();

      for (const row of cached.bids) {
        bidsMap.set(toUnits(row.price), toUnits(row.amount));
      }
      for (const row of cached.asks) {
        asksMap.set(toUnits(row.price), toUnits(row.amount));
      }

      books[pair] = {
        bids: bidsMap,
        asks: asksMap,
        sequence: Number(cached.sequence || 0),
        updatedAt: Number(cached.updatedAt || Date.now())
      };
    }
  } catch (e) {
    console.error("[Orderbook] Load failed:", e.message);
  }

  return snapshot(pair);
}

function spread(pair) {
  const s = snapshot(pair);
  if (!s.bids.length || !s.asks.length) return null;
  const bestBid = toUnits(s.bids[0].price);
  const bestAsk = toUnits(s.asks[0].price);
  return fromUnits(bestAsk - bestBid);
}

function mid(pair) {
  const s = snapshot(pair);
  if (!s.bids.length || !s.asks.length) return null;
  const bestBid = toUnits(s.bids[0].price);
  const bestAsk = toUnits(s.asks[0].price);
  return fromUnits((bestBid + bestAsk) / 2n);
}

function imbalance(pair) {
  const s = snapshot(pair);
  const bidsVol = s.bids.reduce((acc, x) => acc + Number(x.amount), 0);
  const asksVol = s.asks.reduce((acc, x) => acc + Number(x.amount), 0);
  const total = bidsVol + asksVol;
  if (total === 0) return 0;
  return Number(((bidsVol - asksVol) / total).toFixed(4));
}

async function broadcast(pair) {
  try {
    if (typeof ws?.publish === "function") {
      await ws.publish(`depth:${pair}`, {
        type: "snapshot",
        ...snapshot(pair)
      });
    }
  } catch (e) {
    console.error("[Orderbook] Broadcast failed:", e.message);
  }
}

function start() {
  console.log("📚 BXS Orderbook Engine LIVE");
}

module.exports = {
  start,
  update,
  snapshot,
  load,
  spread,
  mid,
  imbalance,
  broadcast
};
