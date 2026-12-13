
"use strict";

/**
 * BLOXIO REDIS CORE
 * ioredis-based infrastructure layer
 *
 * Features:
 * - Optional Redis mode
 * - Main command connection
 * - Dedicated Pub/Sub subscriber
 * - Safe distributed locks (token ownership)
 * - JSON cache with backward compatibility
 * - Input validation
 * - Connection health and graceful shutdown
 */

const Redis = require("ioredis");
const crypto = require("crypto");

// ============================================================
// CONFIGURATION
// ============================================================

const REDIS_URL = process.env.REDIS_URL;

const PREFIX = String(
  process.env.REDIS_PREFIX || "bloxio:"
).trim();

const DEFAULT_TTL = Number(
  process.env.REDIS_DEFAULT_TTL || 60
);

const CONNECT_TIMEOUT = Number(
  process.env.REDIS_CONNECT_TIMEOUT || 10000
);

const MAX_RETRIES = Number(
  process.env.REDIS_MAX_RETRIES || 10
);

const RETRY_DELAY = Number(
  process.env.REDIS_RETRY_DELAY || 300
);

const CACHE_MARKER = "__BLOXIO_JSON__:";

let isShuttingDown = false;
let subscriberClient = null;

const duplicateClients = new Set();

// ============================================================
// VALIDATION
// ============================================================

function validateKey(key) {
  if (typeof key !== "string" || !key.trim()) {
    throw new TypeError("Redis key must be a non-empty string");
  }

  if (key.length > 512) {
    throw new RangeError("Redis key exceeds 512 characters");
  }

  return PREFIX + key.trim();
}

function validateTTL(ttl, fallback = DEFAULT_TTL) {
  const value = ttl === undefined ? fallback : Number(ttl);

  if (
    !Number.isInteger(value) ||
    value <= 0 ||
    value > 2147483647
  ) {
    throw new RangeError("Redis TTL must be a positive integer");
  }

  return value;
}

function validateChannel(channel) {
  if (typeof channel !== "string" || !channel.trim()) {
    throw new TypeError("Redis channel must be a non-empty string");
  }

  if (channel.length > 256) {
    throw new RangeError("Redis channel exceeds 256 characters");
  }

  return PREFIX + channel.trim();
}

function logError(operation, error) {
  console.error(
    `[Redis:${operation}]`,
    error?.message || error
  );
}

// ============================================================
// OPTIONAL MODE
// ============================================================

if (!REDIS_URL) {
  console.warn("[Redis] Disabled: REDIS_URL is not configured");

  module.exports = {
    disabled: true,
    client: null,
    subscriber: null,

    duplicate() {
      return null;
    },

    async connect() {
      return false;
    },

    async ping() {
      return false;
    },

    async health() {
      return {
        enabled: false,
        connected: false,
        status: "disabled"
      };
    },

    async getCache() {
      return null;
    },

    async setCache() {
      return false;
    },

    async delCache() {
      return false;
    },

    async exists() {
      return false;
    },

    async lock() {
      return false;
    },

    async unlock() {
      return false;
    },

    async incr() {
      return 0;
    },

    async expire() {
      return false;
    },

    async publish() {
      return false;
    },

    async subscribe() {
      return false;
    },

    async unsubscribe() {
      return false;
    },

    async shutdown() {
      return true;
    }
  };
} else {

// ============================================================
// CONNECTION OPTIONS
// ============================================================

const redisOptions = {
  lazyConnect: false,

  connectTimeout: CONNECT_TIMEOUT,

  enableReadyCheck: true,

  maxRetriesPerRequest: 3,

  enableOfflineQueue: false,

  retryStrategy(times) {
    if (times > MAX_RETRIES) {
      console.error("[Redis] Maximum reconnect attempts reached");
      return null;
    }

    return Math.min(
      times * RETRY_DELAY,
      5000
    );
  },

  reconnectOnError(error) {
    const message = error?.message || "";

    return (
      message.includes("READONLY") ||
      message.includes("MASTERDOWN")
    );
  }
};

// ============================================================
// MAIN CLIENT
// ============================================================

const redis = new Redis(
  REDIS_URL,
  redisOptions
);

// ============================================================
// CONNECTION EVENTS
// ============================================================

redis.on("connect", () => {
  console.log("[Redis] Connecting...");
});

redis.on("ready", () => {
  console.log("[Redis] Ready");
});

redis.on("reconnecting", (delay) => {
  console.warn(`[Redis] Reconnecting in ${delay}ms`);
});

redis.on("error", (error) => {
  logError("connection", error);
});

redis.on("close", () => {
  console.warn("[Redis] Connection closed");
});

redis.on("end", () => {
  console.warn("[Redis] Connection ended");
});

// ============================================================
// DUPLICATE CLIENT
// ============================================================

function duplicate() {
  if (isShuttingDown) {
    throw new Error("Redis is shutting down");
  }

  const client = redis.duplicate();

  duplicateClients.add(client);

  client.on("end", () => {
    duplicateClients.delete(client);
  });

  client.on("error", (error) => {
    logError("duplicate", error);
  });

  return client;
}

// ============================================================
// DEDICATED PUB/SUB SUBSCRIBER
// ============================================================

function getSubscriber() {
  if (isShuttingDown) {
    throw new Error("Redis is shutting down");
  }

  if (!subscriberClient) {
    subscriberClient = duplicate();

    subscriberClient.on("error", (error) => {
      logError("subscriber", error);
    });
  }

  return subscriberClient;
}

async function subscribe(...channels) {
  if (!channels.length) {
    throw new Error("At least one Redis channel is required");
  }

  const normalized = channels.map(validateChannel);

  const subscriber = getSubscriber();

  return subscriber.subscribe(...normalized);
}

async function unsubscribe(...channels) {
  if (!subscriberClient) {
    return 0;
  }

  if (!channels.length) {
    return subscriberClient.unsubscribe();
  }

  const normalized = channels.map(validateChannel);

  return subscriberClient.unsubscribe(...normalized);
}

// ============================================================
// CACHE SERIALIZATION
// ============================================================

function serialize(value) {
  const encoded = JSON.stringify(value);

  if (encoded === undefined) {
    throw new TypeError("Redis cache value is not serializable");
  }

  return CACHE_MARKER + encoded;
}

function deserialize(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (value.startsWith(CACHE_MARKER)) {
    return JSON.parse(
      value.slice(CACHE_MARKER.length)
    );
  }

  // Backward compatibility with old cache entries.
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

// ============================================================
// CACHE OPERATIONS
// ============================================================

async function getCache(key) {
  const redisKey = validateKey(key);

  try {
    const value = await redis.get(redisKey);

    return deserialize(value);
  } catch (error) {
    logError("GET", error);
    throw error;
  }
}

async function setCache(key, value, ttl = DEFAULT_TTL) {
  const redisKey = validateKey(key);
  const expiresIn = validateTTL(ttl);

  try {
    const payload = serialize(value);

    const result = await redis.set(
      redisKey,
      payload,
      "EX",
      expiresIn
    );

    return result === "OK";
  } catch (error) {
    logError("SET", error);
    throw error;
  }
}

async function delCache(key) {
  const redisKey = validateKey(key);

  try {
    return (await redis.del(redisKey)) > 0;
  } catch (error) {
    logError("DEL", error);
    throw error;
  }
}

async function exists(key) {
  const redisKey = validateKey(key);

  try {
    return (await redis.exists(redisKey)) === 1;
  } catch (error) {
    logError("EXISTS", error);
    throw error;
  }
}

// ============================================================
// DISTRIBUTED LOCKS
// ============================================================

const RELEASE_LOCK_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end

  return 0
`;

async function lock(key, ttl = 30) {
  const redisKey = validateKey(`lock:${key}`);
  const expiresIn = validateTTL(ttl, 30);

  const token = crypto.randomBytes(32).toString("hex");

  try {
    const result = await redis.set(
      redisKey,
      token,
      "EX",
      expiresIn,
      "NX"
    );

    return result === "OK" ? token : false;
  } catch (error) {
    logError("LOCK", error);
    throw error;
  }
}

async function unlock(key, token) {
  if (
    typeof token !== "string" ||
    !token.trim()
  ) {
    throw new TypeError(
      "A valid lock ownership token is required"
    );
  }

  const redisKey = validateKey(`lock:${key}`);

  try {
    const result = await redis.eval(
      RELEASE_LOCK_SCRIPT,
      1,
      redisKey,
      token
    );

    return result === 1;
  } catch (error) {
    logError("UNLOCK", error);
    throw error;
  }
}

// ============================================================
// COUNTERS
// ============================================================

async function incr(key) {
  const redisKey = validateKey(key);

  try {
    return await redis.incr(redisKey);
  } catch (error) {
    logError("INCR", error);
    throw error;
  }
}

async function expire(key, ttl) {
  const redisKey = validateKey(key);
  const expiresIn = validateTTL(ttl);

  try {
    return (await redis.expire(
      redisKey,
      expiresIn
    )) === 1;
  } catch (error) {
    logError("EXPIRE", error);
    throw error;
  }
}

// ============================================================
// PUB / SUB
// ============================================================

async function publish(channel, message) {
  const redisChannel = validateChannel(channel);

  let payload;

  if (typeof message === "string") {
    payload = message;
  } else {
    payload = JSON.stringify(message);

    if (payload === undefined) {
      throw new TypeError(
        "Redis Pub/Sub message is not serializable"
      );
    }
  }

  try {
    return await redis.publish(
      redisChannel,
      payload
    );
  } catch (error) {
    logError("PUBLISH", error);
    throw error;
  }
}

// ============================================================
// CONNECTION MANAGEMENT
// ============================================================

async function connect() {
  if (isShuttingDown) {
    throw new Error("Redis is shutting down");
  }

  if (redis.status === "ready") {
    return true;
  }

  if (redis.status === "wait") {
    await redis.connect();
  }

  if (redis.status === "connecting") {
    await new Promise((resolve, reject) => {
      const onReady = () => {
        cleanup();
        resolve();
      };

      const onError = (error) => {
        cleanup();
        reject(error);
      };

      const cleanup = () => {
        redis.off("ready", onReady);
        redis.off("error", onError);
      };

      redis.once("ready", onReady);
      redis.once("error", onError);
    });
  }

  return redis.status === "ready";
}

async function ping() {
  try {
    return (await redis.ping()) === "PONG";
  } catch (error) {
    logError("PING", error);
    return false;
  }
}

async function health() {
  const connected = await ping();

  return {
    enabled: true,
    connected,
    status: redis.status,
    subscriber: subscriberClient
      ? subscriberClient.status
      : "not-created"
  };
}

// ============================================================
// GRACEFUL SHUTDOWN
// ============================================================

async function closeClient(client) {
  if (!client) return;

  try {
    if (
      client.status === "ready" ||
      client.status === "connect" ||
      client.status === "connecting"
    ) {
      await client.quit();
    } else {
      client.disconnect();
    }
  } catch {
    try {
      client.disconnect();
    } catch {
      // Ignore final cleanup errors.
    }
  }
}

async function shutdown() {
  if (isShuttingDown) {
    return true;
  }

  isShuttingDown = true;

  const clients = [
    ...duplicateClients
  ];

  if (subscriberClient) {
    clients.push(subscriberClient);
  }

  clients.push(redis);

  await Promise.allSettled(
    [...new Set(clients)].map(closeClient)
  );

  duplicateClients.clear();
  subscriberClient = null;

  console.log("[Redis] Shutdown completed");

  return true;
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  disabled: false,

  client: redis,

  // Dedicated subscriber connection.
  get subscriber() {
    return subscriberClient;
  },

  duplicate,

  connect,
  ping,
  health,

  getCache,
  setCache,
  delCache,
  exists,

  lock,
  unlock,

  incr,
  expire,

  publish,
  subscribe,
  unsubscribe,

  shutdown
};

}
