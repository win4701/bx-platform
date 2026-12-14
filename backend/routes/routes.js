
"use strict";

/* =========================================================
   BLOXIO LEGACY ROUTER — COMPATIBILITY V2
   Path: backend/routes/routes.js

   Uses canonical project modules:
   - middleware/auth.js
   - modules/wallet.js
   - modules/airdrop.js
   - routes/admin.js

   Financial operations are delegated to the
   canonical Wallet / Ledger modules.
========================================================= */

const express = require("express");

const auth = require("../middleware/auth");

const walletRoutes = require("../modules/wallet");
const airdropRoutes = require("../modules/airdrop");

const routerFactory = (db) => {
  if (!db || typeof db.query !== "function") {
    throw new TypeError(
      "BLOXIO ROUTER: A valid database instance is required"
    );
  }

  // Create a fresh router for each initialization.
  const router = express.Router();

  /* =======================================================
     REQUEST CONTEXT
  ======================================================= */

  router.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  /* =======================================================
     PUBLIC ROOT
  ======================================================= */

  router.get("/", (req, res) => {
    return res.status(200).json({
      success: true,
      name: "BLOXIO API",
      status: "online",
      version: "2.0.0"
    });
  });

  /* =======================================================
     HEALTH CHECK
  ======================================================= */

  router.get("/health", async (req, res) => {
    try {
      if (typeof db.health === "function") {
        const healthy = await db.health();

        const ok =
          healthy === true ||
          healthy?.status === "ok" ||
          healthy?.healthy === true;

        return res.status(ok ? 200 : 503).json({
          success: ok,
          status: ok ? "ok" : "degraded",
          services: {
            database: healthy
          }
        });
      }

      await db.query("SELECT 1");

      return res.status(200).json({
        success: true,
        status: "ok"
      });

    } catch (error) {
      console.error("[BLOXIO ROUTER HEALTH]", {
        message: error.message
      });

      return res.status(503).json({
        success: false,
        status: "unhealthy",
        error: "database_unavailable"
      });
    }
  });

  /* =======================================================
     AUTHENTICATED ROUTES
  ======================================================= */

  function requireAuthenticatedUser(req, res, next) {
    if (
      !req.user ||
      req.user.id === undefined ||
      req.user.id === null
    ) {
      return res.status(401).json({
        success: false,
        error: "authentication_required"
      });
    }

    return next();
  }

  /* =======================================================
     WALLET
     Canonical module:
     backend/modules/wallet.js

     Includes:
     - Balance
     - Transfer
     - Deposit / Withdraw routes
     - Ledger integration
  ======================================================= */

  router.use(
    "/wallet",
    auth,
    requireAuthenticatedUser,
    walletRoutes
  );

  /* =======================================================
     AIRDROP
     Canonical module:
     backend/modules/airdrop.js

     Includes:
     - Referral
     - Status
     - Tasks
     - Claim

     This router expects req.user, so authentication
     is enforced here.
  ======================================================= */

  router.use(
    "/airdrop",
    auth,
    requireAuthenticatedUser,
    airdropRoutes
  );

  /* =======================================================
     ADMIN
     Canonical module:
     backend/routes/admin.js

     Its internal requireAdmin guard checks superadmin.
  ======================================================= */

  const adminRoutes = require("./admin")(db);

  if (
    typeof adminRoutes !== "function" ||
    typeof adminRoutes.use !== "function"
  ) {
    throw new TypeError(
      "BLOXIO ROUTER: Invalid admin Express router"
    );
  }

  router.use(
    "/admin",
    auth,
    requireAuthenticatedUser,
    adminRoutes
  );

  /* =======================================================
     NOT FOUND
  ======================================================= */

  router.use((req, res) => {
    return res.status(404).json({
      success: false,
      error: "endpoint_not_found",
      path: req.originalUrl,
      method: req.method
    });
  });

  /* =======================================================
     ERROR HANDLER
  ======================================================= */

  router.use((err, req, res, next) => {
    console.error("[BLOXIO LEGACY ROUTER ERROR]", {
      method: req.method,
      path: req.originalUrl,
      message: err?.message || "unknown_error"
    });

    if (res.headersSent) {
      return next(err);
    }

    const candidate = Number(
      err?.status || err?.statusCode
    );

    const status =
      Number.isInteger(candidate) &&
      candidate >= 400 &&
      candidate < 600
        ? candidate
        : 500;

    return res.status(status).json({
      success: false,
      error:
        status >= 500
          ? "internal_server_error"
          : (err.message || "request_failed")
    });
  });

  return router;
};

module.exports = routerFactory;
