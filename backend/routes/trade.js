
"use strict";

/* =========================================================
   BLOXIO TRADE ROUTER
   POST /order
   Body: { pair, side, price, amount }

   Financial values must be decimal strings.
========================================================= */

const express = require("express");
const auth = require("../middleware/auth");

const DECIMAL_RE = /^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/;
const PAIR_RE = /^[A-Z0-9]{2,20}_[A-Z0-9]{2,20}$/;

function sendError(res, status, code) {
  return res.status(status).json({
    success: false,
    error: code
  });
}

/* =========================================================
   INPUT VALIDATION
========================================================= */

function validateOrderBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "invalid_request_body" };
  }

  const pair =
    typeof body.pair === "string"
      ? body.pair.trim().toUpperCase()
      : "";

  const side =
    typeof body.side === "string"
      ? body.side.trim().toLowerCase()
      : "";

  const price =
    typeof body.price === "string"
      ? body.price.trim()
      : "";

  const amount =
    typeof body.amount === "string"
      ? body.amount.trim()
      : "";

  if (!PAIR_RE.test(pair)) {
    return { error: "invalid_trading_pair" };
  }

  if (side !== "buy" && side !== "sell") {
    return { error: "invalid_order_side" };
  }

  if (
    !DECIMAL_RE.test(price) ||
    /^0(?:\.0+)?$/.test(price)
  ) {
    return { error: "invalid_price" };
  }

  if (
    !DECIMAL_RE.test(amount) ||
    /^0(?:\.0+)?$/.test(amount)
  ) {
    return { error: "invalid_amount" };
  }

  return {
    value: {
      pair,
      side,
      price,
      amount
    }
  };
}

/* =========================================================
   ENGINE ERROR MAPPING
========================================================= */

function mapEngineError(error) {
  const code = String(
    error?.code || error?.message || ""
  );

  const clientErrors = new Set([
    "invalid_userId",
    "invalid_trading_pair",
    "unsupported_trading_pair",
    "invalid_order_side",
    "invalid_price",
    "invalid_amount",
    "insufficient_available_balance",
    "fee_wallet_cannot_trade"
  ]);

  if (clientErrors.has(code)) {
    if (code === "insufficient_available_balance") {
      return { status: 409, error: code };
    }

    if (code === "fee_wallet_cannot_trade") {
      return { status: 403, error: code };
    }

    return { status: 400, error: code };
  }

  return {
    status: 500,
    error: "order_creation_failed"
  };
}

/* =========================================================
   ROUTER FACTORY
========================================================= */

module.exports = (engine) => {
  if (!engine || typeof engine.create !== "function") {
    throw new TypeError(
      "BLOXIO TRADE ROUTER: engine.create must be a function"
    );
  }

  const router = express.Router();

  /* =======================================================
     CREATE LIMIT ORDER
  ======================================================= */

  router.post("/order", auth, async (req, res) => {
    if (
      !req.user ||
      req.user.id === undefined ||
      req.user.id === null
    ) {
      return sendError(
        res,
        401,
        "authentication_required"
      );
    }

    const validation = validateOrderBody(req.body);

    if (validation.error) {
      return sendError(
        res,
        400,
        validation.error
      );
    }

    try {
      const order = await engine.create({
        userId: String(req.user.id),
        ...validation.value
      });

      return res.status(201).json({
        success: true,
        order
      });

    } catch (error) {
      const mapped = mapEngineError(error);

      if (mapped.status >= 500) {
        console.error("[BLOXIO TRADE ORDER]", {
          userId: req.user.id,
          pair: validation.value.pair,
          message: error?.message || "unknown_error"
        });
      }

      return sendError(
        res,
        mapped.status,
        mapped.error
      );
    }
  });

  return router;
};

/* =========================================================
   TEST HELPERS
========================================================= */

module.exports._test = {
  validateOrderBody,
  mapEngineError
};
