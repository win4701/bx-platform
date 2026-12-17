"use strict";

/* =========================================================
   BLOXIO DATABASE CORE (HARDENED)
========================================================= */

const { Pool } = require("pg");

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("❌ Missing DATABASE_URL");
}

const useSSL =
  process.env.DB_SSL === "true" ||
  process.env.NODE_ENV === "production";

const rejectUnauthorized =
  process.env.DB_SSL_REJECT_UNAUTHORIZED === "true";

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: useSSL ? { rejectUnauthorized } : false,
  max: Number(process.env.DB_POOL_MAX) || 10,
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS) || 30000,
  connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS) || 10000
});

pool.on("connect", () => {
  console.log("✅ PostgreSQL connected");
});

pool.on("error", (err) => {
  console.error("❌ PostgreSQL pool error:", err.message);
});

async function query(text, params = []) {
  const start = Date.now();
  const client = await pool.connect();

  try {
    const result = await client.query(text, params);
    const elapsed = Date.now() - start;

    if (elapsed > 1000) {
      console.warn("⚠️ Slow query:", elapsed, "ms");
    }

    return result;
  } finally {
    client.release();
  }
}

async function transaction(callback) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}

async function health() {
  try {
    await query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  pool,
  query,
  transaction,
  health
};
