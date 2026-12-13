
"use strict";

/**
 * BLOXIO SYSTEM QUEUE
 * BullMQ + ioredis
 *
 * Responsibilities:
 * - Centralized background job processing
 * - Dedicated Redis connections
 * - Retry and backoff policies
 * - Job validation and deduplication
 * - Worker lifecycle management
 * - Queue statistics and administration
 */

const crypto = require("crypto");

const {
  Queue,
  Worker,
  QueueEvents,
  UnrecoverableError
} = require("bullmq");

const redis = require("../core/redis");

// ============================================================
// CONFIGURATION
// ============================================================

const QUEUE_NAME = "system";

const CONCURRENCY = Number(
  process.env.QUEUE_CONCURRENCY || 5
);

const DEFAULT_ATTEMPTS = Number(
  process.env.QUEUE_ATTEMPTS || 3
);

const DEFAULT_BACKOFF = Number(
  process.env.QUEUE_BACKOFF || 2000
);

const MAX_JOB_NAME_LENGTH = 100;
const MAX_JOB_ID_LENGTH = 128;

let isShuttingDown = false;
let shutdownPromise = null;

// ============================================================
// VALIDATION
// ============================================================

function validateJobName(name) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > MAX_JOB_NAME_LENGTH
  ) {
    throw new TypeError("Invalid queue job name");
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    throw new TypeError(
      "Job name may contain only letters, numbers, _ and -"
    );
  }

  return name.trim();
}

function validateJobData(data) {
  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new TypeError("Job data must be an object");
  }

  return data;
}

function validateJobId(jobId) {
  if (jobId === undefined || jobId === null) {
    return undefined;
  }

  if (
    typeof jobId !== "string" &&
    typeof jobId !== "number"
  ) {
    throw new TypeError("Invalid job ID");
  }

  const value = String(jobId);

  if (
    !value ||
    value.length > MAX_JOB_ID_LENGTH ||
    value.includes(":")
  ) {
    throw new TypeError(
      "Invalid BullMQ job ID. Colon is not allowed."
    );
  }

  return value;
}

function validateDelay(delay) {
  const value = Number(delay);

  if (
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    throw new RangeError(
      "Job delay must be a non-negative integer"
    );
  }

  return value;
}

function ensureAvailable() {
  if (isShuttingDown) {
    throw new Error("System queue is shutting down");
  }

  if (!systemQueue || !worker || !events) {
    throw new Error("System queue is unavailable");
  }
}

// ============================================================
// REDIS AVAILABILITY
// ============================================================

if (
  !redis ||
  redis.disabled ||
  !redis.client
) {
  console.warn("[Queue] Disabled: Redis is unavailable");

  module.exports = {
    systemQueue: null,
    worker: null,
    events: null,

    async addJob() {
      throw new Error(
        "Cannot enqueue job: Redis is unavailable"
      );
    },

    async addDelayedJob() {
      throw new Error(
        "Cannot enqueue delayed job: Redis is unavailable"
      );
    },

    async stats() {
      return {
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0,
        paused: 0,
        waitingChildren: 0,
        available: false
      };
    },

    async pause() {
      return false;
    },

    async resume() {
      return false;
    },

    async getJob() {
      return null;
    },

    async shutdown() {
      return true;
    }
  };

} else {

// ============================================================
// DEDICATED REDIS CONNECTIONS
// ============================================================

function createBullConnection() {
  const connection = redis.client.duplicate({
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    enableOfflineQueue: true
  });

  connection.on("error", (error) => {
    console.error(
      "[Queue Redis]",
      error.message
    );
  });

  return connection;
}

const queueConnection = createBullConnection();
const workerConnection = createBullConnection();
const eventsConnection = createBullConnection();

// ============================================================
// SERVICE LOADER
// ============================================================

function loadService(path, serviceName) {
  try {
    const service = require(path);

    if (!service || typeof service !== "object") {
      throw new Error(
        `${serviceName} module has an invalid export`
      );
    }

    return {
      service,
      error: null
    };

  } catch (error) {
    console.error(
      `[Queue] Failed to load ${serviceName}:`,
      error.message
    );

    return {
      service: null,
      error
    };
  }
}

const depositWatcherModule = loadService(
  "../services/depositWatcher",
  "depositWatcher"
);

const matchingEngineModule = loadService(
  "../engines/matchingEngine",
  "matchingEngine"
);

const miningEngineModule = loadService(
  "../engines/miningEngine",
  "miningEngine"
);

// ============================================================
// SERVICE REGISTRY
// ============================================================

const processors = {
  deposit_check: {
    service: depositWatcherModule.service,
    method: "run",
    error: depositWatcherModule.error
  },

  match_order: {
    service: matchingEngineModule.service,
    method: "process",
    error: matchingEngineModule.error
  },

  mining_reward: {
    service: miningEngineModule.service,
    method: "process",
    error: miningEngineModule.error
  }
};

// ============================================================
// QUEUE
// ============================================================

const systemQueue = new Queue(
  QUEUE_NAME,
  {
    connection: queueConnection,

    defaultJobOptions: {
      attempts: DEFAULT_ATTEMPTS,

      backoff: {
        type: "exponential",
        delay: DEFAULT_BACKOFF
      },

      removeOnComplete: 100,
      removeOnFail: 50
    }
  }
);

// ============================================================
// JOB PROCESSOR
// ============================================================

async function processJob(job) {
  if (isShuttingDown) {
    throw new Error("Queue is shutting down");
  }

  if (!job || !job.name) {
    throw new UnrecoverableError(
      "Invalid queue job"
    );
  }

  const processor = processors[job.name];

  if (!processor) {
    throw new UnrecoverableError(
      `Unknown job type: ${job.name}`
    );
  }

  if (
    !processor.service ||
    typeof processor.service[processor.method] !== "function"
  ) {
    throw new UnrecoverableError(
      `Processor unavailable for job: ${job.name}`
    );
  }

  const data = validateJobData(job.data);

  console.log(
    `[Queue] Processing ${job.name} (${job.id})`
  );

  try {
    const result = await processor.service[
      processor.method
    ](data);

    console.log(
      `[Queue] Completed ${job.name} (${job.id})`
    );

    return result;

  } catch (error) {
    console.error(
      `[Queue] Processor error ${job.name}:`,
      error.message
    );

    throw error;
  }
}

// ============================================================
// WORKER
// ============================================================

const worker = new Worker(
  QUEUE_NAME,
  processJob,
  {
    connection: workerConnection,

    concurrency: CONCURRENCY,

    autorun: true,

    lockDuration: 30000,

    stalledInterval: 30000,

    maxStalledCount: 1
  }
);

// ============================================================
// QUEUE EVENTS
// ============================================================

const events = new QueueEvents(
  QUEUE_NAME,
  {
    connection: eventsConnection
  }
);

// ============================================================
// EVENT HANDLERS
// ============================================================

events.on("completed", ({ jobId }) => {
  console.log(
    `[QueueEvents] Completed: ${jobId}`
  );
});

events.on("failed", ({ jobId, failedReason }) => {
  console.error(
    `[QueueEvents] Failed: ${jobId}`,
    failedReason
  );
});

events.on("stalled", ({ jobId }) => {
  console.warn(
    `[QueueEvents] Stalled: ${jobId}`
  );
});

events.on("error", (error) => {
  console.error(
    "[QueueEvents]",
    error.message
  );
});

worker.on("completed", (job) => {
  console.log(
    `[Worker] Done: ${job.id}`
  );
});

worker.on("failed", (job, error) => {
  console.error(
    `[Worker] Failed: ${job?.id}`,
    error.message
  );
});

worker.on("stalled", (jobId) => {
  console.warn(
    `[Worker] Stalled: ${jobId}`
  );
});

worker.on("error", (error) => {
  console.error(
    "[Worker]",
    error.message
  );
});

systemQueue.on("error", (error) => {
  console.error(
    "[Queue]",
    error.message
  );
});

// ============================================================
// ADD JOB
// ============================================================

async function addJob(
  name,
  data = {},
  opts = {}
) {
  ensureAvailable();

  const jobName = validateJobName(name);
  const jobData = validateJobData(data);

  if (
    !opts ||
    typeof opts !== "object" ||
    Array.isArray(opts)
  ) {
    throw new TypeError("Job options must be an object");
  }

  const jobId = validateJobId(opts.jobId);

  const {
    jobId: ignoredJobId,
    ...customOptions
  } = opts;

  const finalJobId =
    jobId || `${jobName}-${crypto.randomUUID()}`;

  return systemQueue.add(
    jobName,
    jobData,
    {
      ...customOptions,
      jobId: finalJobId
    }
  );
}

// ============================================================
// ADD DELAYED JOB
// ============================================================

async function addDelayedJob(
  name,
  data = {},
  delay = 1000,
  opts = {}
) {
  ensureAvailable();

  const jobName = validateJobName(name);
  const jobData = validateJobData(data);
  const delayMs = validateDelay(delay);

  if (
    !opts ||
    typeof opts !== "object" ||
    Array.isArray(opts)
  ) {
    throw new TypeError("Job options must be an object");
  }

  const jobId = validateJobId(opts.jobId);

  const {
    jobId: ignoredJobId,
    delay: ignoredDelay,
    ...customOptions
  } = opts;

  const finalJobId =
    jobId || `${jobName}-${crypto.randomUUID()}`;

  return systemQueue.add(
    jobName,
    jobData,
    {
      ...customOptions,
      delay: delayMs,
      jobId: finalJobId
    }
  );
}

// ============================================================
// GET JOB
// ============================================================

async function getJob(jobId) {
  ensureAvailable();

  if (
    typeof jobId !== "string" &&
    typeof jobId !== "number"
  ) {
    throw new TypeError("Invalid job ID");
  }

  return systemQueue.getJob(String(jobId));
}

// ============================================================
// QUEUE STATISTICS
// ============================================================

async function stats() {
  ensureAvailable();

  const counts = await systemQueue.getJobCounts(
    "waiting",
    "active",
    "completed",
    "failed",
    "delayed",
    "paused",
    "waiting-children"
  );

  return {
    waiting: counts.waiting || 0,
    active: counts.active || 0,
    completed: counts.completed || 0,
    failed: counts.failed || 0,
    delayed: counts.delayed || 0,
    paused: counts.paused || 0,
    waitingChildren: counts["waiting-children"] || 0,
    available: true
  };
}

// ============================================================
// PAUSE QUEUE
// ============================================================

async function pause() {
  ensureAvailable();

  await systemQueue.pause();

  return true;
}

// ============================================================
// RESUME QUEUE
// ============================================================

async function resume() {
  ensureAvailable();

  await systemQueue.resume();

  return true;
}

// ============================================================
// SHUTDOWN
// ============================================================

async function closeRedisConnection(connection) {
  if (!connection) return;

  try {
    if (connection.status === "ready") {
      await connection.quit();
    } else {
      connection.disconnect();
    }
  } catch {
    try {
      connection.disconnect();
    } catch {
      // Final cleanup.
    }
  }
}

async function shutdown() {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  isShuttingDown = true;

  shutdownPromise = (async () => {
    console.log("[Queue] Shutdown started");

    // Stop accepting new work and wait for active jobs.
    await Promise.allSettled([
      worker.close(),
      events.close(),
      systemQueue.close()
    ]);

    // BullMQ does not own externally supplied connections.
    await Promise.allSettled([
      closeRedisConnection(workerConnection),
      closeRedisConnection(eventsConnection),
      closeRedisConnection(queueConnection)
    ]);

    console.log("[Queue] Shutdown completed");

    return true;
  })();

  return shutdownPromise;
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  systemQueue,
  worker,
  events,

  addJob,
  addDelayedJob,

  getJob,
  stats,

  pause,
  resume,

  shutdown
};

}
