
"use strict";

/**
 * BLOXIO — PostgreSQL-backed Matching Engine
 *
 * PostgreSQL is the source of truth.
 * Order reservation and order insertion are atomic.
 * Each fill, both asset transfers, both fees, wallet logs,
 * order updates and trade record are committed atomically.
 *
 * Fee policy:
 * Buyer: 0.2% in base asset (BX).
 * Seller: 0.2% in quote asset (USDT).
 * Destination: BXS_FEE_USER_ID.
 */

const crypto = require("crypto");
const db = require("../database");
const ws = require("../ws/wsHub");
const candle = require("../engines/candleEngine");

/* CONFIG */

const DEFAULT_PAIRS = ["BX_USDT"];

const PAIRS = Object.freeze(
  (process.env.BXS_TRADING_PAIRS || DEFAULT_PAIRS.join(","))
    .split(",")
    .map(value => value.trim().toUpperCase())
    .filter(Boolean)
);

const SCALE = 10n ** 18n;
const FEE_RATE_UNITS = 2n * 10n ** 15n;

const LOOP_DELAY_MS = Math.max(
  25,
  Number.parseInt(process.env.BXS_MATCH_LOOP_MS || "250", 10) || 250
);

const MAX_MATCHES_PER_CYCLE = Math.max(
  1,
  Number.parseInt(process.env.BXS_MAX_MATCHES_PER_CYCLE || "100", 10) || 100
);

const books = new Map();

let running = false;
let started = false;
let loopPromise = null;
let feeWalletVerified = false;

/* ERRORS */

function fail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

/* VALIDATION */

function parseId(value, field = "userId") {
  const text = String(value ?? "");

  if (!/^[1-9]\d{0,18}$/.test(text)) {
    throw fail(`invalid_${field}`);
  }

  return text;
}

function parseUnits(value, field = "amount") {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw fail(`invalid_${field}`);
  }

  const text = String(value ?? "").trim();
  const match = /^(\d{1,18})(?:\.(\d{1,18}))?$/.exec(text);

  if (!match) {
    throw fail(`invalid_${field}`);
  }

  const whole = BigInt(match[1]);
  const fraction = BigInt(
    (match[2] || "").padEnd(18, "0") || "0"
  );

  const units = whole * SCALE + fraction;

  if (units <= 0n) {
    throw fail(`invalid_${field}`);
  }

  return units;
}

function toUnits(value, field = "database_decimal") {
  const text = String(value ?? "0");
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);

  if (!match) {
    throw fail(`invalid_${field}`);
  }

  const fraction = (match[3] || "")
    .slice(0, 18)
    .padEnd(18, "0");

  const units =
    BigInt(match[2]) * SCALE +
    BigInt(fraction || "0");

  return match[1] ? -units : units;
}

function fromUnits(units) {
  const negative = units < 0n;
  const absolute = negative ? -units : units;

  const whole = absolute / SCALE;

  const fraction = (absolute % SCALE)
    .toString()
    .padStart(18, "0");

  const result = `${whole}.${fraction}`
    .replace(/\.?0+$/, "");

  return negative ? `-${result}` : result;
}

function multiplyUnits(left, right) {
  return (left * right) / SCALE;
}

function validatePair(pair) {
  const value = String(pair || "")
    .trim()
    .toUpperCase();

  if (!PAIRS.includes(value)) {
    throw fail("unsupported_trading_pair");
  }

  const assets = value.split("_");

  if (
    assets.length !== 2 ||
    !assets.every(asset => /^[A-Z0-9]{2,20}$/.test(asset))
  ) {
    throw fail("invalid_trading_pair");
  }

  return {
    pair: value,
    baseAsset: assets[0],
    quoteAsset: assets[1]
  };
}

function getFeeWalletId() {
  return parseId(
    process.env.BXS_FEE_USER_ID,
    "fee_wallet_user_id"
  );
}

function validateOrderInput(input = {}) {
  const userId = parseId(input.userId);

  const {
    pair,
    baseAsset,
    quoteAsset
  } = validatePair(input.pair);

  const side = String(input.side || "").toLowerCase();

  if (side !== "buy" && side !== "sell") {
    throw fail("invalid_order_side");
  }

  const price = parseUnits(input.price, "price");
  const amount = parseUnits(input.amount, "amount");

  return {
    userId,
    pair,
    baseAsset,
    quoteAsset,
    side,
    price,
    amount
  };
}

/* DATABASE HELPERS */

async function ensureBalance(client, userId, asset) {
  await client.query(
    `INSERT INTO wallet_balances
       (user_id, asset, balance, locked)
     VALUES ($1, $2, 0, 0)
     ON CONFLICT (user_id, asset) DO NOTHING`,
    [userId, asset]
  );
}

async function insertWalletTransaction(
  client,
  {
    userId,
    asset,
    amount,
    type,
    reason,
    meta = {}
  }
) {
  if (toUnits(amount) === 0n) return;

  await client.query(
    `INSERT INTO wallet_transactions
       (user_id, asset, amount, type, reason, meta)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      userId,
      asset,
      amount,
      type,
      reason,
      JSON.stringify(meta)
    ]
  );
}

async function withTransaction(work) {
  const client = await db.pool.connect();

  try {
    await client.query("BEGIN");

    const result = await work(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "[BXS Matching] rollback failed:",
        rollbackError.message
      );
    }

    throw error;
  } finally {
    client.release();
  }
}

async function lockPairTransaction(client, pair) {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtext($1))",
    [pair]
  );
}

async function lockBalances(client, entries) {
  const unique = new Map();

  for (const entry of entries) {
    unique.set(
      `${entry.userId}:${entry.asset}`,
      entry
    );
  }

  const ordered = [...unique.values()].sort((a, b) => {
    if (a.userId !== b.userId) {
      return BigInt(a.userId) < BigInt(b.userId) ? -1 : 1;
    }

    return a.asset.localeCompare(b.asset);
  });

  for (const entry of ordered) {
    await ensureBalance(
      client,
      entry.userId,
      entry.asset
    );

    const result = await client.query(
      `SELECT balance, locked
         FROM wallet_balances
        WHERE user_id = $1
          AND asset = $2
        FOR UPDATE`,
      [entry.userId, entry.asset]
    );

    if (!result.rows.length) {
      throw fail("wallet_balance_not_found");
    }
  }
}

/* ORDER BOOK LOADING */

async function loadOpenOrders(pair) {
  const result = await db.query(
    `SELECT
       order_uuid::text AS id,
       user_id::text AS "userId",
       pair,
       side,
       price::text AS price,
       amount::text AS amount,
       remaining::text AS remaining,
       status,
       created_at AS "createdAt"
     FROM orders
     WHERE pair = $1
       AND status = 'open'
       AND remaining > 0
     ORDER BY created_at ASC, id ASC`,
    [pair]
  );

  const buys = [];
  const sells = [];

  for (const row of result.rows) {
    const order = {
      ...row,
      priceUnits: toUnits(row.price),
      remainingUnits: toUnits(row.remaining),
      createdAtMs: new Date(row.createdAt).getTime()
    };

    if (row.side === "buy") {
      buys.push(order);
    } else if (row.side === "sell") {
      sells.push(order);
    }
  }

  buys.sort((a, b) => {
    if (a.priceUnits !== b.priceUnits) {
      return a.priceUnits > b.priceUnits ? -1 : 1;
    }

    return (
      a.createdAtMs - b.createdAtMs ||
      a.id.localeCompare(b.id)
    );
  });

  sells.sort((a, b) => {
    if (a.priceUnits !== b.priceUnits) {
      return a.priceUnits < b.priceUnits ? -1 : 1;
    }

    return (
      a.createdAtMs - b.createdAtMs ||
      a.id.localeCompare(b.id)
    );
  });

  const state = {
    buys,
    sells,
    sequence: (books.get(pair)?.sequence || 0) + 1,
    updatedAt: Date.now()
  };

  books.set(pair, state);

  return state;
}

function getState(pair) {
  if (!books.has(pair)) {
    books.set(pair, {
      buys: [],
      sells: [],
      sequence: 0,
      updatedAt: null
    });
  }

  return books.get(pair);
}

/* FEE WALLET VALIDATION */

async function verifyFeeWallet() {
  if (feeWalletVerified) return;

  const feeWalletId = getFeeWalletId();

  const user = await db.query(
    `SELECT id
       FROM users
      WHERE id = $1
      LIMIT 1`,
    [feeWalletId]
  );

  if (!user.rows.length) {
    throw fail("configured_fee_wallet_user_not_found");
  }

  const requiredTradeColumns = [
    "buyer_fee",
    "seller_fee",
    "buyer_fee_asset",
    "seller_fee_asset"
  ];

  const schemaCheck = await db.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'trades'
        AND column_name = ANY($1::text[])`,
    [requiredTradeColumns]
  );

  const availableColumns = new Set(
    schemaCheck.rows.map(row => row.column_name)
  );

  if (
    requiredTradeColumns.some(
      column => !availableColumns.has(column)
    )
  ) {
    throw fail("matching_schema_migration_required");
  }

  await withTransaction(async client => {
    await ensureBalance(client, feeWalletId, "BX");
    await ensureBalance(client, feeWalletId, "USDT");
  });

  feeWalletVerified = true;
}

/* ORDER ACCEPTANCE AND RESERVATION */

async function addOrder(input) {
  const orderInput = validateOrderInput(input);

  await verifyFeeWallet();

  const feeWalletId = getFeeWalletId();

  if (orderInput.userId === feeWalletId) {
    throw fail("fee_wallet_cannot_trade");
  }

  const reserveAsset =
    orderInput.side === "buy"
      ? orderInput.quoteAsset
      : orderInput.baseAsset;

  const reserveAmount =
    orderInput.side === "buy"
      ? multiplyUnits(
          orderInput.price,
          orderInput.amount
        )
      : orderInput.amount;

  const order = await withTransaction(async client => {
    await lockPairTransaction(
      client,
      orderInput.pair
    );

    await ensureBalance(
      client,
      orderInput.userId,
      reserveAsset
    );

    const reservation = await client.query(
      `UPDATE wallet_balances
          SET balance = balance - $1,
              locked = locked + $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3
          AND balance >= $1
        RETURNING user_id`,
      [
        fromUnits(reserveAmount),
        orderInput.userId,
        reserveAsset
      ]
    );

    if (!reservation.rowCount) {
      throw fail("insufficient_available_balance");
    }

    const inserted = await client.query(
      `INSERT INTO orders
         (user_id, pair, side, type,
          price, amount, remaining, status)
       VALUES ($1, $2, $3, 'limit', $4, $5, $5, 'open')
       RETURNING
         order_uuid::text AS id,
         user_id::text AS "userId",
         pair,
         side,
         price::text AS price,
         amount::text AS amount,
         remaining::text AS remaining,
         status,
         created_at AS "createdAt"`,
      [
        orderInput.userId,
        orderInput.pair,
        orderInput.side,
        fromUnits(orderInput.price),
        fromUnits(orderInput.amount)
      ]
    );

    const saved = inserted.rows[0];

    await insertWalletTransaction(client, {
      userId: orderInput.userId,
      asset: reserveAsset,
      amount: fromUnits(reserveAmount),
      type: "lock",
      reason: "limit_order_reservation",
      meta: {
        orderId: saved.id,
        pair: orderInput.pair,
        side: orderInput.side
      }
    });

    return saved;
  });

  await match(orderInput.pair);

  const refreshed = await db.query(
    `SELECT
       order_uuid::text AS id,
       user_id::text AS "userId",
       pair,
       side,
       price::text AS price,
       amount::text AS amount,
       remaining::text AS remaining,
       status,
       created_at AS "createdAt"
     FROM orders
     WHERE order_uuid = $1::uuid`,
    [order.id]
  );

  return refreshed.rows[0] || order;
}

/* RELEASE LOCKED FUNDS */

async function releaseOrderReservation(
  client,
  order,
  reason
) {
  const { baseAsset, quoteAsset } =
    validatePair(order.pair);

  const remaining = toUnits(order.remaining);

  if (remaining <= 0n) return;

  const asset =
    order.side === "buy"
      ? quoteAsset
      : baseAsset;

  const amount =
    order.side === "buy"
      ? multiplyUnits(
          toUnits(order.price),
          remaining
        )
      : remaining;

  const updated = await client.query(
    `UPDATE wallet_balances
        SET balance = balance + $1,
            locked = locked - $1,
            updated_at = NOW()
      WHERE user_id = $2
        AND asset = $3
        AND locked >= $1
      RETURNING user_id`,
    [
      fromUnits(amount),
      order.user_id,
      asset
    ]
  );

  if (!updated.rowCount) {
    throw fail("locked_balance_invariant_violation");
  }

  await insertWalletTransaction(client, {
    userId: String(order.user_id),
    asset,
    amount: fromUnits(amount),
    type: "unlock",
    reason,
    meta: {
      orderId: String(order.order_uuid),
      pair: order.pair
    }
  });
}

/* CANCEL ORDER */

async function cancelOrder({ userId, orderId: id }) {
  const ownerId = parseId(userId);

  if (!id || !/^[0-9a-f-]{36}$/i.test(String(id))) {
    throw fail("invalid_order_id");
  }

  const pairLookup = await db.query(
    `SELECT pair
       FROM orders
      WHERE order_uuid = $1::uuid
        AND user_id = $2
      LIMIT 1`,
    [id, ownerId]
  );

  if (!pairLookup.rows.length) {
    throw fail("order_not_found");
  }

  const orderPair = pairLookup.rows[0].pair;

  const result = await withTransaction(async client => {
    // Lock pair first to preserve consistent lock ordering.
    await lockPairTransaction(client, orderPair);

    const found = await client.query(
      `SELECT
         order_uuid,
         user_id,
         pair,
         side,
         price::text AS price,
         remaining::text AS remaining,
         status
       FROM orders
       WHERE order_uuid = $1::uuid
         AND user_id = $2
       FOR UPDATE`,
      [id, ownerId]
    );

    if (!found.rows.length) {
      throw fail("order_not_found");
    }

    const order = found.rows[0];

    if (order.status !== "open") {
      throw fail("order_not_open");
    }

    await releaseOrderReservation(
      client,
      order,
      "order_cancelled"
    );

    await client.query(
      `UPDATE orders
          SET remaining = 0,
              status = 'cancelled',
              updated_at = NOW()
        WHERE order_uuid = $1::uuid`,
      [id]
    );

    return {
      id,
      status: "cancelled"
    };
  });

  await loadOpenOrders(orderPair);

  return result;
}

/* SELF-TRADE PREVENTION */

async function cancelNewerSelfTradeOrder(buy, sell) {
  const newer =
    buy.createdAtMs > sell.createdAtMs
      ? buy
      : sell;

  await withTransaction(async client => {
    const found = await client.query(
      `SELECT
         order_uuid,
         user_id,
         pair,
         side,
         price::text AS price,
         remaining::text AS remaining,
         status
       FROM orders
       WHERE order_uuid = $1::uuid
       FOR UPDATE`,
      [newer.id]
    );

    if (
      !found.rows.length ||
      found.rows[0].status !== "open"
    ) {
      return;
    }

    const order = found.rows[0];

    await releaseOrderReservation(
      client,
      order,
      "self_trade_prevention"
    );

    await client.query(
      `UPDATE orders
          SET remaining = 0,
              status = 'cancelled',
              updated_at = NOW()
        WHERE order_uuid = $1::uuid`,
      [newer.id]
    );
  });
}

/* ATOMIC TRADE EXECUTION */

async function executeFill(
  buySnapshot,
  sellSnapshot,
  pair
) {
  const feeWalletId = getFeeWalletId();

  const { baseAsset, quoteAsset } =
    validatePair(pair);

  return withTransaction(async client => {
    const ids = [
      buySnapshot.id,
      sellSnapshot.id
    ];

    const lockedOrders = await client.query(
      `SELECT
         order_uuid::text AS id,
         user_id::text AS "userId",
         pair,
         side,
         price::text AS price,
         amount::text AS amount,
         remaining::text AS remaining,
         status,
         created_at AS "createdAt"
       FROM orders
       WHERE order_uuid = ANY($1::uuid[])
       ORDER BY order_uuid
       FOR UPDATE`,
      [ids]
    );

    if (lockedOrders.rows.length !== 2) {
      return null;
    }

    const buy = lockedOrders.rows.find(
      row => row.side === "buy"
    );

    const sell = lockedOrders.rows.find(
      row => row.side === "sell"
    );

    if (
      !buy ||
      !sell ||
      buy.status !== "open" ||
      sell.status !== "open" ||
      buy.pair !== pair ||
      sell.pair !== pair
    ) {
      return null;
    }

    const buyPrice = toUnits(buy.price);
    const sellPrice = toUnits(sell.price);

    const buyRemaining = toUnits(buy.remaining);
    const sellRemaining = toUnits(sell.remaining);

    if (
      buyPrice < sellPrice ||
      buyRemaining <= 0n ||
      sellRemaining <= 0n
    ) {
      return null;
    }

    if (String(buy.userId) === String(sell.userId)) {
      return {
        selfTrade: true,
        buy,
        sell
      };
    }

    const buyTime =
      new Date(buy.createdAt).getTime();

    const sellTime =
      new Date(sell.createdAt).getTime();

    const maker =
      buyTime <= sellTime ? buy : sell;

    const taker =
      maker.id === buy.id ? sell : buy;

    const fill =
      buyRemaining < sellRemaining
        ? buyRemaining
        : sellRemaining;

    // Execute at the older order's price.
    const executionPrice = toUnits(maker.price);

    const quoteTotal =
      multiplyUnits(executionPrice, fill);

    const buyerReserved =
      multiplyUnits(buyPrice, fill);

    const priceImprovement =
      buyerReserved - quoteTotal;

    // Both parties pay 0.2%.
    const buyerFee =
      multiplyUnits(fill, FEE_RATE_UNITS);

    const sellerFee =
      multiplyUnits(quoteTotal, FEE_RATE_UNITS);

    const buyerReceives =
      fill - buyerFee;

    const sellerReceives =
      quoteTotal - sellerFee;

    if (
      fill <= 0n ||
      buyerReceives < 0n ||
      sellerReceives < 0n ||
      priceImprovement < 0n
    ) {
      throw fail("invalid_execution_amount");
    }

    await lockBalances(client, [
      { userId: buy.userId, asset: quoteAsset },
      { userId: buy.userId, asset: baseAsset },
      { userId: sell.userId, asset: baseAsset },
      { userId: sell.userId, asset: quoteAsset },
      { userId: feeWalletId, asset: baseAsset },
      { userId: feeWalletId, asset: quoteAsset }
    ]);

    // Release the buyer's reserved limit-price amount.
    const buyerLock = await client.query(
      `UPDATE wallet_balances
          SET locked = locked - $1,
              balance = balance + $2,
              updated_at = NOW()
        WHERE user_id = $3
          AND asset = $4
          AND locked >= $1
        RETURNING user_id`,
      [
        fromUnits(buyerReserved),
        fromUnits(priceImprovement),
        buy.userId,
        quoteAsset
      ]
    );

    if (!buyerLock.rowCount) {
      throw fail("buyer_locked_balance_invariant");
    }

    // Consume the seller's reserved base asset.
    const sellerLock = await client.query(
      `UPDATE wallet_balances
          SET locked = locked - $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3
          AND locked >= $1
        RETURNING user_id`,
      [
        fromUnits(fill),
        sell.userId,
        baseAsset
      ]
    );

    if (!sellerLock.rowCount) {
      throw fail("seller_locked_balance_invariant");
    }

    // Buyer receives base asset after fee.
    await client.query(
      `UPDATE wallet_balances
          SET balance = balance + $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3`,
      [
        fromUnits(buyerReceives),
        buy.userId,
        baseAsset
      ]
    );

    // Seller receives quote asset after fee.
    await client.query(
      `UPDATE wallet_balances
          SET balance = balance + $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3`,
      [
        fromUnits(sellerReceives),
        sell.userId,
        quoteAsset
      ]
    );

    // Institution receives both fee legs.
    await client.query(
      `UPDATE wallet_balances
          SET balance = balance + $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3`,
      [
        fromUnits(buyerFee),
        feeWalletId,
        baseAsset
      ]
    );

    await client.query(
      `UPDATE wallet_balances
          SET balance = balance + $1,
              updated_at = NOW()
        WHERE user_id = $2
          AND asset = $3`,
      [
        fromUnits(sellerFee),
        feeWalletId,
        quoteAsset
      ]
    );

    const buyRemainingAfter =
      buyRemaining - fill;

    const sellRemainingAfter =
      sellRemaining - fill;

    await client.query(
      `UPDATE orders
          SET remaining = $1,
              status = $2,
              updated_at = NOW()
        WHERE order_uuid = $3::uuid`,
      [
        fromUnits(buyRemainingAfter),
        buyRemainingAfter === 0n ? "filled" : "open",
        buy.id
      ]
    );

    await client.query(
      `UPDATE orders
          SET remaining = $1,
              status = $2,
              updated_at = NOW()
        WHERE order_uuid = $3::uuid`,
      [
        fromUnits(sellRemainingAfter),
        sellRemainingAfter === 0n ? "filled" : "open",
        sell.id
      ]
    );

    const tradeUuid = crypto.randomUUID();

    await client.query(
      `INSERT INTO trades
         (trade_uuid, pair, maker_id, taker_id,
          side, price, amount, fee,
          buyer_fee, seller_fee,
          buyer_fee_asset, seller_fee_asset)
       VALUES
         ($1::uuid, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12)`,
      [
        tradeUuid,
        pair,
        maker.userId,
        taker.userId,
        taker.side,
        fromUnits(executionPrice),
        fromUnits(fill),
        fromUnits(sellerFee),
        fromUnits(buyerFee),
        fromUnits(sellerFee),
        baseAsset,
        quoteAsset
      ]
    );

    const tradeMeta = {
      tradeId: tradeUuid,
      pair,
      price: fromUnits(executionPrice),
      amount: fromUnits(fill),
      buyerId: buy.userId,
      sellerId: sell.userId
    };

    // Wallet audit records.
    await insertWalletTransaction(client, {
      userId: buy.userId,
      asset: quoteAsset,
      amount: fromUnits(quoteTotal),
      type: "trade_debit",
      reason: "spot_trade",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: buy.userId,
      asset: quoteAsset,
      amount: fromUnits(priceImprovement),
      type: "trade_unlock",
      reason: "buy_price_improvement",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: buy.userId,
      asset: baseAsset,
      amount: fromUnits(buyerReceives),
      type: "trade_credit",
      reason: "spot_trade",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: sell.userId,
      asset: baseAsset,
      amount: fromUnits(fill),
      type: "trade_debit_locked",
      reason: "spot_trade",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: sell.userId,
      asset: quoteAsset,
      amount: fromUnits(sellerReceives),
      type: "trade_credit",
      reason: "spot_trade",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: feeWalletId,
      asset: baseAsset,
      amount: fromUnits(buyerFee),
      type: "trade_fee",
      reason: "buyer_trading_fee",
      meta: tradeMeta
    });

    await insertWalletTransaction(client, {
      userId: feeWalletId,
      asset: quoteAsset,
      amount: fromUnits(sellerFee),
      type: "trade_fee",
      reason: "seller_trading_fee",
      meta: tradeMeta
    });

    return {
      tradeId: tradeUuid,
      pair,
      price: fromUnits(executionPrice),
      amount: fromUnits(fill),
      buyerId: buy.userId,
      sellerId: sell.userId,
      makerId: maker.userId,
      takerId: taker.userId,
      buyerFee: fromUnits(buyerFee),
      sellerFee: fromUnits(sellerFee),
      buyerFeeAsset: baseAsset,
      sellerFeeAsset: quoteAsset,
      time: new Date().toISOString()
    };
  });
}

/* MARKET DATA */

function buildOrderBook(state, depth = 50) {
  const aggregate = orders => {
    const levels = new Map();

    for (const order of orders) {
      const key = fromUnits(order.priceUnits);

      const current = levels.get(key) || 0n;

      levels.set(
        key,
        current + order.remainingUnits
      );
    }

    return [...levels.entries()]
      .map(([price, amount]) => ({
        price,
        amount: fromUnits(amount)
      }))
      .slice(0, depth);
  };

  return {
    bids: aggregate(state.buys),
    asks: aggregate(state.sells),
    sequence: state.sequence,
    timestamp: Date.now()
  };
}

async function publishTrade(trade) {
  try {
    await ws.publish(
      `market:${trade.pair}`,
      {
        type: "trade",
        ...trade
      }
    );
  } catch (error) {
    console.error(
      "[BXS Matching] trade publish failed:",
      error.message
    );
  }

  try {
    await candle.updateCandle({
      pair: trade.pair,
      price: Number(trade.price),
      amount: Number(trade.amount)
    });
  } catch (error) {
    console.error(
      "[BXS Matching] candle update failed:",
      error.message
    );
  }
}

async function publishOrderBook(pair, state) {
  try {
    await ws.publish(
      `market:${pair}`,
      {
        type: "orderbook_update",
        symbol: pair,
        data: buildOrderBook(state)
      }
    );
  } catch (error) {
    console.error(
      "[BXS Matching] orderbook publish failed:",
      error.message
    );
  }
}

/* MATCHING */

async function match(pair) {
  const { pair: normalizedPair } = validatePair(pair);

  getFeeWalletId();

  const lockClient = await db.pool.connect();

  let ownsLock = false;

  const emittedTrades = [];

  try {
    const lockResult = await lockClient.query(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [normalizedPair]
    );

    ownsLock = Boolean(
      lockResult.rows[0]?.locked
    );

    if (!ownsLock) {
      return {
        pair: normalizedPair,
        locked: false,
        trades: []
      };
    }

    for (
      let count = 0;
      count < MAX_MATCHES_PER_CYCLE;
      count += 1
    ) {
      const state = await loadOpenOrders(normalizedPair);

      const buy = state.buys[0];
      const sell = state.sells[0];

      if (
        !buy ||
        !sell ||
        buy.priceUnits < sell.priceUnits
      ) {
        break;
      }

      if (String(buy.userId) === String(sell.userId)) {
        await cancelNewerSelfTradeOrder(buy, sell);
        continue;
      }

      const trade = await executeFill(
        buy,
        sell,
        normalizedPair
      );

      if (!trade) {
        await loadOpenOrders(normalizedPair);
        continue;
      }

      if (trade.selfTrade) {
        await cancelNewerSelfTradeOrder(
          {
            ...trade.buy,
            createdAtMs: new Date(
              trade.buy.createdAt
            ).getTime()
          },
          {
            ...trade.sell,
            createdAtMs: new Date(
              trade.sell.createdAt
            ).getTime()
          }
        );

        continue;
      }

      emittedTrades.push(trade);
    }

    const finalState =
      await loadOpenOrders(normalizedPair);

    await publishOrderBook(
      normalizedPair,
      finalState
    );

    for (const trade of emittedTrades) {
      await publishTrade(trade);
    }

    return {
      pair: normalizedPair,
      locked: true,
      trades: emittedTrades
    };
  } finally {
    if (ownsLock) {
      try {
        await lockClient.query(
          "SELECT pg_advisory_unlock(hashtext($1))",
          [normalizedPair]
        );
      } catch (error) {
        console.error(
          "[BXS Matching] advisory unlock failed:",
          error.message
        );
      }
    }

    lockClient.release();
  }
}

/* READ API */

async function getOrderBook(pair, depth = 50) {
  const { pair: normalizedPair } = validatePair(pair);

  const state = await loadOpenOrders(normalizedPair);

  return buildOrderBook(
    state,
    Math.max(1, Math.min(200, Number(depth) || 50))
  );
}

function stats() {
  const result = {};

  for (const pair of PAIRS) {
    const state = getState(pair);

    result[pair] = {
      buys: state.buys.length,
      sells: state.sells.length,
      sequence: state.sequence,
      updatedAt: state.updatedAt
    };
  }

  return {
    running,
    pairs: result
  };
}

/* ENGINE LIFECYCLE */

async function runLoop() {
  while (running) {
    for (const pair of PAIRS) {
      if (!running) break;

      try {
        await match(pair);
      } catch (error) {
        console.error(
          `[BXS Matching] ${pair}:`,
          error.message
        );
      }
    }

    if (running) {
      await new Promise(resolve =>
        setTimeout(resolve, LOOP_DELAY_MS)
      );
    }
  }
}

async function start() {
  if (started) return stats();

  if (
    !db ||
    !db.pool ||
    typeof db.pool.connect !== "function"
  ) {
    throw fail("database_pool_unavailable");
  }

  await verifyFeeWallet();

  for (const pair of PAIRS) {
    validatePair(pair);
    await loadOpenOrders(pair);
  }

  running = true;
  started = true;

  loopPromise = runLoop().finally(() => {
    running = false;
    started = false;
    loopPromise = null;
  });

  console.log(
    "[BXS Matching] PostgreSQL matching engine started"
  );

  return stats();
}

async function stop() {
  running = false;

  if (loopPromise) {
    await loopPromise;
  }

  started = false;

  return { stopped: true };
}

/* EXPORTS */

module.exports = {
  start,
  stop,
  addOrder,
  create: addOrder,
  cancelOrder,
  match,
  getOrderBook,
  stats
};
