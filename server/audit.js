import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

const crypto = require("crypto");

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

const SENSITIVE_KEYS = [
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "secret",
  "privatekey",
  "apikey",
  "mnemonic",
  "seedphrase",
];

let auditStore = null;
let logger = null;

function initialize(options = {}) {
  auditStore = options.auditStore || options.store || null;
  logger = options.logger || console;

  if (!auditStore) {
    throw new Error("audit.js requires an auditStore implementation");
  }

  return module.exports;
}

function redact(value, depth = 0) {
  if (depth > 10) return "[MAX_DEPTH]";

  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value !== "object") {
    if (typeof value === "string" && value.length > 5000) {
      return `${value.slice(0, 5000)}...[TRUNCATED]`;
    }

    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key
      .replace(/[-_\s]/g, "")
      .toLowerCase();

    const sensitive = SENSITIVE_KEYS.some((secret) =>
      normalizedKey.includes(
        secret.replace(/[-_\s]/g, "").toLowerCase()
      )
    );

    result[key] = sensitive
      ? "[REDACTED]"
      : redact(item, depth + 1);
  }

  return result;
}

function normalizeEvent(input = {}) {
  const action = input.action || input.event || input.type;

  if (typeof action !== "string" || !action.trim()) {
    throw new TypeError("Audit event action is required");
  }

  return {
    id: crypto.randomUUID(),
    action: action.trim().slice(0, 200),
    actorId:
      input.actorId === undefined || input.actorId === null
        ? null
        : String(input.actorId),
    resource:
      typeof input.resource === "string"
        ? input.resource.slice(0, 200)
        : null,
    resourceId:
      input.resourceId === undefined || input.resourceId === null
        ? null
        : String(input.resourceId),
    outcome: normalizeOutcome(input.outcome),
    timestamp: new Date().toISOString(),
    requestId: input.requestId || null,
    ip: input.ip || null,
    userAgent:
      typeof input.userAgent === "string"
        ? input.userAgent.slice(0, 500)
        : null,
    details: redact(input.details || {}),
    metadata: redact(input.metadata || {}),
  };
}

function normalizeOutcome(outcome) {
  const allowed = new Set([
    "success",
    "failure",
    "denied",
    "unknown",
  ]);

  if (outcome === undefined || outcome === null) {
    return "success";
  }

  if (!allowed.has(outcome)) {
    throw new TypeError(
      `Invalid audit outcome: ${outcome}`
    );
  }

  return outcome;
}

function getStoreMethod(...names) {
  if (!auditStore) {
    throw new Error(
      "Audit store is not initialized. Call initialize() first."
    );
  }

  for (const name of names) {
    if (typeof auditStore[name] === "function") {
      return auditStore[name].bind(auditStore);
    }
  }

  return null;
}

/**
 * Write one audit event to the configured persistent store.
 *
 * Supported store methods:
 * - create(event)
 * - insert(event)
 * - append(event)
 */
async function record(input) {
  const event = normalizeEvent(input);

  const save = getStoreMethod("create", "insert", "append");

  if (!save) {
    throw new Error(
      "auditStore must implement create(), insert(), or append()"
    );
  }

  try {
    await save(event);

    if (logger && typeof logger.info === "function") {
      logger.info("Audit event recorded", {
        auditId: event.id,
        action: event.action,
        outcome: event.outcome,
      });
    }

    return event;
  } catch (error) {
    if (logger && typeof logger.error === "function") {
      logger.error("Failed to persist audit event", {
        action: event.action,
        error: error.message,
      });
    }

    // Do not silently swallow audit persistence failures.
    throw error;
  }
}

/**
 * Search audit events.
 *
 * Supported store methods:
 * - list(filters)
 * - search(filters)
 */
async function list(options = {}) {
  const search = getStoreMethod("list", "search");

  if (!search) {
    throw new Error(
      "auditStore must implement list() or search()"
    );
  }

  const limit = Math.min(
    Math.max(
      Number.parseInt(options.limit, 10) || DEFAULT_PAGE_SIZE,
      1
    ),
    MAX_PAGE_SIZE
  );

  const filters = {
    actorId: options.actorId || undefined,
    action: options.action || undefined,
    resource: options.resource || undefined,
    resourceId: options.resourceId || undefined,
    outcome: options.outcome || undefined,
    from: parseDate(options.from, "from"),
    to: parseDate(options.to, "to"),
    cursor:
      typeof options.cursor === "string"
        ? options.cursor
        : undefined,
    limit,
  };

  if (
    filters.from &&
    filters.to &&
    filters.from > filters.to
  ) {
    throw new TypeError("'from' must not be after 'to'");
  }

  const result = await search(filters);

  if (Array.isArray(result)) {
    return {
      items: result.map(redact),
      nextCursor: null,
      limit,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(redact)
      : [],
    nextCursor: result?.nextCursor || null,
    limit,
  };
}

function parseDate(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Invalid ${fieldName} date`);
  }

  return date;
}

/**
 * Express middleware for logging security-relevant events.
 * Authentication middleware should run before this middleware
 * if actorId is expected to be populated.
 */
function auditMiddleware(options = {}) {
  return (req, res, next) => {
    const startedAt = Date.now();

    res.once("finish", () => {
      const status = res.statusCode;

      const outcome =
        status >= 500
          ? "failure"
          : status === 401 || status === 403
            ? "denied"
            : status >= 400
              ? "failure"
              : "success";

      record({
        action: options.action || "http.request",
        actorId: req.user?.id || req.user?._id || null,
        resource: "http",
        resourceId: req.id || null,
        outcome,
        requestId: req.id || req.headers["x-request-id"] || null,
        ip: options.includeIp ? req.ip : null,
        userAgent: req.get?.("user-agent") || null,
        details: {
          method: req.method,
          path: req.path,
          statusCode: status,
          durationMs: Date.now() - startedAt,
        },
      }).catch((error) => {
        if (logger && typeof logger.error === "function") {
          logger.error("Audit middleware failed", {
            error: error.message,
          });
        }
      });
    });

    next();
  };
}

function createAuditLogger(options = {}) {
  let localStore = options.auditStore || options.store || null;
  const localLogger = options.logger || console;

  return {
    initialize: (nextOptions = {}) => {
      localStore =
        nextOptions.auditStore ||
        nextOptions.store ||
        localStore;

      if (!localStore) {
        throw new Error("An auditStore implementation is required");
      }
    },

    record: async (event) => {
      if (!localStore) {
        throw new Error("Audit logger is not initialized");
      }

      const normalized = normalizeEvent(event);
      const save =
        localStore.create ||
        localStore.insert ||
        localStore.append;

      if (typeof save !== "function") {
        throw new Error(
          "Audit store must implement create(), insert(), or append()"
        );
      }

      try {
        await save.call(localStore, normalized);

        if (typeof localLogger.info === "function") {
          localLogger.info("Audit event recorded", {
            auditId: normalized.id,
            action: normalized.action,
          });
        }

        return normalized;
      } catch (error) {
        if (typeof localLogger.error === "function") {
          localLogger.error("Audit persistence failed", {
            error: error.message,
          });
        }

        throw error;
      }
    },
  };
}

module.exports = {
  initialize,
  record,
  log: record,
  list,
  auditMiddleware,
  createAuditLogger,
  redact,
};
