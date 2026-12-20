const express = require("express");
const router = express.Router();

const RPC_URL = process.env.BXS_RPC_URL || process.env.RPC_URL || "";

async function pingRpc() {
  if (!RPC_URL) return { connected: false, status: "unconfigured", blockNumber: null };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      signal: ctrl.signal
    });
    if (!res.ok) return { connected: false, status: `http_${res.status}`, blockNumber: null };
    const data = await res.json();
    const blockNumber = typeof data.result === "string" ? parseInt(data.result, 16) : null;
    return { connected: Number.isFinite(blockNumber), status: "live", blockNumber };
  } catch (e) {
    return { connected: false, status: e.name === "AbortError" ? "timeout" : "unreachable", blockNumber: null };
  } finally {
    clearTimeout(t);
  }
}

router.get("/health/live", async (_req, res) => {
  const rpc = await pingRpc();
  res.json({
    service: "bxs-network",
    status: "ok",
    uptimeSec: Math.floor(process.uptime()),
    rpc,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
