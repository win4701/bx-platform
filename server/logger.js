import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

import fs from "fs";
import path from "path";
import { AsyncLocalStorage } from "async_hooks";

const LOG_LEVELS = Object.freeze({
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
});

const SECRET_KEYS = [
  "password",
  "token",
  "accessToken",
  "refreshToken",
  "authorization",
  "cookie",
  "secret",
  "privateKey",
  "apiKey",
  "mnemonic",
];

const requestContext = new AsyncLocalStorage();

function normalizeLevel(level) {
  const normalized = String(level || "info").toLowerCase();

  if (!Object.prototype.hasOwnProperty.call(LOG_LEVELS, normalized)) {
    throw new Error(`Invalid log level: ${level}`);
  }

  return normalized;
}

function redact(value, depth = 0) {
  if (depth > 8) return "[MaxDepthExceeded]";

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }

  if (!value || typeof value !== "object") {
    if (typeof value === "string" && value.length > 2000) {
      return `${value.slice(0, 2000)}...[truncated]`;
    }

    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
      code: value.code,
    };
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key.replace(/[-_\s]/g, "").toLowerCase();

    const isSecret = SECRET_KEYS.some(
      (secret) =>
        normalizedKey === secret.replace(/[-_\s]/g, "").toLowerCase() ||
        normalizedKey.includes(
          secret.replace(/[-_\s]/g, "").toLowerCase()
        )
    );

    result[key] = isSecret
      ? "[REDACTED]"
      : redact(item, depth + 1);
  }

  return result;
}

function serializeError(error) {
  if (!(error instanceof Error)) {
    return redact(error);
  }

  return {
    name: error.name,
    message: error.message,
    stack: process.env.NODE_ENV === "production" ? undefined : error.stack,
    code: error.code,
    status: error.status,
    cause: error.cause
      ? serializeError(error.cause)
      : undefined,
  };
}

class Logger {
  constructor(options = {}) {
    this.level = normalizeLevel(
      options.level || process.env.LOG_LEVEL || "info"
    );

    this.json = options.json ?? process.env.LOG_FORMAT !== "pretty";
    this.service = options.service || "bxs-network";
    this.environment =
      options.environment || process.env.NODE_ENV || "development";

    this.stream = options.stream || process.stdout;
    this.errorStream = options.errorStream || process.stderr;
    this.closed = false;
  }

  shouldLog(level) {
    return LOG_LEVELS[level] <= LOG_LEVELS[this.level];
  }

  createEntry(level, message, metadata = {}) {
    const context = requestContext.getStore() || {};

    const safeMetadata = redact(metadata);

    return {
      timestamp: new Date().toISOString(),
      level,
      service: this.service,
      environment: this.environment,
      message:
        message instanceof Error
          ? message.message
          : String(message),
      ...context,
      ...safeMetadata,
      ...(message instanceof Error
        ? { error: serializeError(message) }
        : {}),
    };
  }

  format(entry) {
    if (this.json) {
      return JSON.stringify(entry);
    }

    const { timestamp, level, message, ...metadata } = entry;
    const suffix = Object.keys(metadata).length
      ? ` ${JSON.stringify(metadata)}`
      : "";

    return `${timestamp} [${level.toUpperCase()}] ${message}${suffix}`;
  }

  write(level, message, metadata = {}) {
    if (this.closed || !this.shouldLog(level)) {
      return false;
    }

    if (
      message &&
      typeof message === "object" &&
      !(message instanceof Error)
    ) {
      metadata = { ...message, ...metadata };
      message = metadata.message || "Log event";
      delete metadata.message;
    }

    const entry = this.createEntry(level, message, metadata);
    const line = `${this.format(entry)}\n`;

    const destination =
      level === "error" || level === "warn"
        ? this.errorStream
        : this.stream;

    try {
      destination.write(line);
      return true;
    } catch (error) {
      // Avoid calling the logger recursively if output fails.
      try {
        process.stderr.write(
          `[logger] Failed to write log: ${error.message}\n`
        );
      } catch {
        // Nothing else can be done if stderr is unavailable.
      }

      return false;
    }
  }

  error(message, metadata) {
    return this.write("error", message, metadata);
  }

  warn(message, metadata) {
    return this.write("warn", message, metadata);
  }

  info(message, metadata) {
    return this.write("info", message, metadata);
  }

  http(message, metadata) {
    return this.write("http", message, metadata);
  }

  debug(message, metadata) {
    return this.write("debug", message, metadata);
  }

  child(defaultMetadata = {}) {
    const parent = this;

    return {
      error: (message, metadata = {}) =>
        parent.error(message, { ...defaultMetadata, ...metadata }),
      warn: (message, metadata = {}) =>
        parent.warn(message, { ...defaultMetadata, ...metadata }),
      info: (message, metadata = {}) =>
        parent.info(message, { ...defaultMetadata, ...metadata }),
      http: (message, metadata = {}) =>
        parent.http(message, { ...defaultMetadata, ...metadata }),
      debug: (message, metadata = {}) =>
        parent.debug(message, { ...defaultMetadata, ...metadata }),
      child: (metadata = {}) =>
        parent.child({ ...defaultMetadata, ...metadata }),
    };
  }

  setLevel(level) {
    this.level = normalizeLevel(level);
  }

  close() {
    this.closed = true;
  }
}

const logger = new Logger();

function withRequestContext(context, callback) {
  return requestContext.run(redact(context || {}), callback);
}

function requestLogger(options = {}) {
  const targetLogger = options.logger || logger;

  return (req, res, next) => {
    const startTime = process.hrtime.bigint();

    const requestId =
      req.id ||
      req.headers["x-request-id"] ||
      require("crypto").randomUUID();

    req.id = String(requestId);
    res.setHeader("X-Request-ID", req.id);

    withRequestContext(
      {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl || req.url,
      },
      () => {
        res.once("finish", () => {
          const durationMs =
            Number(process.hrtime.bigint() - startTime) / 1e6;

          targetLogger.http("HTTP request completed", {
            method: req.method,
            path: req.originalUrl || req.url,
            statusCode: res.statusCode,
            durationMs: Number(durationMs.toFixed(2)),
            ip: options.logIp ? req.ip : undefined,
          });
        });

        next();
      }
    );
  };
}

function createFileStream(filename, options = {}) {
  if (typeof filename !== "string" || !filename.trim()) {
    throw new TypeError("A log filename is required");
  }

  const resolvedPath = path.resolve(filename);
  const directory = path.dirname(resolvedPath);

  fs.mkdirSync(directory, { recursive: true });

  return fs.createWriteStream(resolvedPath, {
    flags: options.append === false ? "w" : "a",
    encoding: "utf8",
    mode: 0o600,
  });
}

function createLogger(options = {}) {
  return new Logger(options);
}

module.exports = logger;
export const Logger = Logger;
export const createLogger = createLogger;
export const createFileStream = createFileStream;
export const requestLogger = requestLogger;
export const withRequestContext = withRequestContext;
export const LOG_LEVELS = LOG_LEVELS;

export default {
  Logger: Logger,
  createLogger: createLogger,
  createFileStream: createFileStream,
  requestLogger: requestLogger,
  withRequestContext: withRequestContext,
  LOG_LEVELS: LOG_LEVELS
};
