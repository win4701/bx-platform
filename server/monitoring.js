import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

import os from "os";
import process from "process";
import express from "express";
import { performance } from "perf_hooks";

const router = express.Router();

const DEFAULT_HISTORY_LIMIT = 100;
const DEFAULT_SAMPLE_INTERVAL_MS = 15000;

let databaseHealthCheck = null;
let logger = console;
let authorizationMiddleware = null;
let sampleTimer = null;
let startedAt = Date.now();

const metricsHistory = [];
let previousCpuSnapshot = null;

function initialize(options = {}) {
  databaseHealthCheck =
    options.databaseHealthCheck ||
    options.checkDatabaseHealth ||
    null;

  logger = options.logger || console;
  authorizationMiddleware = options.authorizationMiddleware || null;

  if (options.historyLimit !== undefined) {
    if (
      !Number.isInteger(options.historyLimit) ||
      options.historyLimit < 1 || options.historyLimit > 10000
    ) {
      throw new TypeError("historyLimit must be a positive integer");
    }

    export const historyLimit = options.historyLimit;
  }

  if (options.sampleIntervalMs !== undefined) {
    if (
      !Number.isInteger(options.sampleIntervalMs) ||
      options.sampleIntervalMs < 1000 || options.sampleIntervalMs > 86400000
    ) {
      throw new TypeError(
        "sampleIntervalMs must be between 1000 and 86400000 milliseconds"
      );
    }

    export const sampleIntervalMs = options.sampleIntervalMs;
  }

  if (options.autoStart !== false) {
    startSampling();
  }

  return router;
}

function log(level, message, metadata = {}) {
  try {
    if (typeof logger[level] === "function") {
      logger[level](message, metadata);
    }
  } catch {
    // Monitoring should not crash the application if logging fails.
  }
}

function getCpuTotals() {
  const cpus = os.cpus();

  let idle = 0;
  let total = 0;

  for (const cpu of cpus) {
    const times = cpu.times;

    idle += times.idle;
    total +=
      times.user +
      times.nice +
      times.sys +
      times.irq +
      times.idle;
  }

  return {
    idle,
    total,
    count: cpus.length,
  };
}

function getCpuUsagePercent() {
  const current = getCpuTotals();

  if (!previousCpuSnapshot) {
    previousCpuSnapshot = current;
    return null;
  }

  const idleDelta = current.idle - previousCpuSnapshot.idle;
  const totalDelta = current.total - previousCpuSnapshot.total;

  previousCpuSnapshot = current;

  if (totalDelta <= 0) {
    return null;
  }

  const usage = 100 * (1 - idleDelta / totalDelta);

  return Number(Math.max(0, Math.min(100, usage)).toFixed(2));
}

function getMemoryMetrics() {
  const memory = process.memoryUsage();
  const totalSystemMemory = os.totalmem();
  const freeSystemMemory = os.freemem();

  return {
    process: {
      rssBytes: memory.rss,
      heapTotalBytes: memory.heapTotal,
      heapUsedBytes: memory.heapUsed,
      externalBytes: memory.external,
      arrayBuffersBytes: memory.arrayBuffers,
      heapUsedPercent:
        memory.heapTotal > 0
          ? Number(
              ((memory.heapUsed / memory.heapTotal) * 100).toFixed(2)
            )
          : 0,
    },
    system: {
      totalBytes: totalSystemMemory,
      freeBytes: freeSystemMemory,
      usedBytes: totalSystemMemory - freeSystemMemory,
      usedPercent:
        totalSystemMemory > 0
          ? Number(
              (
                ((totalSystemMemory - freeSystemMemory) /
                  totalSystemMemory) *
                100
              ).toFixed(2)
            )
          : 0,
    },
  };
}

function getSystemMetrics() {
  return {
    hostname: os.hostname(),
    platform: process.platform,
    architecture: process.arch,
    nodeVersion: process.version,
    cpuCount: os.cpus().length,
    loadAverage: os.loadavg(),
    uptimeSeconds: os.uptime(),
    processUptimeSeconds: process.uptime(),
    processId: process.pid,
  };
}

function getEventLoopMetrics() {
  return {
    // This is a lightweight event-loop lag estimate, not a full
    // event-loop utilization measurement.
    measuredAt: new Date().toISOString(),
    note: "Use perf_hooks.monitorEventLoopDelay for detailed lag metrics.",
  };
}

function getBasicMetrics() {
  return {
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    cpuUsagePercent: getCpuUsagePercent(),
    memory: getMemoryMetrics(),
    system: getSystemMetrics(),
    eventLoop: getEventLoopMetrics(),
  };
}

async function getHealthStatus() {
  const checks = {
    process: {
      healthy: true,
      uptimeSeconds: Math.floor(process.uptime()),
    },
    database: {
      healthy: null,
      status: "not_configured",
    },
  };

  if (typeof databaseHealthCheck === "function") {
    try {
      const result = await databaseHealthCheck();

      checks.database = {
        healthy: result?.healthy === true,
        status: result?.state || (result?.healthy ? "connected" : "unhealthy"),
      };
    } catch (error) {
      checks.database = {
        healthy: false,
        status: "error",
        message: error.message,
      };
    }
  }

  const databaseIsUnhealthy =
    checks.database.healthy === false;

  return {
    status: databaseIsUnhealthy ? "unhealthy" : "healthy",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    checks,
  };
}

function addHistorySample(sample) {
  metricsHistory.push(sample);

  const historyLimit =
    module.exports.historyLimit || DEFAULT_HISTORY_LIMIT;

  while (metricsHistory.length > historyLimit) {
    metricsHistory.shift();
  }
}

async function collectMetrics() {
  const started = performance.now();

  const sample = {
    ...getBasicMetrics(),
    collectionDurationMs: Number(
      (performance.now() - started).toFixed(2)
    ),
  };

  addHistorySample(sample);

  return sample;
}

function startSampling() {
  if (sampleTimer) {
    return;
  }

  const interval =
    module.exports.sampleIntervalMs || DEFAULT_SAMPLE_INTERVAL_MS;

  sampleTimer = setInterval(() => {
    collectMetrics().catch((error) => {
      log("error", "Metrics collection failed", {
        error: error.message,
      });
    });
  }, interval);

  sampleTimer.unref?.();

  collectMetrics().catch((error) => {
    log("error", "Initial metrics collection failed", {
      error: error.message,
    });
  });

  log("info", "Monitoring sampling started", {
    intervalMs: interval,
  });
}

function stopSampling() {
  if (sampleTimer) {
    clearInterval(sampleTimer);
    sampleTimer = null;
  }

  log("info", "Monitoring sampling stopped");
}

function getHistory(options = {}) {
  const requestedLimit = Number.parseInt(options.limit, 10);

  const limit = Math.min(
    Math.max(requestedLimit || 20, 1),
    module.exports.historyLimit || DEFAULT_HISTORY_LIMIT
  );

  return metricsHistory.slice(-limit);
}

function requireAdmin(req, res, next) {
  if (typeof authorizationMiddleware === "function") {
    return authorizationMiddleware(req, res, next);
  }

  const role = String(req.user?.role || "").toLowerCase();

  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (!["admin", "superadmin", "owner"].includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Administrator access required",
    });
  }

  next();
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

// Public liveness endpoint: confirms that the process can respond.
router.get("/live", (req, res) => {
  res.json({
    status: "alive",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

// Readiness endpoint: includes configured dependency checks.
router.get(
  "/ready",
  asyncHandler(async (req, res) => {
    const health = await getHealthStatus();

    const statusCode =
      health.status === "healthy" ? 200 : 503;

    res.status(statusCode).json(health);
  })
);

// Detailed metrics should not be publicly accessible.
router.get(
  "/metrics",
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: getBasicMetrics(),
    });
  })
);

router.get(
  "/history",
  requireAdmin,
  (req, res) => {
    res.json({
      success: true,
      data: getHistory({
        limit: req.query.limit,
      }),
    });
  }
);

router.get(
  "/status",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const health = await getHealthStatus();

    res.json({
      success: true,
      data: {
        ...health,
        metrics: getBasicMetrics(),
        historySize: metricsHistory.length,
        startedAt: new Date(startedAt).toISOString(),
      },
    });
  })
);

router.post(
  "/sampling/start",
  requireAdmin,
  (req, res) => {
    startSampling();

    res.json({
      success: true,
      message: "Monitoring sampling started",
    });
  }
);

router.post(
  "/sampling/stop",
  requireAdmin,
  (req, res) => {
    stopSampling();

    res.json({
      success: true,
      message: "Monitoring sampling stopped",
    });
  }
);

router.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  log("error", "Monitoring route error", {
    error: err.message,
  });

  res.status(500).json({
    success: false,
    message: "Monitoring operation failed",
  });
});



export const initialize = initialize;
export const collectMetrics = collectMetrics;
export const getBasicMetrics = getBasicMetrics;
export const getHealthStatus = getHealthStatus;
export const getHistory = getHistory;
export const startSampling = startSampling;
export const stopSampling = stopSampling;
export const getStats = () => ({;
  sampling: Boolean(sampleTimer),
  historySize: metricsHistory.length,
  startedAt: new Date(startedAt).toISOString(),
});

export const historyLimit = DEFAULT_HISTORY_LIMIT;
export const sampleIntervalMs = DEFAULT_SAMPLE_INTERVAL_MS;

Object.assign(router, {
  historyLimit: options.historyLimit,
  sampleIntervalMs: options.sampleIntervalMs,
  initialize: initialize,
  collectMetrics: collectMetrics,
  getBasicMetrics: getBasicMetrics,
  getHealthStatus: getHealthStatus,
  getHistory: getHistory,
  startSampling: startSampling,
  stopSampling: stopSampling,
  getStats: () => ({,
  historyLimit: DEFAULT_HISTORY_LIMIT,
  sampleIntervalMs: DEFAULT_SAMPLE_INTERVAL_MS
});
export default router;
