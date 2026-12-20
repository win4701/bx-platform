import { createRequire } from "module";
const require = createRequire(import.meta.url);
const express = require("express");
const router = express.Router();

const RPC_URL = process.env.BXS_RPC_URL || process.env.RPC_URL || null;

async function rpcCall(method, params = []) {
  if (!RPC_URL) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.result !== undefined ? data.result : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

router.get("/network/overview", async (req, res) => {
  const blockHex = await rpcCall("eth_blockNumber");
  const latestBlock = blockHex ? parseInt(blockHex, 16) : null;
  res.status(200).json({
    ok: true,
    network: "BXS",
    gasAsset: "BX",
    rpcConnected: latestBlock !== null,
    latestBlock
  });
});

router.get("/blocks/latest", async (req, res) => {
  const blockHex = await rpcCall("eth_blockNumber");
  const latestBlock = blockHex ? parseInt(blockHex, 16) : null;
  res.status(200).json({
    ok: true,
    latestBlock,
    items: latestBlock !== null ? [{ number: latestBlock, gasAsset: "BX" }] : []
  });
});

router.get("/wallets/summary", async (req, res) => {
  const address = String(req.query.address || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return res.status(400).json({ ok: false, error: "Invalid address" });
  }
  const txHex = await rpcCall("eth_getTransactionCount", [address, "latest"]);
  const txCount = txHex ? parseInt(txHex, 16) : null;
  res.status(200).json({
    ok: true,
    address,
    txCount,
    status: txCount !== null ? "live" : "rpc_unavailable"
  });
});

module.exports = router;
