"use strict";

/* =========================================================
   BLOXIO CORS CONFIG
========================================================= */

const config = require("./index");

function parseAllowedOrigins() {
  const raw = String(config.app.corsOrigins || "").trim();
  if (raw) {
    return raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (config.app.env !== "production") {
    return ["http://localhost:3000", "http://127.0.0.1:3000", config.app.url].filter(Boolean);
  }

  return [config.app.url].filter(Boolean);
}

const allowedOrigins = parseAllowedOrigins();

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (allowedOrigins.includes("*")) {
    return config.app.env !== "production";
  }
  return allowedOrigins.includes(origin);
}

const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    const err = new Error("Not allowed by CORS");
    err.statusCode = 403;
    return callback(err);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-API-Key",
    "X-Idempotency-Key",
    "X-Request-Id"
  ],
  exposedHeaders: ["X-Request-Id", "X-RateLimit-Remaining"],
  maxAge: 86400
};

module.exports = {
  allowedOrigins,
  isOriginAllowed,
  corsOptions
};
