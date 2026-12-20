import { createRequire } from "module";
const require = createRequire(import.meta.url);

"use strict";

const mongoose = require("mongoose");

const DEFAULT_OPTIONS = Object.freeze({
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: 20,
  minPoolSize: 2,
  retryWrites: true,
});

let connectionPromise = null;
let isShuttingDown = false;

function getMongoUri() {
  const uri = process.env.MONGODB_URI || process.env.DATABASE_URL;

  if (!uri) {
    throw new Error(
      "Missing MONGODB_URI or DATABASE_URL environment variable"
    );
  }

  if (
    !uri.startsWith("mongodb://") &&
    !uri.startsWith("mongodb+srv://")
  ) {
    throw new Error("Database URI must use mongodb:// or mongodb+srv://");
  }

  return uri;
}

function log(level, message, details = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    component: "database",
    message,
    ...details,
  };

  const output = JSON.stringify(payload);

  if (level === "error") {
    console.error(output);
  } else if (level === "warn") {
    console.warn(output);
  } else {
    console.info(output);
  }
}

function getConnectionState() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  return {
    state: states[mongoose.connection.readyState] || "unknown",
    readyState: mongoose.connection.readyState,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

async function connectDatabase(options = {}) {
  if (isShuttingDown) {
    throw new Error("Database is shutting down");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  const uri = getMongoUri();
  const connectionOptions = {
    ...DEFAULT_OPTIONS,
    ...options,
  };

  connectionPromise = mongoose
    .connect(uri, connectionOptions)
    .then(() => {
      log("info", "Database connected", {
        host: mongoose.connection.host || null,
        database: mongoose.connection.name || null,
      });

      return mongoose.connection;
    })
    .catch((error) => {
      log("error", "Database connection failed", {
        error: error.message,
      });

      throw error;
    })
    .finally(() => {
      connectionPromise = null;
    });

  return connectionPromise;
}

async function disconnectDatabase() {
  isShuttingDown = true;

  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }

    log("info", "Database disconnected");
  } catch (error) {
    log("error", "Database disconnection failed", {
      error: error.message,
    });

    throw error;
  } finally {
    connectionPromise = null;
  }
}

async function checkDatabaseHealth() {
  const state = getConnectionState();

  if (mongoose.connection.readyState !== 1) {
    return {
      healthy: false,
      ...state,
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    await mongoose.connection.db.admin().ping();

    return {
      healthy: true,
      ...getConnectionState(),
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      healthy: false,
      ...getConnectionState(),
      checkedAt: new Date().toISOString(),
      error: error.message,
    };
  }
}

function resetShutdownState() {
  if (mongoose.connection.readyState === 3) {
    throw new Error("Cannot reset database shutdown state while disconnecting");
  }
  isShuttingDown = false;
}

function registerDatabaseEvents() {
  mongoose.connection.on("connected", () => {
    log("info", "Mongoose connection established");
  });

  mongoose.connection.on("reconnected", () => {
    log("info", "Mongoose reconnected");
  });

  mongoose.connection.on("disconnected", () => {
    log("warn", "Mongoose disconnected");
  });

  mongoose.connection.on("error", (error) => {
    log("error", "Mongoose connection error", {
      error: error.message,
    });
  });
}

registerDatabaseEvents();

module.exports = {
  mongoose,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
  getConnectionState,
  resetShutdownState,
};
