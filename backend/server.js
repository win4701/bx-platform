"use strict";

/**
 * BXS NETWORK - SERVER CORE
 * Express + HTTP + WebSocket + PostgreSQL + Redis
 *
 * Runtime:
 * - Controlled startup
 * - Database readiness
 * - Optional Redis health
 * - Restricted CORS
 * - Secure HTTP defaults
 * - Graceful shutdown
 * - Liveness and readiness probes
 */

// ============================================================
// ENVIRONMENT
// ============================================================

require("dotenv").config();

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

function readPort(value) {
  const port = Number(value || 3000);

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("PORT must be between 1 and 65535");
  }

  return port;
}

const PORT = readPort(process.env.PORT);
const HOST = process.env.HOST || "0.0.0.0";

const SHUTDOWN_TIMEOUT = Number(
  process.env.SHUTDOWN_TIMEOUT || 15000
);

if (
  !Number.isInteger(SHUTDOWN_TIMEOUT) ||
  SHUTDOWN_TIMEOUT < 1000 ||
  SHUTDOWN_TIMEOUT > 120000
) {
  throw new Error("Invalid SHUTDOWN_TIMEOUT");
}

// ============================================================
// REQUIRED ENVIRONMENT
// ============================================================

const REQUIRED_ENV = [
  "DATABASE_URL",
  "JWT_SECRET"
];

for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (
  IS_PRODUCTION &&
  process.env.JWT_SECRET.length < 32
) {
  throw new Error(
    "JWT_SECRET must contain at least 32 characters in production"
  );
}

// ============================================================
// DEPENDENCIES
// ============================================================

const express = require("express");
const http = require("http");

const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");

const routes = require("./routes");
const db = require("./database");
const wsHub = require("./ws/wsHub");

let redis = null;

try {
  redis = require("./core/redis");
} catch (error) {
  console.warn(
    "[Server] Redis module unavailable:",
    error.message
  );
}

// ============================================================
// APPLICATION STATE
// ============================================================

const state = {
  starting: false,
  started: false,
  shuttingDown: false,
  ready: false,
  startedAt: null,
  shutdownPromise: null
};

// ============================================================
// TRUST PROXY
// ============================================================

function parseTrustProxy() {
  const value = process.env.TRUST_PROXY;

  if (value === undefined || value === "") {
    return false;
  }

  if (value === "true") return true;
  if (value === "false") return false;

  if (/^\d+$/.test(value)) {
    return Number(value);
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

// ============================================================
// CORS CONFIGURATION
// ============================================================

const allowedOrigins = new Set(
  String(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

if (IS_PRODUCTION && allowedOrigins.size === 0) {
  throw new Error(
    "CORS_ORIGINS must be configured in production"
  );
}

const corsOptions = {
  credentials: true,

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "X-Request-ID"
  ],

  maxAge: 86400,

  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.has(origin)) {
      return callback(null, true);
    }

    if (
      !IS_PRODUCTION &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ) {
      return callback(null, true);
    }

    return callback(
      Object.assign(
        new Error("Origin not allowed by CORS"),
        { status: 403 }
      )
    );
  }
};

// ============================================================
// EXPRESS APPLICATION
// ============================================================

const app = express();
const server = http.createServer(app);

app.disable("x-powered-by");
app.set("trust proxy", parseTrustProxy());

// ============================================================
// SECURITY MIDDLEWARE
// ============================================================

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);

app.use(cors(corsOptions));

// ============================================================
// PERFORMANCE
// ============================================================

app.use(compression());

// ============================================================
// BODY PARSING
// ============================================================

app.use(
  express.json({
    limit: "1mb",
    strict: true
  })
);

app.use(
  express.urlencoded({
    extended: false,
    limit: "1mb",
    parameterLimit: 100
  })
);

// ============================================================
// REQUEST METADATA
// ============================================================

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

// ============================================================
// HEALTH HELPERS
// ============================================================

async function checkDatabase() {
  try {
    await db.query("SELECT 1");

    return {
      status: "online",
      healthy: true
    };
  } catch (error) {
    return {
      status: "offline",
      healthy: false
    };
  }
}

async function checkRedis() {
  if (!redis || redis.disabled || !redis.client) {
    return {
      status: "disabled",
      healthy: true,
      required: false
    };
  }

  try {
    let healthy = false;

    if (typeof redis.health === "function") {
      const result = await redis.health();
      healthy = result?.connected === true;
    } else if (typeof redis.ping === "function") {
      healthy = await redis.ping();
    }

    return {
      status: healthy ? "online" : "offline",
      healthy,
      required: process.env.REDIS_REQUIRED === "true"
    };
  } catch {
    return {
      status: "offline",
      healthy: false,
      required: process.env.REDIS_REQUIRED === "true"
    };
  }
}

async function collectHealth() {
  const [database, cache] = await Promise.all([
    checkDatabase(),
    checkRedis()
  ]);

  const redisRequired = cache.required === true;

  const ready =
    state.started &&
    !state.shuttingDown &&
    database.healthy &&
    (!redisRequired || cache.healthy);

  return {
    ready,
    database,
    redis: cache,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    timestamp: new Date().toISOString()
  };
}

// ============================================================
// ROOT
// ============================================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    name: "BXS Backend",
    environment: NODE_ENV,
    status: state.shuttingDown
      ? "shutting_down"
      : state.started
        ? "online"
        : "starting",
    timestamp: new Date().toISOString()
  });
});

// ============================================================
// LIVENESS
// ============================================================

app.get("/health/live", (req, res) => {
  if (state.shuttingDown) {
    return res.status(503).json({
      success: false,
      status: "shutting_down"
    });
  }

  return res.status(200).json({
    success: true,
    status: "alive",
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// ============================================================
// READINESS
// ============================================================

app.get("/health/ready", async (req, res) => {
  try {
    const health = await collectHealth();

    return res
      .status(health.ready ? 200 : 503)
      .json({
        success: health.ready,
        status: health.ready ? "ready" : "not_ready",
        database: health.database.status,
        redis: health.redis.status,
        timestamp: health.timestamp
      });
  } catch {
    return res.status(503).json({
      success: false,
      status: "not_ready"
    });
  }
});

// ============================================================
// HEALTH DETAILS
// ============================================================

app.get("/health", async (req, res) => {
  try {
    const health = await collectHealth();

    return res
      .status(health.ready ? 200 : 503)
      .json({
        success: health.ready,
        status: health.ready ? "ok" : "degraded",
        ...health
      });
  } catch {
    return res.status(503).json({
      success: false,
      status: "error"
    });
  }
});

// ============================================================
// API ROUTES
// ============================================================

app.use("/api", (req, res, next) => {
  if (state.shuttingDown) {
    return res.status(503).json({
      success: false,
      error: "server_shutting_down"
    });
  }

  next();
});

app.use("/api", routes);

// ============================================================
// 404 HANDLER
// ============================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "route_not_found"
  });
});

// ============================================================
// ERROR HANDLER
// ============================================================

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status = Number(error.status || error.statusCode);

  const safeStatus =
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
      ? status
      : 500;

  if (safeStatus >= 500) {
    console.error(
      "[API Error]",
      error.message
    );
  }

  let errorCode = "internal_server_error";

  if (safeStatus === 400) {
    errorCode = "invalid_request";
  } else if (safeStatus === 403) {
    errorCode = "forbidden";
  } else if (safeStatus === 404) {
    errorCode = "not_found";
  } else if (safeStatus === 413) {
    errorCode = "payload_too_large";
  } else if (safeStatus === 415) {
    errorCode = "unsupported_media_type";
  } else if (safeStatus === 429) {
    errorCode = "too_many_requests";
  }

  res.status(safeStatus).json({
    success: false,
    error: IS_PRODUCTION
      ? errorCode
      : error.message || errorCode
  });
});

// ============================================================
// SERVER ERROR HANDLER
// ============================================================

server.on("error", (error) => {
  console.error(
    "[HTTP Server]",
    error.message
  );

  if (!state.started) {
    process.exitCode = 1;
  }
});

// ============================================================
// WEBSOCKET LIFECYCLE
// ============================================================

let websocketStarted = false;

async function startWebSocket() {
  if (websocketStarted) {
    return;
  }

  if (
    !wsHub ||
    typeof wsHub.startWS !== "function"
  ) {
    throw new Error("WebSocket hub is not configured correctly");
  }

  await wsHub.startWS(server);

  websocketStarted = true;

  console.log("[WebSocket] Started");
}

async function stopWebSocket() {
  if (!websocketStarted) {
    return;
  }

  if (typeof wsHub.stopWS === "function") {
    await wsHub.stopWS();
  }

  websocketStarted = false;

  console.log("[WebSocket] Stopped");
}

// ============================================================
// HTTP LISTENER
// ============================================================

function listen() {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };

    const onListening = () => {
      server.off("error", onError);
      resolve();
    };

    server.once("error", onError);
    server.once("listening", onListening);

    server.listen(PORT, HOST);
  });
}

// ============================================================
// STARTUP
// ============================================================

async function start() {
  if (state.started) {
    return server;
  }

  if (state.starting) {
    throw new Error("Server startup is already in progress");
  }

  if (state.shuttingDown) {
    throw new Error("Cannot start server during shutdown");
  }

  state.starting = true;

  try {
    console.log("[Server] Starting...");
    console.log(`[Server] Environment: ${NODE_ENV}`);

    // Database must be ready before accepting traffic.
    console.log("[Database] Checking connection...");

    await db.query("SELECT 1");

    console.log("[Database] Connected");

    // Redis is optional unless explicitly required.
    if (redis && !redis.disabled && redis.client) {
      const cache = await checkRedis();

      if (
        !cache.healthy &&
        process.env.REDIS_REQUIRED === "true"
      ) {
        throw new Error(
          "Redis is required but unavailable"
        );
      }

      console.log(`[Redis] ${cache.status}`);
    } else if (process.env.REDIS_REQUIRED === "true") {
      throw new Error(
        "Redis is required but not configured"
      );
    } else {
      console.warn("[Redis] Disabled");
    }

    // Bind HTTP listener.
    await listen();

    // Start WebSocket only after HTTP is listening.
    await startWebSocket();

    state.started = true;
    state.ready = true;
    state.startedAt = Date.now();

    console.log(
      `[Server] Listening on ${HOST}:${PORT}`
    );

    return server;

  } catch (error) {
    console.error(
      "[Server Startup]",
      error.message
    );

    await stopWebSocket().catch(() => {});

    if (server.listening) {
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    }

    state.started = false;
    state.ready = false;

    throw error;

  } finally {
    state.starting = false;
  }
}

// ============================================================
// GRACEFUL HTTP CLOSE
// ============================================================

function closeHttpServer() {
  if (!server.listening) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        return reject(error);
      }

      resolve();
    });

    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }
  });
}

// ============================================================
// RESOURCE SHUTDOWN
// ============================================================

async function shutdownResources() {
  const errors = [];

  async function runCleanup(name, operation) {
    if (typeof operation !== "function") {
      return;
    }

    try {
      await operation();
    } catch (error) {
      errors.push({
        resource: name,
        message: error.message
      });

      console.error(
        `[Shutdown:${name}]`,
        error.message
      );
    }
  }

  // Stop accepting new HTTP work without waiting yet.
  const httpClose = closeHttpServer();

  // Stop WebSocket connections before awaiting HTTP closure.
  await runCleanup("WebSocket", stopWebSocket);

  // Finish HTTP shutdown after WebSocket sockets are released.
  await runCleanup("HTTP", () => httpClose);

  // Close database pool.
  if (db.pool && typeof db.pool.end === "function") {
    await runCleanup("Database", () => db.pool.end());
  }

  // Redis must close after services using its connections.
  if (
    redis &&
    typeof redis.shutdown === "function"
  ) {
    await runCleanup("Redis", () => redis.shutdown());
  }

  return errors;
}

// ============================================================
// SHUTDOWN WITH TIMEOUT
// ============================================================

async function shutdown(signal = "MANUAL") {
  if (state.shutdownPromise) {
    return state.shutdownPromise;
  }

  state.shuttingDown = true;
  state.ready = false;

  console.log(`[Server] Shutdown requested: ${signal}`);

  state.shutdownPromise = (async () => {
    let timeout;

    try {
      const cleanup = shutdownResources();

      const timeoutPromise = new Promise((_, reject) => {
        timeout = setTimeout(() => {
          // Force-close remaining HTTP connections at the deadline.
          if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
          }

          reject(
            new Error("Graceful shutdown timeout")
          );
        }, SHUTDOWN_TIMEOUT);

        timeout.unref?.();
      });

      const errors = await Promise.race([
        cleanup,
        timeoutPromise
      ]);

      if (errors.length) {
        process.exitCode = 1;
      }

      state.started = false;

      console.log("[Server] Shutdown completed");

    } catch (error) {
      console.error(
        "[Server] Shutdown failed:",
        error.message
      );

      process.exitCode = 1;

    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
    }
  })();

  return state.shutdownPromise;
}

// ============================================================
// PROCESS SIGNALS
// ============================================================

process.once("SIGINT", () => {
  shutdown("SIGINT");
});

process.once("SIGTERM", () => {
  shutdown("SIGTERM");
});

// ============================================================
// FATAL ERROR HANDLING
// ============================================================

process.on("unhandledRejection", (reason) => {
  console.error(
    "[Fatal] Unhandled rejection:",
    reason
  );

  shutdown("UNHANDLED_REJECTION");
});

process.on("uncaughtException", (error) => {
  console.error(
    "[Fatal] Uncaught exception:",
    error
  );

  // Continuing after an uncaught exception is unsafe.
  shutdown("UNCAUGHT_EXCEPTION");
});

// ============================================================
// BOOT
// ============================================================

if (require.main === module) {
  start().catch(async (error) => {
    console.error(
      "[Server] Boot failed:",
      error.message
    );

    process.exitCode = 1;

    await shutdown("BOOT_FAILURE");
  });
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  app,
  server,

  start,
  shutdown,

  health: collectHealth,

  get state() {
    return { ...state };
  }
};
