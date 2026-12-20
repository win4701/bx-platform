import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

/**
 * BXS Network — Server Entry Point
 * Version 4.2.0
 *
 * Responsibilities:
 * - Start the HTTP server
 * - Handle process signals
 * - Perform graceful shutdown
 * - Prevent duplicate shutdown attempts
 *
 * app.js configures Express; index.js starts listening.
 */

const http = require("http");
const app = require("./app");

const APP_NAME = "BXS Network";
const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const parsedShutdownTimeout = Number.parseInt(process.env.SHUTDOWN_TIMEOUT || "10000", 10);
const SHUTDOWN_TIMEOUT = Number.isSafeInteger(parsedShutdownTimeout)
  ? Math.min(120000, Math.max(1000, parsedShutdownTimeout))
  : 10000;

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error(`Invalid PORT configuration: ${process.env.PORT}`);
}

const server = http.createServer(app);

let shuttingDown = false;
let shutdownTimer = null;
let shutdownPromise = null;

// ---------------------------------------------------------
// Server lifecycle
// ---------------------------------------------------------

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

async function start() {
  try {
    await listen();

    const address = server.address();
    const actualPort =
      address && typeof address === "object"
        ? address.port
        : PORT;

    console.info(`[${APP_NAME}] Server started`, {
      host: HOST,
      port: actualPort,
      environment: process.env.NODE_ENV || "development",
      timestamp: new Date().toISOString(),
    });

    return server;
  } catch (error) {
    console.error(`[${APP_NAME}] Failed to start server`, {
      message: error.message,
      code: error.code || "STARTUP_ERROR",
    });

    throw error;
  }
}

// ---------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------

function shutdown(signal = "SHUTDOWN") {
  if (shutdownPromise) return shutdownPromise;
  shuttingDown = true;
  shutdownPromise = new Promise((resolve) => {

  console.info(`[${APP_NAME}] Shutdown requested`, {
    signal,
    timestamp: new Date().toISOString(),
  });

  // Force termination if open connections prevent shutdown.
  shutdownTimer = setTimeout(() => {
    console.error(`[${APP_NAME}] Shutdown timed out.`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT);

  shutdownTimer.unref();

  server.close((error) => {
    if (shutdownTimer) {
      clearTimeout(shutdownTimer);
      shutdownTimer = null;
    }

    if (error) {
      console.error(`[${APP_NAME}] Server close failed`, {
        message: error.message,
      });

      process.exitCode = 1;
      resolve();
      return;
    }

    console.info(`[${APP_NAME}] Server stopped.`);
    process.exitCode = 0;
    resolve();
  });

  // Available in supported Node.js versions; helps close idle
  // keep-alive connections while active requests finish.
  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
  });
  return shutdownPromise;
}

// ---------------------------------------------------------
// Process-level errors
// ---------------------------------------------------------

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error(`[${APP_NAME}] Unhandled promise rejection`, {
    message: reason instanceof Error
      ? reason.message
      : String(reason),
  });

  shutdown("UNHANDLED_REJECTION");
});

process.on("uncaughtException", (error) => {
  console.error(`[${APP_NAME}] Uncaught exception`, {
    message: error.message,
    stack:
      process.env.NODE_ENV === "production"
        ? undefined
        : error.stack,
  });

  // An uncaught exception can leave the process in an unsafe
  // state, so shut down instead of continuing to serve traffic.
  shutdown("UNCAUGHT_EXCEPTION");
});

// ---------------------------------------------------------
// Start only when executed directly.
// Requiring this file from tests or another module won't bind
// a network port.
// ---------------------------------------------------------

if (require.main === module) {
  start().catch(() => {
    process.exitCode = 1;
  });
}

module.exports = {
  app,
  server,
  start,
  shutdown,
};
