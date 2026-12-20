
"use strict";

/**
 * BX-CHAIN Constants
 * Version: 4.2.0
 *
 * Centralized immutable constants for the BX-CHAIN module.
 *
 * Compatible with:
 * - Node.js / CommonJS
 * - Browser global environment
 *
 * Notes:
 * - Existing constant names and values are preserved.
 * - New constants are additive.
 * - No protocol-specific address, fee, or consensus
 *   assumptions are introduced.
 */

const VERSION = "4.2.0";

/**
 * Recursively freeze objects and arrays.
 *
 * Constants in this module contain only static
 * plain objects and arrays.
 */
function deepFreeze(value, visited = new WeakSet()) {
  if (
    value === null ||
    (typeof value !== "object" && typeof value !== "function")
  ) {
    return value;
  }

  if (visited.has(value)) {
    return value;
  }

  visited.add(value);

  for (const key of Reflect.ownKeys(value)) {
    deepFreeze(value[key], visited);
  }

  return Object.freeze(value);
}

const constants = {
  VERSION,
  MODULE: "bx-chain",

  STATUS: {
    ONLINE: "online",
    OFFLINE: "offline",
    INITIALIZING: "initializing",
    SYNCING: "syncing",
    SYNCED: "synced",
    ERROR: "error",
    UNKNOWN: "unknown"
  },

  CONSENSUS: {
    UNKNOWN: "unknown",
    POW: "pow",
    POS: "pos",
    DPOS: "dpos",
    BFT: "bft",
    PBFT: "pbft",
    TENDERMINT: "tendermint"
  },

  BLOCK: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    MAX_SIZE_BYTES: 2 * 1024 * 1024,
    MAX_TRANSACTIONS: 10000
  },

  TRANSACTION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    MAX_SIZE_BYTES: 256 * 1024,

    STATUS: {
      PENDING: "pending",
      CONFIRMED: "confirmed",
      FINALIZED: "finalized",
      FAILED: "failed",
      REJECTED: "rejected",
      UNKNOWN: "unknown"
    }
  },

  MEMPOOL: {
    DEFAULT_LIMIT: 100,
    MAX_LIMIT: 1000
  },

  VALIDATOR: {
    STATUS: {
      ACTIVE: "active",
      INACTIVE: "inactive",
      JAILED: "jailed",
      UNBONDED: "unbonded",
      UNKNOWN: "unknown"
    },

    MIN_COMMISSION: 0,
    MAX_COMMISSION: 100
  },

  NETWORK: {
    STATUS: {
      CONNECTED: "connected",
      DISCONNECTED: "disconnected",
      CONNECTING: "connecting",
      UNKNOWN: "unknown"
    },

    DEFAULT_TIMEOUT_MS: 15000,
    MAX_CONCURRENT_REQUESTS: 10
  },

  SYNCHRONIZATION: {
    STATUS: {
      SYNCING: "syncing",
      SYNCED: "synced",
      CATCHING_UP: "catching_up",
      ERROR: "error",
      UNKNOWN: "unknown"
    },

    PROGRESS_MIN: 0,
    PROGRESS_MAX: 100
  },

  FORK: {
    STATUS: {
      ACTIVE: "active",
      DETECTED: "detected",
      RESOLVED: "resolved",
      MERGED: "merged",
      ORPHANED: "orphaned",
      UNKNOWN: "unknown"
    }
  },

  CHECKPOINT: {
    STATUS: {
      PENDING: "pending",
      CONFIRMED: "confirmed",
      FINALIZED: "finalized",
      REJECTED: "rejected",
      UNKNOWN: "unknown"
    }
  },

  API: {
    BASE_URL: "/api/chain",
    TIMEOUT_MS: 15000,

    MAX_CONCURRENT_REQUESTS: 10,

    RETRIES: 2,
    RETRY_DELAY_MS: 500,

    HEADERS: {
      ACCEPT: "application/json",
      CONTENT_TYPE: "application/json"
    }
  },

  CACHE: {
    MAX_ENTRIES: 1000,
    DEFAULT_TTL_MS: 30000
  },

  NOTIFICATION: {
    MAX_ITEMS: 500,

    TYPE: {
      INFO: "info",
      SUCCESS: "success",
      WARNING: "warning",
      ERROR: "error"
    }
  },

  VALIDATION: {
    MAX_ADDRESS_LENGTH: 256,
    MAX_HASH_LENGTH: 256,
    MAX_INTEGER_DIGITS: 100,
    MAX_SCHEMA_DEPTH: 20
  },

  EVENTS: {
    BLOCK_ADDED: "chain:block:added",
    BLOCK_UPDATED: "chain:block:updated",

    TRANSACTION_ADDED: "chain:transaction:added",
    TRANSACTION_CONFIRMED: "chain:transaction:confirmed",

    MEMPOOL_UPDATED: "chain:mempool:updated",
    VALIDATOR_UPDATED: "chain:validator:updated",
    CONSENSUS_UPDATED: "chain:consensus:updated",
    NETWORK_UPDATED: "chain:network:updated",

    SYNC_STARTED: "chain:sync:started",
    SYNC_PROGRESS: "chain:sync:progress",
    SYNC_COMPLETED: "chain:sync:completed",
    SYNC_FAILED: "chain:sync:failed",

    FORK_DETECTED: "chain:fork:detected",
    FORK_RESOLVED: "chain:fork:resolved",

    CHECKPOINT_CREATED: "chain:checkpoint:created",
    CHECKPOINT_FINALIZED: "chain:checkpoint:finalized",

    ERROR: "chain:error",
    REFRESHED: "chain:refreshed"
  },

  ERRORS: {
    API_UNAVAILABLE: "CHAIN_API_UNAVAILABLE",
    REQUEST_FAILED: "CHAIN_REQUEST_FAILED",
    REQUEST_TIMEOUT: "CHAIN_REQUEST_TIMEOUT",
    INVALID_RESPONSE: "CHAIN_INVALID_RESPONSE",
    VALIDATION_FAILED: "CHAIN_VALIDATION_FAILED",
    NOT_FOUND: "CHAIN_NOT_FOUND",
    CONFLICT: "CHAIN_CONFLICT",
    RATE_LIMITED: "CHAIN_RATE_LIMITED",
    UNKNOWN: "CHAIN_UNKNOWN_ERROR"
  }
};

/**
 * Export one deeply immutable constants object.
 */
const ChainConstants = deepFreeze(constants);

/**
 * Browser support.
 */
if (typeof window !== "undefined") {
  window.ChainConstants = ChainConstants;
}

/**
 * CommonJS support.
 */
if (
  typeof module !== "undefined" &&
  module.exports
) {
  module.exports = ChainConstants;
}
