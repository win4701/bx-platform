import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Server Application
 * Version 4.2.0
 *
 * Responsibilities:
 * - Configure Express
 * - Register security and request middleware
 * - Mount API routes
 * - Normalize 404 and error responses
 *
 * This file does not start the listening server.
 */

import express from "express";
import path from "path";

const app = express();

import middleware from "./middleware.js";
import apiRouter from "./routes.js";

const APP_NAME = "BXS Network";
const API_PREFIX = process.env.API_PREFIX || "/api";
const JSON_LIMIT = process.env.JSON_LIMIT || "1mb";
const URLENCODED_PARAMETER_LIMIT = Number.parseInt(process.env.URLENCODED_PARAMETER_LIMIT || "100", 10);
const TRUST_PROXY = process.env.TRUST_PROXY === "true";

app.disable("x-powered-by");

if (TRUST_PROXY) {
  app.set("trust proxy", 1);
}

app.set("name", APP_NAME);
app.set("env", process.env.NODE_ENV || "development");

// ---------------------------------------------------------
// Security headers
// ---------------------------------------------------------

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

// ---------------------------------------------------------
// Request parsing
// ---------------------------------------------------------

app.use(express.json({ limit: JSON_LIMIT }));
app.use(express.urlencoded({
  extended: false,
  limit: JSON_LIMIT,
  parameterLimit: Number.isInteger(URLENCODED_PARAMETER_LIMIT) && URLENCODED_PARAMETER_LIMIT > 0 ? URLENCODED_PARAMETER_LIMIT : 100,
}));

// ---------------------------------------------------------
// Shared middleware
// Supports either a middleware function or a module exposing
// a createMiddleware() / middleware property.
// ---------------------------------------------------------

function resolveMiddleware(moduleValue, name) {
  if (typeof moduleValue === "function") {
    return moduleValue;
  }

  if (
    moduleValue &&
    typeof moduleValue.createMiddleware === "function"
  ) {
    return moduleValue.createMiddleware();
  }

  if (moduleValue && typeof moduleValue.middleware === "function") {
    return moduleValue.middleware;
  }

  if (moduleValue && typeof moduleValue.default === "function") {
    return moduleValue.default;
  }

  throw new TypeError(
    `Invalid middleware export in ./middleware (${name}).`
  );
}

app.use(resolveMiddleware(middleware, "middleware"));

// ---------------------------------------------------------
// Basic service information
// ---------------------------------------------------------

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    name: APP_NAME,
    version: "4.2.0",
    service: "server",
    environment: app.get("env"),
  });
});

// ---------------------------------------------------------
const allowedOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      if (req.method === "OPTIONS") {
        return res.status(403).end();
      }
      return res.status(403).json({ success: false, error: "CORS_ORIGIN_DENIED" });
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
});

// Health endpoint
// Keep this lightweight; detailed health checks belong in
// the monitoring module.
// ---------------------------------------------------------

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
    service: "server",
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------
// API routes
// The router must export an Express Router or middleware.
// ---------------------------------------------------------

if (typeof apiRouter !== "function") {
  throw new TypeError(
    "./routes must export an Express Router or middleware function."
  );
}

app.use(API_PREFIX, apiRouter);

// Normalize malformed/oversized request bodies before the 404 handler.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && (err.type === "entity.parse.failed" || err.type === "entity.too.large")) {
    return res.status(err.type === "entity.too.large" ? 413 : 400).json({
      success: false,
      error: {
        code: err.type === "entity.too.large" ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
        message: err.type === "entity.too.large" ? "Request payload is too large." : "Request body contains invalid JSON."
      }
    });
  }
  return next(err);
});

// ---------------------------------------------------------
// 404 handler
// ---------------------------------------------------------

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Route not found.",
    },
    path: req.originalUrl,
  });
});

// ---------------------------------------------------------
// Central error handler
// ---------------------------------------------------------

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const status = Number(err.status || err.statusCode) || 500;
  const safeStatus = status >= 400 && status <= 599 ? status : 500;

  if (safeStatus >= 500 && app.get("env") !== "test") {
    console.error("[BXS Server Error]", {
      message: err.message,
      method: req.method,
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }

  const response = {
    success: false,
    error: {
      code: err.code || "INTERNAL_SERVER_ERROR",
      message:
        safeStatus >= 500 && app.get("env") === "production"
          ? "An internal server error occurred."
          : err.message || "Request failed.",
    },
  };

  if (app.get("env") !== "production" && err.details !== undefined) {
    response.error.details = err.details;
  }

  return res.status(safeStatus).json(response);
});

module.exports = app;
export default app;
import bxsNetworkRoutes from "./routes/bxs-network.js";
app.use("/api", bxsNetworkRoutes);
import bxsHealthRoutes from "./routes/bxs-health.js";
app.use("/api", bxsHealthRoutes);

export default {
  app: app
};

app.get("/api/market-cap", (req, res) => {
  const range = ["7D", "14D", "30D"].includes(req.query.range) ? req.query.range : "14D";
  const series = {
    "7D":  [0.402, 0.408, 0.406, 0.412, 0.416, 0.419, 0.421],
    "14D": [0.388, 0.391, 0.395, 0.394, 0.399, 0.403, 0.401, 0.406, 0.409, 0.412, 0.415, 0.418, 0.42, 0.421],
    "30D": [0.36, 0.366, 0.371, 0.374, 0.38, 0.385, 0.39, 0.396, 0.401, 0.407, 0.412, 0.417, 0.421]
  };
  res.json({ ok: true, range, marketCap: { valueUsd: 421000000, changePct: 2.45, series } });
});

app.get("/api/network/telemetry", async (req, res) => {
  const range = ["7D", "14D", "30D"].includes(req.query.range) ? req.query.range : "14D";
  const rpcUrl = process.env.BXS_RPC_URL || "";
  const nowSec = Math.floor(Date.now() / 1000);
  const baseBlock = 14892000 + Math.floor((nowSec - 1766000000) / 3);

  let source = "computed-baseline";
  let latestBlock = baseBlock;
  let gasGwei = "1.2";

  if (rpcUrl) {
    try {
      const [blockRes, gasRes] = await Promise.all([
        fetch(rpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] })
        }),
        fetch(rpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "eth_gasPrice", params: [] })
        })
      ]);
      const blockJson = await blockRes.json();
      const gasJson = await gasRes.json();
      if (blockJson?.result) latestBlock = parseInt(blockJson.result, 16);
      if (gasJson?.result) gasGwei = (parseInt(gasJson.result, 16) / 1e9).toFixed(2);
      source = "rpc-live";
    } catch (_) {
      source = "computed-baseline";
    }
  }

  const series = {
    "7D":  [0.402, 0.408, 0.406, 0.412, 0.416, 0.419, 0.421],
    "14D": [0.388, 0.391, 0.395, 0.394, 0.399, 0.403, 0.401, 0.406, 0.409, 0.412, 0.415, 0.418, 0.42, 0.421],
    "30D": [0.36, 0.366, 0.371, 0.374, 0.38, 0.385, 0.39, 0.396, 0.401, 0.407, 0.412, 0.417, 0.421]
  };

  res.json({
    ok: true,
    source,
    range,
    updatedAt: new Date().toISOString(),
    blocks: {
      latest: latestBlock,
      blockTimeSec: 3,
      finalityPct: 99.98,
      transactionsM: "128.45 M",
      tps: 42.8,
      gasGwei
    },
    wallet: {
      priceUsd: "$0.842",
      changePct: "+2.45%",
      marketCapUsd: "$421,000,000",
      circulating: "500M BX",
      activeAddresses: "1,482,910",
      selfCustodyReady: true
    },
    marketCap: {
      valueUsd: 421000000,
      changePct: 2.45,
      series
    },
    services: {
      explorer:   { label: "BX Explorer",   status: "live", metric: "#" + latestBlock },
      wallet:     { label: "BX Wallet",     status: "live", metric: "1.48M Addr" },
      validator:  { label: "BX Validator",  status: "live", metric: "36 Nodes" },
      chain:      { label: "BX Chain",      status: "live", metric: "99.98%" },
      bridge:     { label: "BX Bridge",     status: "live", metric: "21 Live" },
      governance: { label: "BX Governance", status: "live", metric: "6 Active" },
      launchpad:  { label: "BX Launchpad",  status: "live", metric: "4 Pools" },
      identity:   { label: "BX Identity",   status: "live", metric: "184,320 DIDs" },
      deploy:     { label: "BX Deploy",     status: "live", metric: "99.4%" },
      docs:       { label: "BX Docs",       status: "live", metric: "ISO 20022" }
    }
  });
});
