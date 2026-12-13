
"use strict";

/* =========================================================
   BLOXIO API GATEWAY — ROUTES V9
   Main API Router
   Mount: app.use("/api", require("./routes"));
========================================================= */

const express = require("express");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");

const db = require("./database");
const router = express.Router();

/* =========================================================
   LOAD MODULE ROUTERS
========================================================= */

const authRoutes = require("./modules/auth");
const walletRoutes = require("./modules/wallet");
const casinoRoutes = require("./modules/casino");
const marketRoutes = require("./modules/market");
const miningRoutes = require("./modules/mining");
const airdropRoutes = require("./modules/airdrop");
const paymentsRoutes = require("./modules/payments");

const authMiddleware = authRoutes && authRoutes.authMiddleware;

/* =========================================================
   MODULE VALIDATION
========================================================= */

function assertRouter(name, candidate) {
  if (
    typeof candidate !== "function" ||
    typeof candidate.use !== "function"
  ) {
    throw new TypeError(
      `BLOXIO ROUTES: Invalid Express router: ${name}`
    );
  }
}

const modules = {
  auth: authRoutes,
  wallet: walletRoutes,
  casino: casinoRoutes,
  market: marketRoutes,
  mining: miningRoutes,
  airdrop: airdropRoutes,
  payments: paymentsRoutes
};

for (const [name, candidate] of Object.entries(modules)) {
  assertRouter(name, candidate);
}

if (typeof authMiddleware !== "function") {
  throw new TypeError(
    "BLOXIO ROUTES: authMiddleware is missing from modules/auth"
  );
}

/* =========================================================
   REQUEST CONTEXT
========================================================= */

router.use((req, res, next) => {
  req.requestId = crypto.randomUUID();

  res.setHeader(
    "X-Request-ID",
    req.requestId
  );

  next();
});

/* =========================================================
   RATE LIMITING
========================================================= */

const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    error: "too_many_requests"
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    error: "auth_rate_limit"
  }
});

router.use(globalLimiter);

/* =========================================================
   ROOT HANDLER
========================================================= */

function sendApiRoot(req, res) {
  return res.json({
    success: true,
    name: "BLOXIO API",
    status: "online",
    version: "9.0.0",
    requestId: req.requestId,
    timestamp: Date.now()
  });
}

/* =========================================================
   DATABASE HEALTH
========================================================= */

async function sendHealth(req, res) {
  try {
    if (!db || typeof db.health !== "function") {
      throw new Error(
        "Database health function is unavailable"
      );
    }

    const database = await db.health();

    const healthy =
      database === true ||
      database?.status === "ok" ||
      database?.healthy === true;

    return res.status(
      healthy ? 200 : 503
    ).json({
      success: healthy,
      status: healthy ? "ok" : "degraded",

      services: {
        database
      },

      uptime: process.uptime(),
      requestId: req.requestId,
      timestamp: Date.now()
    });

  } catch (error) {
    console.error("[BLOXIO HEALTH]", {
      requestId: req.requestId,
      message: error.message
    });

    return res.status(503).json({
      success: false,
      status: "unhealthy",
      error: "database_unavailable",
      requestId: req.requestId,
      timestamp: Date.now()
    });
  }
}

/* =========================================================
   AUTHENTICATED USER VALIDATION
========================================================= */

function requireAuthenticatedUser(req, res, next) {
  if (
    !req.user ||
    req.user.id === undefined ||
    req.user.id === null
  ) {
    return res.status(401).json({
      success: false,
      error: "authentication_required",
      requestId: req.requestId
    });
  }

  return next();
}

/* =========================================================
   WALLET BALANCES
   Canonical table: wallet_balances
========================================================= */

async function sendWalletBalances(req, res) {
  try {
    const userId = req.user.id;

    const result = await db.query(
      `
        SELECT
          asset,
          balance,
          locked
        FROM wallet_balances
        WHERE user_id = $1
        ORDER BY asset ASC
      `,
      [userId]
    );

    const balances = {};
    const locked = {};

    for (const row of result.rows) {
      /*
       * PostgreSQL NUMERIC stays string.
       * Do not convert financial values to JS Number.
       */

      balances[row.asset] = String(
        row.balance ?? "0"
      );

      locked[row.asset] = String(
        row.locked ?? "0"
      );
    }

    return res.json({
      success: true,
      balances,
      locked,
      requestId: req.requestId
    });

  } catch (error) {
    console.error("[BLOXIO WALLET READ]", {
      requestId: req.requestId,
      userId: req.user?.id,
      message: error.message
    });

    return res.status(500).json({
      success: false,
      error: "wallet_load_failed",
      requestId: req.requestId
    });
  }
}

/* =========================================================
   MARKET SNAPSHOT REDIRECT
========================================================= */

function buildMarketSnapshotRedirect(req, res) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(req.query || {})) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (
          typeof item === "string" ||
          typeof item === "number" ||
          typeof item === "boolean"
        ) {
          params.append(key, String(item));
        }
      }
    } else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      params.append(key, String(value));
    }
  }

  const query = params.toString();

  const base =
    `${req.baseUrl || ""}/market/snapshot`;

  return res.redirect(
    307,
    query ? `${base}?${query}` : base
  );
}

/* =========================================================
   SHARED API ROUTE SURFACE
   Used by /api and /api/v1
========================================================= */

function mountApiSurface(
  target,
  { includeAdmin = false } = {}
) {

  /* ROOT */

  target.get(
    "/",
    sendApiRoot
  );

  /* HEALTH */

  target.get(
    "/health",
    sendHealth
  );

  /* AUTH */

  target.use(
    "/auth",
    authLimiter,
    authRoutes
  );

  /* WALLET */

  target.get(
    "/wallet",
    authMiddleware,
    requireAuthenticatedUser,
    sendWalletBalances
  );

  /*
   * walletRoutes implements its own authentication
   * on financial operations.
   */

  target.use(
    "/finance",
    walletRoutes
  );

  target.use(
    "/wallet",
    walletRoutes
  );

  /* CASINO */

  target.get("/casino", (req, res) => {
    return res.json({
      success: true,

      games: [
        "dice",
        "coinflip",
        "limbo",
        "crash",
        "roulette",
        "blackjack",
        "mines",
        "plinko",
        "slots",
        "hi-lo",
        "wheel",
        "keno"
      ],

      requestId: req.requestId
    });
  });

  target.use(
    "/casino",
    casinoRoutes
  );

  /* MARKET */

  target.get(
    "/market",
    buildMarketSnapshotRedirect
  );

  target.use(
    "/market",
    marketRoutes
  );

  /* MINING */

  target.use(
    "/mining",
    authMiddleware,
    requireAuthenticatedUser,
    miningRoutes
  );

  /* AIRDROP */

  target.use(
    "/airdrop",
    authMiddleware,
    requireAuthenticatedUser,
    airdropRoutes
  );

  /* PAYMENTS */

  /*
   * Payment module controls authentication
   * individually. Public provider webhooks remain accessible.
   */

  target.use(
    "/payments",
    paymentsRoutes
  );

  /* =====================================================
     ADMIN
  ===================================================== */

  if (includeAdmin) {

    const adminRoutes =
      require("./routes/admin")(db);

    assertRouter(
      "admin",
      adminRoutes
    );

    function requireSuperAdmin(req, res, next) {
      if (
        String(req.user?.role || "").toLowerCase()
        !== "superadmin"
      ) {
        return res.status(403).json({
          success: false,
          error: "forbidden",
          requestId: req.requestId
        });
      }

      return next();
    }

    /*
     * Legacy financial admin endpoints are disabled.
     * They write to users.bx_balance, which is not
     * part of the canonical wallet schema.
     */

    for (const action of ["add", "remove"]) {

      target.post(
        `/admin/wallet/${action}`,

        authMiddleware,
        requireAuthenticatedUser,
        requireSuperAdmin,

        (req, res) => {
          return res.status(410).json({
            success: false,
            error: "legacy_wallet_admin_endpoint_disabled",
            requestId: req.requestId
          });
        }
      );
    }

    target.use(
      "/admin",

      authMiddleware,
      requireAuthenticatedUser,
      requireSuperAdmin,

      adminRoutes
    );
  }
}

/* =========================================================
   MAIN API
   /api/...
========================================================= */

mountApiSurface(router);

/* =========================================================
   VERSIONED API
   /api/v1/...
========================================================= */

const v1Router = express.Router();

mountApiSurface(
  v1Router,
  { includeAdmin: true }
);

router.use(
  "/v1",
  v1Router
);

/* =========================================================
   NOT FOUND
========================================================= */

router.use((req, res) => {
  return res.status(404).json({
    success: false,
    error: "endpoint_not_found",
    path: req.originalUrl,
    method: req.method,
    requestId: req.requestId
  });
});

/* =========================================================
   GLOBAL ERROR HANDLER
========================================================= */

router.use((err, req, res, next) => {

  console.error("[BLOXIO API ERROR]", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    message: err?.message || "unknown_error"
  });

  if (res.headersSent) {
    return next(err);
  }

  const candidateStatus = Number(
    err?.status || err?.statusCode
  );

  const status =
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus < 600
      ? candidateStatus
      : 500;

  const safeClientMessage =
    status < 500 &&
    typeof err?.message === "string"
      ? err.message
      : "internal_server_error";

  return res.status(status).json({
    success: false,

    error:
      status === 500
        ? "internal_server_error"
        : safeClientMessage,

    requestId: req.requestId
  });
});

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;
