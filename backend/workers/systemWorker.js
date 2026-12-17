"use strict";

/**
 * BLOXIO SYSTEM JOB PROCESSOR (HARDENED)
 *
 * لا ينشئ BullMQ Worker جديدًا.
 * العامل الفعلي موجود في queues/systemQueue.js.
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

const PAIR_REGEX = /^[A-Z0-9_/-]{3,32}$/;

function invalidJob(message) {
  throw new UnrecoverableError(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ============================================================
// VALIDATION
// ============================================================

function validateJob(job) {
  if (!isPlainObject(job)) {
    invalidJob("Invalid job payload");
  }

  if (typeof job.name !== "string" || !job.name.trim()) {
    invalidJob("Invalid job name");
  }

  const jobName = job.name.trim();

  if (!VALID_JOB_NAMES.has(jobName)) {
    invalidJob(`Unknown job type: ${jobName}`);
  }

  if (!isPlainObject(job.data)) {
    invalidJob(`Invalid data for job: ${jobName}`);
  }

  switch (jobName) {
    case "market_match": {
      const rawPair = typeof job.data.pair === "string" ? job.data.pair.trim().toUpperCase() : "";
      if (!rawPair || rawPair.length > 32 || !PAIR_REGEX.test(rawPair)) {
        invalidJob("market_match requires a valid pair");
      }
      break;
    }

    case "casino_play": {
      const userId = job.data.userId;
      if (
        (typeof userId !== "string" && typeof userId !== "number") ||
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

      if (job.data.data !== undefined && !isPlainObject(job.data.data)) {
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

  const name = job.name.trim();
  const data = job.data;
  const jobId = job.id != null ? String(job.id) : "unknown";

  console.info(`[BLOXIO Worker] Processing ${name} (${jobId})`);

  try {
    switch (name) {
      case "market_match": {
        if (!marketEngine || typeof marketEngine.matchOrders !== "function") {
          invalidJob("marketEngine.matchOrders is unavailable");
        }
        const pair = data.pair.trim().toUpperCase();
        return await marketEngine.matchOrders(pair);
      }

      case "casino_play": {
        if (!casinoEngine || typeof casinoEngine.processGame !== "function") {
          invalidJob("casinoEngine.processGame is unavailable");
        }
        return await casinoEngine.processGame({
          ...data,
          userId: String(data.userId).trim()
        });
      }

      case "mining_tick": {
        if (!miningEngine || typeof miningEngine.processMining !== "function") {
          invalidJob("miningEngine.processMining is unavailable");
        }
        return await miningEngine.processMining();
      }

      case "email_send": {
        // Lazy loading prevents a circular dependency.
        const emailService = require("../Services/email");

        if (!emailService || typeof emailService.process !== "function") {
          invalidJob("emailService.process is unavailable");
        }

        return await emailService.process({
          ...job,
          name,
          data: {
            ...data,
            type: data.type.trim(),
            to: data.to.trim()
          }
        });
      }

      default:
        invalidJob(`Unsupported job type: ${name}`);
    }
  } catch (error) {
    console.error(`[BLOXIO Worker] ${name} failed (${jobId}):`, error.message);
    throw error;
  }
}

// ============================================================
// HEALTH CHECK
// ============================================================

async function health() {
  try {
    if (!redis || redis.disabled || typeof redis.health !== "function") {
      return {
        available: false,
        status: "redis_disabled"
      };
    }

    const result = await redis.health();
    const connected =
      result === true ||
      result === "OK" ||
      result === "PONG" ||
      (isPlainObject(result) && result.connected === true);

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
