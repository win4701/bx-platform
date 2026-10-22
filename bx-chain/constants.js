
"use strict";

const ChainConstants = Object.freeze({
  VERSION: "3.0.0",
  MODULE: "bx-chain",

  STATUS: Object.freeze({
    ONLINE: "online",
    OFFLINE: "offline",
    INITIALIZING: "initializing",
    SYNCING: "syncing",
    SYNCED: "synced",
    ERROR: "error",
    UNKNOWN: "unknown"
  }),

  CONSENSUS: Object.freeze({
    UNKNOWN: "unknown",
    POW: "pow",
    POS: "pos",
    DPOS: "dpos",
    BFT: "bft",
    PBFT: "pbft",
    TENDERMINT: "tendermint"
  }),

  BLOCK: Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    MAX_SIZE_BYTES: 2 * 1024 * 1024,
    MAX_TRANSACTIONS: 10000
  }),

  TRANSACTION: Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    MAX_SIZE_BYTES: 256 * 1024,
    STATUS: Object.freeze({
      PENDING: "pending",
      CONFIRMED: "confirmed",
      FINALIZED: "finalized",
      FAILED: "failed",
      REJECTED: "rejected",
      UNKNOWN: "unknown"
    })
  }),

  MEMPOOL: Object.freeze({
    DEFAULT_LIMIT: 100,
    MAX_LIMIT: 1000
  }),

  VALIDATOR: Object.freeze({
    STATUS: Object.freeze({
      ACTIVE: "active",
      INACTIVE: "inactive",
      JAILED: "jailed",
      UNBONDED: "unbonded",
      UNKNOWN: "unknown"
    }),
    MIN_COMMISSION: 0,
    MAX_COMMISSION: 100
  }),

  NETWORK: Object.freeze({
    STATUS: Object.freeze({
      CONNECTED: "connected",
      DISCONNECTED: "disconnected",
      CONNECTING: "connecting",
      UNKNOWN: "unknown"
    }),
    DEFAULT_TIMEOUT_MS: 15000,
    MAX_CONCURRENT_REQUESTS: 10
  }),

  SYNCHRONIZATION: Object.freeze({
    STATUS: Object.freeze({
      SYNCING: "syncing",
      SYNCED: "synced",
      CATCHING_UP: "catching_up",
      ERROR: "error",
      UNKNOWN: "unknown"
    }),
    PROGRESS_MIN: 0,
    PROGRESS_MAX: 100
  }),

  FORK: Object.freeze({
    STATUS: Object.freeze({
      ACTIVE: "active",
      DETECTED: "detected",
      RESOLVED: "resolved",
      MERGED: "merged",
      ORPHANED: "orphaned",
      UNKNOWN: "unknown"
    })
  }),

  CHECKPOINT: Object.freeze({
    STATUS: Object.freeze({
      PENDING: "pending",
      CONFIRMED: "confirmed",
      FINALIZED: "finalized",
      REJECTED: "rejected",
      UNKNOWN: "unknown"
    })
  }),

  API: Object.freeze({
    BASE_URL: "/api/chain",
    TIMEOUT_MS: 15000,
    MAX_CONCURRENT_REQUESTS: 10,
    HEADERS: Object.freeze({
      ACCEPT: "application/json",
      CONTENT_TYPE: "application/json"
    })
  }),

  CACHE: Object.freeze({
    MAX_ENTRIES: 1000,
    DEFAULT_TTL_MS: 30000
  }),

  NOTIFICATION: Object.freeze({
    MAX_ITEMS: 500,
    TYPE: Object.freeze({
      INFO: "info",
      SUCCESS: "success",
      WARNING: "warning",
      ERROR: "error"
    })
  }),

  VALIDATION: Object.freeze({
    MAX_ADDRESS_LENGTH: 256,
    MAX_HASH_LENGTH: 256,
    MAX_INTEGER_DIGITS: 100
  }),

  EVENTS: Object.freeze({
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
  }),

  ERRORS: Object.freeze({
    API_UNAVAILABLE: "CHAIN_API_UNAVAILABLE",
    REQUEST_FAILED: "CHAIN_REQUEST_FAILED",
    REQUEST_TIMEOUT: "CHAIN_REQUEST_TIMEOUT",
    INVALID_RESPONSE: "CHAIN_INVALID_RESPONSE",
    VALIDATION_FAILED: "CHAIN_VALIDATION_FAILED",
    NOT_FOUND: "CHAIN_NOT_FOUND",
    CONFLICT: "CHAIN_CONFLICT",
    RATE_LIMITED: "CHAIN_RATE_LIMITED",
    UNKNOWN: "CHAIN_UNKNOWN_ERROR"
  })
});

if (typeof window !== "undefined") {
  window.ChainConstants = ChainConstants;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChainConstants;
}
