import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

const cron = require("node-cron");
const crypto = require("crypto");

const DEFAULT_TIMEZONE = process.env.SCHEDULER_TIMEZONE || "UTC";
const MAX_HISTORY = 200;

let logger = console;
let initialized = false;
let shuttingDown = false;

const jobs = new Map();
const history = [];

function log(level, message, metadata = {}) {
  try {
    if (typeof logger[level] === "function") {
      logger[level](message, metadata);
    }
  } catch {
    // Logging must not interrupt scheduled work.
  }
}

function validateName(name) {
  if (
    typeof name !== "string" ||
    !/^[a-zA-Z0-9:_-]{1,100}$/.test(name)
  ) {
    throw new TypeError(
      "Task name must be 1-100 characters: letters, numbers, :, _ or -"
    );
  }

  return name;
}

function validateCronExpression(expression) {
  if (
    typeof expression !== "string" ||
    !cron.validate(expression)
  ) {
    throw new TypeError(`Invalid cron expression: ${expression}`);
  }
}

function validatePositiveInteger(value, name, allowZero = false) {
  const minimum = allowZero ? 0 : 1;

  if (!Number.isInteger(value) || value < minimum) {
    throw new TypeError(
      `${name} must be an integer >= ${minimum}`
    );
  }

  return value;
}

function addHistory(entry) {
  history.push({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  });

  while (history.length > MAX_HISTORY) {
    history.shift();
  }
}

async function executeTask(task, source = "scheduled") {
  if (shuttingDown || task.running) {
    return {
      skipped: true,
      reason: shuttingDown ? "shutting_down" : "already_running",
    };
  }

  task.running = true;
  task.lastStartedAt = new Date().toISOString();

  const started = Date.now();
  let lastError = null;
  let attempts = 0;

  try {
    for (
      let attempt = 0;
      attempt <= task.retries;
      attempt++
    ) {
      attempts++;

      try {
        const result = await task.handler({
          taskName: task.name,
          source,
          attempt: attempts,
          signal: task.abortController.signal,
        });

        task.lastStatus = "success";
        task.lastError = null;
        task.lastFinishedAt = new Date().toISOString();
        task.runCount++;

        addHistory({
          taskName: task.name,
          source,
          status: "success",
          attempts,
          durationMs: Date.now() - started,
        });

        log("info", "Scheduled task completed", {
          taskName: task.name,
          source,
          attempts,
          durationMs: Date.now() - started,
        });

        return {
          success: true,
          result,
          attempts,
        };
      } catch (error) {
        lastError = error;

        log("warn", "Scheduled task attempt failed", {
          taskName: task.name,
          attempt: attempts,
          error: error.message,
        });

        if (attempt < task.retries) {
          const delay =
            task.retryDelayMs * Math.pow(2, attempt);

          await new Promise((resolve) => {
            setTimeout(resolve, delay);
          });

          if (shuttingDown || task.abortController.signal.aborted) {
            throw new Error("Task aborted during retry");
          }
        }
      }
    }

    throw lastError || new Error("Task failed");
  } catch (error) {
    task.lastStatus = "failed";
    task.lastError = error.message;
    task.lastFinishedAt = new Date().toISOString();
    task.failureCount++;

    addHistory({
      taskName: task.name,
      source,
      status: "failed",
      attempts,
      durationMs: Date.now() - started,
      error: error.message,
    });

    log("error", "Scheduled task failed", {
      taskName: task.name,
      source,
      attempts,
      error: error.message,
    });

    return {
      success: false,
      error: error.message,
      attempts,
    };
  } finally {
    task.running = false;
  }
}

function registerTask(options = {}) {
  const {
    name,
    schedule,
    handler,
    timezone = DEFAULT_TIMEZONE,
    retries = 2,
    retryDelayMs = 1000,
    runOnStart = false,
    enabled = true,
    scheduled = true,
  } = options;

  validateName(name);
  validateCronExpression(schedule);

  if (typeof handler !== "function") {
    throw new TypeError("Task handler must be a function");
  }

  validatePositiveInteger(retries, "retries", true);
  validatePositiveInteger(retryDelayMs, "retryDelayMs", true);
  if (retryDelayMs > 300000 || retries > 10) {
    throw new RangeError("retries must not exceed 10 and retryDelayMs must not exceed 300000");
  }
  if (!cron.validate(schedule)) {
    throw new TypeError("Invalid cron schedule");
  }

  if (jobs.has(name)) {
    throw new Error(`Task already registered: ${name}`);
  }

  if (typeof timezone !== "string" || !timezone.trim()) {
    throw new TypeError("timezone must be a non-empty string");
  }

  const task = {
    name,
    schedule,
    handler,
    timezone,
    retries,
    retryDelayMs,
    enabled: Boolean(enabled),
    scheduled: Boolean(scheduled),
    running: false,
    runCount: 0,
    failureCount: 0,
    lastStatus: "never_run",
    lastError: null,
    lastStartedAt: null,
    lastFinishedAt: null,
    abortController: new AbortController(),
    cronJob: null,
  };

  if (task.enabled && task.scheduled) {
    task.cronJob = cron.schedule(
      schedule,
      () => {
        executeTask(task, "scheduled").catch((error) => {
          log("error", "Unexpected scheduler error", {
            taskName: name,
            error: error.message,
          });
        });
      },
      {
        timezone,
        name,
        noOverlap: true,
      }
    );
  }

  jobs.set(name, task);

  log("info", "Scheduled task registered", {
    name,
    schedule,
    timezone,
    enabled: task.enabled,
  });

  if (runOnStart && task.enabled) {
    executeTask(task, "startup").catch((error) => {
      log("error", "Startup task failed", {
        taskName: name,
        error: error.message,
      });
    });
  }

  return getTask(name);
}

function getTask(name) {
  const task = jobs.get(name);

  if (!task) {
    return null;
  }

  return {
    name: task.name,
    schedule: task.schedule,
    timezone: task.timezone,
    enabled: task.enabled,
    scheduled: task.scheduled,
    running: task.running,
    runCount: task.runCount,
    failureCount: task.failureCount,
    lastStatus: task.lastStatus,
    lastError: task.lastError,
    lastStartedAt: task.lastStartedAt,
    lastFinishedAt: task.lastFinishedAt,
  };
}

function listTasks() {
  return Array.from(jobs.keys()).map(getTask);
}

function runTask(name) {
  const task = jobs.get(name);

  if (!task) {
    throw new Error(`Task not found: ${name}`);
  }

  if (!task.enabled) {
    throw new Error(`Task is disabled: ${name}`);
  }

  return executeTask(task, "manual");
}

function stopTask(name) {
  const task = jobs.get(name);

  if (!task) {
    return false;
  }

  if (task.cronJob) {
    task.cronJob.stop();
  }

  task.enabled = false;

  log("info", "Scheduled task stopped", { name });

  return true;
}

function startTask(name) {
  const task = jobs.get(name);

  if (!task) {
    throw new Error(`Task not found: ${name}`);
  }

  if (shuttingDown) {
    throw new Error("Scheduler is shutting down");
  }

  task.enabled = true;

  if (task.scheduled && task.cronJob) {
    task.cronJob.start();
  } else if (task.scheduled) {
    task.cronJob = cron.schedule(
      task.schedule,
      () => {
        executeTask(task, "scheduled").catch((error) => {
          log("error", "Scheduled task failed unexpectedly", {
            taskName: name,
            error: error.message,
          });
        });
      },
      {
        timezone: task.timezone,
        name: task.name,
        noOverlap: true,
      }
    );
  }

  log("info", "Scheduled task started", { name });

  return getTask(name);
}

function unregisterTask(name) {
  const task = jobs.get(name);

  if (!task) {
    return false;
  }

  if (task.running) {
    throw new Error(
      `Cannot unregister a running task: ${name}`
    );
  }

  if (task.cronJob) {
    task.cronJob.stop();
    task.cronJob.destroy();
  }

  task.abortController.abort();
  jobs.delete(name);

  log("info", "Scheduled task unregistered", { name });

  return true;
}

function getHistory(options = {}) {
  const limit = Math.min(
    Math.max(Number.parseInt(options.limit, 10) || 50, 1),
    MAX_HISTORY
  );

  const taskName = options.taskName;

  const filtered = taskName
    ? history.filter((entry) => entry.taskName === taskName)
    : history;

  return filtered.slice(-limit).reverse();
}

function initialize(options = {}) {
  if (initialized) {
    return module.exports;
  }

  logger = options.logger || console;
  shuttingDown = false;
  initialized = true;

  log("info", "Scheduler initialized");

  return module.exports;
}

async function shutdown(options = {}) {
  shuttingDown = true;

  for (const task of jobs.values()) {
    if (task.cronJob) {
      task.cronJob.stop();
    }
  }

  const waitForRunning = options.waitForRunning !== false;
  const timeoutMs = options.timeoutMs ?? 10000;

  if (waitForRunning) {
    const deadline = Date.now() + timeoutMs;

    while (
      Array.from(jobs.values()).some((task) => task.running) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  for (const task of jobs.values()) {
    if (task.cronJob) {
      task.cronJob.destroy();
    }

    if (task.running) {
      task.abortController.abort();
    }
  }

  initialized = false;

  log("info", "Scheduler shut down");
}

module.exports = {
  initialize,
  registerTask,
  getTask,
  listTasks,
  runTask,
  startTask,
  stopTask,
  unregisterTask,
  getHistory,
  shutdown,
};
