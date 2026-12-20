const express = require("express");
const router = express.Router();

const RPC_URL = process.env.BXS_RPC_URL || process.env.RPC_URL || "";

async function rpcCall(method, params = []) {
  if (!RPC_URL) return { ok: false, reason: "rpc_unconfigured", result: null };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctrl.signal
    });
    if (!res.ok) return { ok: false, reason: `http_${res.status}`, result: null };
    const data = await res.json();
    if (data.error) return { ok: false, reason: data.error.message || "rpc_error", result: null };
    return { ok: true, reason: "ok", result: data.result };
  } catch (err) {
    return { ok: false, reason: err.name === "AbortError" ? "timeout" : "unreachable", result: null };
  } finally {
    clearTimeout(timer);
  }
}

function hexToInt(hex) {
  if (typeof hex !== "string" || !hex.startsWith("0x")) return null;
  const n = Number.parseInt(hex, 16);
  return Number.isFinite(n) ? n : null;
}

router.get("/network/overview", async (_req, res) => {
  const [chainHex, blockHex, gasHex] = await Promise.all([
    rpcCall("eth_chainId"),
    rpcCall("eth_blockNumber"),
    rpcCall("eth_gasPrice")
  ]);

  const connected = Boolean(chainHex.ok || blockHex.ok || gasHex.ok);
  const latestBlock = hexToInt(blockHex.result);
  const chainId = hexToInt(chainHex.result);
  const gasWei = hexToInt(gasHex.result);

  res.json({
    network: "BXS Network",
    gasReference: "BX",
    rpcConfigured: Boolean(RPC_URL),
    status: connected ? "live" : (RPC_URL ? "rpc_unreachable" : "rpc_unconfigured"),
    reason: blockHex.reason || chainHex.reason || "ok",
    chainId,
    latestBlock,
    gasPriceWei: gasWei,
    gasPriceGwei: gasWei !== null ? Number((gasWei / 1e9).toFixed(4)) : null,
    server: {
      uptimeSec: Math.floor(process.uptime()),
      rssMb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
      timestamp: new Date().toISOString()
    }
  });
});

router.get("/blocks/latest", async (_req, res) => {
  const blockHex = await rpcCall("eth_blockNumber");
  const latestHeight = hexToInt(blockHex.result);
  if (latestHeight === null) {
    return res.status(503).json({
      status: RPC_URL ? "rpc_unreachable" : "rpc_unconfigured",
      latestHeight: null
    });
  }
  const blockRes = await rpcCall("eth_getBlockByNumber", [blockHex.result, false]);
  const b = blockRes.result || {};
  res.json({
    status: "live",
    latestHeight,
    hash: b.hash || null,
    timestamp: b.timestamp ? hexToInt(b.timestamp) : null,
    txCount: Array.isArray(b.transactions) ? b.transactions.length : null,
    gasUsed: b.gasUsed ? hexToInt(b.gasUsed) : null
  });
});

router.get("/wallets/summary", async (req, res) => {
  const address = String(req.query.address || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return res.json({
      status: RPC_URL ? "awaiting_address" : "rpc_unconfigured",
      address: null,
      balanceWei: null,
      txCount: null
    });
  }
  const [balHex, nonceHex] = await Promise.all([
    rpcCall("eth_getBalance", [address, "latest"]),
    rpcCall("eth_getTransactionCount", [address, "latest"])
  ]);
  res.json({
    status: balHex.ok ? "live" : "rpc_unreachable",
    address,
    balanceWei: balHex.result || null,
    txCount: hexToInt(nonceHex.result)
  });
});

module.exports = router;
