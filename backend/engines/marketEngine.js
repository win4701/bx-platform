"use strict";

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const ws = require("../ws/wsHub");
const candle = require("../engines/candleEngine");

const DEFAULT_PAIR = "BX_USDC";
const DEFAULT_PRICE = null;
const PRICE_CACHE_TTL = 5;

const FEE_RATE = process.env.TRADING_FEE_RATE || "0";
const FEE_RECIPIENT_ID =
  process.env.TRADING_FEE_RECIPIENT_ID || null;

const ACTIVE_STATUSES = [
  "open",
  "partially_filled"
];

const MAX_DECIMAL_SCALE = 18;
const MAX_INTEGER_DIGITS = 18;

/* =========================================================
   ERRORS
========================================================= */

function fail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

/* =========================================================
   DECIMAL UTILITIES
========================================================= */

function decimal(value, field = "amount") {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    throw fail(`invalid_${field}`);
  }

  if (
    typeof value === "number" &&
    !Number.isFinite(value)
  ) {
    throw fail(`invalid_${field}`);
  }

  const valueString = String(value).trim();

  if (
    !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(
      valueString
    )
  ) {
    throw fail(`invalid_${field}`);
  }

  const [integerPart, fractionPart = ""] =
    valueString.split(".");

  if (
    integerPart.length > MAX_INTEGER_DIGITS ||
    fractionPart.length > MAX_DECIMAL_SCALE
  ) {
    throw fail(`${field}_precision_exceeded`);
  }

  if (!/[1-9]/.test(valueString)) {
    throw fail(`${field}_must_be_positive`);
  }

  return valueString;
}

function decimalToUnits(value) {
  const [integerPart, fractionPart = ""] =
    String(value).split(".");

  const fraction = fractionPart.padEnd(18, "0");

  return (
    BigInt(integerPart) * 10n ** 18n +
    BigInt(fraction || "0")
  );
}

function unitsToDecimal(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;

  const integerPart = absolute / 10n ** 18n;

  const fractionPart = String(
    absolute % 10n ** 18n
  )
    .padStart(18, "0")
    .replace(/0+$/, "");

  const result = fractionPart
    ? `${integerPart}.${fractionPart}`
    : String(integerPart);

  return negative ? `-${result}` : result;
}

function multiplyDecimal(a, b) {
  const left = decimalToUnits(a);
  const right = decimalToUnits(b);

  const result =
    (left * right) / (10n ** 18n);

  return unitsToDecimal(result);
}

function subtractDecimal(a, b) {
  return unitsToDecimal(
    decimalToUnits(a) - decimalToUnits(b)
  );
}

function compareDecimal(a, b) {
  const left = decimalToUnits(a);
  const right = decimalToUnits(b);

  if (left > right) return 1;
  if (left < right) return -1;

  return 0;
}

/* =========================================================
   VALIDATION
========================================================= */

function normalizeUserId(value) {
  const id = String(value ?? "");

  if (!/^[1-9]\d*$/.test(id)) {
    throw fail("invalid_user_id");
  }

  if (!Number.isSafeInteger(Number(id))) {
    throw fail("invalid_user_id");
  }

  return id;
}

function normalizePair(value) {
  const pair = String(
    value || DEFAULT_PAIR
  ).trim().toUpperCase();

  if (
    !/^[A-Z0-9]{2,20}_[A-Z0-9]{2,20}$/.test(pair)
  ) {
    throw fail("invalid_trading_pair");
  }

  const [baseAsset, quoteAsset] = pair.split("_");

  if (baseAsset === quoteAsset) {
    throw fail("invalid_trading_pair");
  }

  return {
    pair,
    baseAsset,
    quoteAsset
  };
}

function validateSide(side) {
  if (side !== "buy" && side !== "sell") {
    throw fail("invalid_side");
  }

  return side;
}

function validateFeeConfiguration() {
  const feeRate = decimal(
    FEE_RATE,
    "fee_rate"
  );

  if (compareDecimal(feeRate, "1") > 0) {
    throw fail("invalid_fee_rate");
  }

  if (
    compareDecimal(feeRate, "0") > 0 &&
    !FEE_RECIPIENT_ID
  ) {
    throw fail("trading_fee_recipient_not_configured");
  }

  return feeRate;
}

/* =========================================================
   PRICE
========================================================= */

async function getPrice(pair = DEFAULT_PAIR) {
  const normalized = normalizePair(pair).pair;

  const cacheKey = `price:${normalized}`;

  const cached = await redis.getCache(cacheKey);

  if (
    cached !== null &&
    cached !== undefined &&
    compareDecimal(String(cached), "0") > 0
  ) {
    return String(cached);
  }

  const result = await db.query(
    `
      SELECT price
      FROM trades
      WHERE pair = $1
      ORDER BY id DESC
      LIMIT 1
    `,
    [normalized]
  );

  if (!result.rows.length) {
    return DEFAULT_PRICE;
  }

  const price = String(result.rows[0].price);

  await redis.setCache(
    cacheKey,
    price,
    PRICE_CACHE_TTL
  );

  return price;
}

/* =========================================================
   ORDER RESERVATION
========================================================= */

async function reserveOrderFunds({
  tx,
  userId,
  side,
  price,
  amount,
  quoteAsset,
  baseAsset
}) {
  const reserveAsset =
    side === "buy" ? quoteAsset : baseAsset;

  const reserveAmount =
    side === "buy"
      ? multiplyDecimal(price, amount)
      : amount;

  await ledger.freeze({
    userId,
    asset: reserveAsset,
    amount: reserveAmount,
    reason: "market_order_reservation",
    tx
  });

  return {
    asset: reserveAsset,
    amount: reserveAmount
  };
}

/* =========================================================
   RELEASE PRICE IMPROVEMENT
========================================================= */

async function releasePriceImprovement({
  tx,
  order,
  fill,
  executionPrice,
  quoteAsset
}) {
  if (order.side !== "buy") {
    return;
  }

  const limitPrice = String(order.price);

  if (
    compareDecimal(limitPrice, executionPrice) <= 0
  ) {
    return;
  }

  const difference = subtractDecimal(
    limitPrice,
    executionPrice
  );

  const releaseAmount = multiplyDecimal(
    difference,
    fill
  );

  if (compareDecimal(releaseAmount, "0") <= 0) {
    return;
  }

  await ledger.unfreeze({
    userId: order.user_id,
    asset: quoteAsset,
    amount: releaseAmount,
    reason: "trade_price_improvement",
    tx
  });
}

/* =========================================================
   ORDER INSERTION
========================================================= */

async function insertOrder({
  tx,
  userId,
  side,
  price,
  amount,
  pair
}) {
  const result = await tx.query(
    `
      INSERT INTO orders (
        user_id,
        pair,
        side,
        type,
        price,
        amount,
        remaining,
        status,
        created_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        $3,
        'limit',
        $4::numeric,
        $5::numeric,
        $5::numeric,
        'open',
        NOW(),
        NOW()
      )
      RETURNING *
    `,
    [
      userId,
      pair,
      side,
      price,
      amount
    ]
  );

  return result.rows[0];
}

/* =========================================================
   ORDER MATCHING
========================================================= */

async function matchOrder({
  tx,
  order,
  baseAsset,
  quoteAsset
}) {
  const oppositeSide =
    order.side === "buy" ? "sell" : "buy";

  const priceCondition =
    order.side === "buy"
      ? "price <= $3::numeric"
      : "price >= $3::numeric";

  const priceOrdering =
    order.side === "buy"
      ? "price ASC"
      : "price DESC";

  const feeRate = validateFeeConfiguration();

  let remaining = String(order.remaining);

  const makers = await tx.query(
    `
      SELECT *
      FROM orders
      WHERE pair = $1
        AND side = $2
        AND ${priceCondition}
        AND remaining > 0
        AND status IN ('open', 'partially_filled')
        AND user_id <> $4
      ORDER BY ${priceOrdering}, created_at ASC, id ASC
      LIMIT 100
      FOR UPDATE SKIP LOCKED
    `,
    [
      order.pair,
      oppositeSide,
      order.price,
      order.user_id
    ]
  );

  const executions = [];

  for (const maker of makers.rows) {
    if (compareDecimal(remaining, "0") <= 0) {
      break;
    }

    const fill =
      compareDecimal(remaining, maker.remaining) <= 0
        ? remaining
        : String(maker.remaining);

    const executionPrice = String(maker.price);

    const buyerOrder =
      order.side === "buy" ? order : maker;

    const sellerOrder =
      order.side === "sell" ? order : maker;

    const buyerId = String(buyerOrder.user_id);
    const sellerId = String(sellerOrder.user_id);

    /*
     * The ledger performs:
     * - locked quote debit from buyer
     * - locked base debit from seller
     * - base credit to buyer
     * - quote credit to seller
     * - optional fee credit
     * - trade record insertion
     *
     * All operations use the same DB transaction.
     */

    const settlement = await ledger.trade({
      buyerId,
      sellerId,
      price: executionPrice,
      amount: fill,
      baseAsset,
      quoteAsset,
      feeRate,
      feeRecipientId:
        compareDecimal(feeRate, "0") > 0
          ? FEE_RECIPIENT_ID
          : undefined,
      pair: order.pair,
      tx
    });

    await releasePriceImprovement({
      tx,
      order: buyerOrder,
      fill,
      executionPrice,
      quoteAsset
    });

    const makerRemaining = subtractDecimal(
      String(maker.remaining),
      fill
    );

    const nextMakerStatus =
      compareDecimal(makerRemaining, "0") === 0
        ? "filled"
        : "partially_filled";

    await tx.query(
      `
        UPDATE orders
        SET
          remaining = $1::numeric,
          status = $2,
          updated_at = NOW()
        WHERE id = $3
      `,
      [
        makerRemaining,
        nextMakerStatus,
        maker.id
      ]
    );

    remaining = subtractDecimal(
      remaining,
      fill
    );

    executions.push({
      trade: settlement.trade,
      pair: order.pair,
      price: executionPrice,
      amount: fill,
      buyerId,
      sellerId
    });
  }

  const nextStatus =
    compareDecimal(remaining, "0") === 0
      ? "filled"
      : compareDecimal(remaining, order.amount) < 0
        ? "partially_filled"
        : "open";

  const updated = await tx.query(
    `
      UPDATE orders
      SET
        remaining = $1::numeric,
        status = $2,
        updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `,
    [
      remaining,
      nextStatus,
      order.id
    ]
  );

  return {
    order: updated.rows[0],
    executions
  };
}

/* =========================================================
   POST-COMMIT EVENTS
========================================================= */

async function publishExecutions(pair, executions) {
  for (const execution of executions) {
    const price = execution.price;
    const amount = execution.amount;

    try {
      await redis.setCache(
        `price:${pair}`,
        price,
        PRICE_CACHE_TTL
      );
    } catch (error) {
      console.error(
        "[Market] Price cache update failed:",
        error.message
      );
    }

    try {
      await candle.updateCandle({
        pair,
        price,
        amount
      });
    } catch (error) {
      console.error(
        "[Market] Candle update failed:",
        error.message
      );
    }

    try {
      await ws.publish(
        `market:${pair}`,
        {
          type: "trade",
          pair,
          price,
          amount,
          tradeId: execution.trade?.id || null,
          timestamp: new Date().toISOString()
        }
      );
    } catch (error) {
      console.error(
        "[Market] WebSocket publish failed:",
        error.message
      );
    }
  }
}

/* =========================================================
   PLACE LIMIT ORDER
========================================================= */

async function placeOrder({
  userId,
  side,
  price,
  amount,
  pair = DEFAULT_PAIR
}) {
  userId = normalizeUserId(userId);
  side = validateSide(side);

  const normalizedPair = normalizePair(pair);

  price = decimal(price, "price");
  amount = decimal(amount, "amount");

  const { baseAsset, quoteAsset } = normalizedPair;

  const result = await db.transaction(async tx => {
    /*
     * Serialize matching for this pair.
     * The lock is transaction-scoped and released automatically.
     */
    await tx.query(
      `
        SELECT pg_advisory_xact_lock(
          hashtext($1)::bigint
        )
      `,
      [normalizedPair.pair]
    );

    await reserveOrderFunds({
      tx,
      userId,
      side,
      price,
      amount,
      quoteAsset,
      baseAsset
    });

    const order = await insertOrder({
      tx,
      userId,
      side,
      price,
      amount,
      pair: normalizedPair.pair
    });

    return matchOrder({
      tx,
      order,
      baseAsset,
      quoteAsset
    });
  });

  await publishExecutions(
    normalizedPair.pair,
    result.executions
  );

  return result.order;
}

/* =========================================================
   MARKET ORDER
========================================================= */

async function marketOrder({
  userId,
  side,
  amount,
  pair = DEFAULT_PAIR
}) {
  const normalizedPair = normalizePair(pair);

  const price = await getPrice(normalizedPair.pair);

  if (!price) {
    throw fail("market_price_unavailable");
  }

  /*
   * This preserves the existing engine contract:
   * a market request is submitted at the current market price.
   *
   * It is not a true market-order implementation with
   * price protection or slippage control.
   */
  return placeOrder({
    userId,
    side,
    price,
    amount,
    pair: normalizedPair.pair
  });
}

/* =========================================================
   ORDERBOOK
========================================================= */

async function orderbook(pair = DEFAULT_PAIR) {
  const normalizedPair = normalizePair(pair).pair;

  const [bids, asks] = await Promise.all([
    db.query(
      `
        SELECT
          price,
          SUM(remaining) AS amount
        FROM orders
        WHERE pair = $1
          AND side = 'buy'
          AND remaining > 0
          AND status IN ('open', 'partially_filled')
        GROUP BY price
        ORDER BY price DESC
        LIMIT 50
      `,
      [normalizedPair]
    ),

    db.query(
      `
        SELECT
          price,
          SUM(remaining) AS amount
        FROM orders
        WHERE pair = $1
          AND side = 'sell'
          AND remaining > 0
          AND status IN ('open', 'partially_filled')
        GROUP BY price
        ORDER BY price ASC
        LIMIT 50
      `,
      [normalizedPair]
    )
  ]);

  return {
    pair: normalizedPair,
    bids: bids.rows,
    asks: asks.rows
  };
}

/* =========================================================
   CANCEL ORDER
========================================================= */

async function cancelOrder({
  userId,
  orderId
}) {
  userId = normalizeUserId(userId);

  if (
    !/^[1-9]\d*$/.test(String(orderId))
  ) {
    throw fail("invalid_order_id");
  }

  return db.transaction(async tx => {
    const result = await tx.query(
      `
        SELECT *
        FROM orders
        WHERE id = $1
          AND user_id = $2
        FOR UPDATE
      `,
      [orderId, userId]
    );

    if (!result.rows.length) {
      throw fail("order_not_found");
    }

    const order = result.rows[0];

    if (
      !ACTIVE_STATUSES.includes(order.status) ||
      compareDecimal(String(order.remaining), "0") <= 0
    ) {
      throw fail("order_not_cancellable");
    }

    const normalizedPair = normalizePair(order.pair);

    const reserveAsset =
      order.side === "buy"
        ? normalizedPair.quoteAsset
        : normalizedPair.baseAsset;

    const releaseAmount =
      order.side === "buy"
        ? multiplyDecimal(
            String(order.remaining),
            String(order.price)
          )
        : String(order.remaining);

    await ledger.unfreeze({
      userId,
      asset: reserveAsset,
      amount: releaseAmount,
      reason: "order_cancelled",
      tx
    });

    const updated = await tx.query(
      `
        UPDATE orders
        SET
          remaining = 0,
          status = 'cancelled',
          updated_at = NOW()
        WHERE id = $1
        RETURNING id, status, remaining
      `,
      [order.id]
    );

    return {
      success: true,
      order: updated.rows[0]
    };
  });
}

/* =========================================================
   USER ORDERS
========================================================= */

async function getUserOrders({
  userId,
  pair,
  status,
  limit = 50,
  offset = 0
}) {
  userId = normalizeUserId(userId);

  const safeLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 50, 1),
    100
  );

  const safeOffset = Math.max(
    Number.parseInt(offset, 10) || 0,
    0
  );

  const conditions = ["user_id = $1"];
  const params = [userId];

  if (pair) {
    conditions.push(`pair = $${params.length + 1}`);
    params.push(normalizePair(pair).pair);
  }

  if (status) {
    const allowedStatuses = [
      "open",
      "partially_filled",
      "filled",
      "cancelled",
      "rejected",
      "expired"
    ];

    if (!allowedStatuses.includes(status)) {
      throw fail("invalid_order_status");
    }

    conditions.push(
      `status = $${params.length + 1}`
    );

    params.push(status);
  }

  params.push(safeLimit);
  params.push(safeOffset);

  const result = await db.query(
    `
      SELECT *
      FROM orders
      WHERE ${conditions.join(" AND ")}
      ORDER BY created_at DESC, id DESC
      LIMIT $${params.length - 1}
      OFFSET $${params.length}
    `,
    params
  );

  return result.rows;
}

/* =========================================================
   MARKET STATS
========================================================= */

async function stats(pair = DEFAULT_PAIR) {
  const normalizedPair = normalizePair(pair).pair;

  const result = await db.query(
    `
      SELECT
        COUNT(*) AS trades,
        COALESCE(SUM(amount), 0) AS volume,
        MAX(price) AS high,
        MIN(price) AS low
      FROM trades
      WHERE pair = $1
        AND created_at >= NOW() - INTERVAL '24 hours'
    `,
    [normalizedPair]
  );

  const currentPrice = await getPrice(normalizedPair);
  const row = result.rows[0];

  return {
    pair: normalizedPair,
    price: currentPrice,
    volume: String(row.volume || "0"),
    high: row.high ? String(row.high) : currentPrice,
    low: row.low ? String(row.low) : currentPrice,
    trades: Number(row.trades || 0)
  };
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  placeOrder,
  marketOrder,
  orderbook,
  cancelOrder,
  getUserOrders,
  getPrice,
  stats
};
