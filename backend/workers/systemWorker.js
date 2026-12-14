
"use strict";

/**
 * BLOXIO SYSTEM JOB PROCESSOR
 *
 * لا ينشئ BullMQ Worker جديدًا.
 * العامل الفعلي موجود في backend/queues/systemQueue.js.
 */

const { UnrecoverableError } = require("bullmq");
const redis = require("../core/redis");

const marketEngine = require("../engines/marketEngine");
const casinoEngine = require("../engines/casinoEngine");
const miningEngine = require("../engines/miningEngine");

const VALID_JOB_NAMES = new Set([
  "market_match",
  "casino_play",
  "mining_tick",
  "email_send"
]);

function invalidJob(message) {
  throw new UnrecoverableError(message);
}

// ============================================================
// VALIDATION
// ============================================================

function validateJob(job) {
  if (!job || typeof job !== "object") {
    invalidJob("Invalid job payload");
  }

  if (typeof job.name !== "string" || !job.name.trim()) {
    invalidJob("Invalid job name");
  }

  if (!VALID_JOB_NAMES.has(job.name)) {
    invalidJob(`Unknown job type: ${job.name}`);
  }

  if (
    !job.data ||
    typeof job.data !== "object" ||
    Array.isArray(job.data)
  ) {
    invalidJob(`Invalid data for job: ${job.name}`);
  }

  switch (job.name) {
    case "market_match": {
      const pair = job.data.pair;

      if (
        typeof pair !== "string" ||
        !pair.trim() ||
        pair.length > 32
      ) {
        invalidJob("market_match requires a valid pair");
      }
      break;
    }

    case "casino_play": {
      const userId = job.data.userId;

      if (
        (typeof userId !== "string" &&
          typeof userId !== "number") ||
        !String(userId).trim()
      ) {
        invalidJob("casino_play requires a valid userId");
      }
      break;
    }

    case "email_send": {
      if (
        typeof job.data.type !== "string" ||
        !job.data.type.trim() ||
        typeof job.data.to !== "string" ||
        !job.data.to.trim()
      ) {
        invalidJob("email_send requires type and recipient");
      }

      if (
        job.data.data !== undefined &&
        (
          !job.data.data ||
          typeof job.data.data !== "object" ||
          Array.isArray(job.data.data)
        )
      ) {
        invalidJob("email_send data must be an object");
      }
      break;
    }

    case "mining_tick":
      break;
  }

  return job;
}

// ============================================================
// JOB PROCESSOR
// ============================================================

async function processJob(job) {
  validateJob(job);

  const { name, data } = job;
  const jobId = job.id || "unknown";

  console.info(
    `[BLOXIO Worker] Processing ${name} (${jobId})`
  );

  try {
    switch (name) {
      case "market_match":
        if (typeof marketEngine.matchOrders !== "function") {
          invalidJob("marketEngine.matchOrders is unavailable");
        }

        return await marketEngine.matchOrders(data.pair.trim());

      case "casino_play":
        if (typeof casinoEngine.processGame !== "function") {
          invalidJob("casinoEngine.processGame is unavailable");
        }

        return await casinoEngine.processGame(data);

      case "mining_tick":
        if (typeof miningEngine.processMining !== "function") {
          invalidJob("miningEngine.processMining is unavailable");
        }

        return await miningEngine.processMining();

      case "email_send": {
        // Lazy loading prevents a circular dependency.
        const emailService = require("../services/email");

        if (typeof emailService.process !== "function") {
          invalidJob("emailService.process is unavailable");
        }

        return await emailService.process(job);
      }

      default:
        invalidJob(`Unsupported job type: ${name}`);
    }
  } catch (error) {
    console.error(
      `[BLOXIO Worker] ${name} failed (${jobId}):`,
      error.message
    );

    throw error;
  }
}

// ============================================================
// HEALTH CHECK
// ============================================================

async function health() {
  try {
    if (
      !redis ||
      redis.disabled ||
      typeof redis.health !== "function"
    ) {
      return {
        available: false,
        status: "redis_disabled"
      };
    }

    const result = await redis.health();

    const connected =
      result === true ||
      (
        result &&
        typeof result === "object" &&
        result.connected === true
      );

    return {
      available: connected,
      redis: result
    };
  } catch (error) {
    return {
      available: false,
      error: error.message
    };
  }
}

// ============================================================
// LIFECYCLE
// ============================================================

// systemQueue.js owns the actual BullMQ Worker lifecycle.
async function shutdown() {
  return true;
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  processJob,
  validateJob,
  health,
  shutdown
};
