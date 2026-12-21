/**
 * BXS Vendor Service Registry (ESM)
 * يوحّد تعريف محركات الخدمات الخارجية والداخلية لتشغيلها من الخادم أو الواجهة.
 */
export const VENDOR_ENGINES = Object.freeze({
  explorer: { id: "explorer-engine", route: "/api/blocks/latest", rpcMethod: "eth_blockNumber" },
  wallet:   { id: "wallet-engine",   route: "/api/wallets/summary", rpcMethod: "eth_getTransactionCount" },
  network:  { id: "network-engine",  route: "/api/network/overview", rpcMethod: "eth_chainId" },
  health:   { id: "health-engine",   route: "/api/health/live", rpcMethod: null }
});

export async function runRpcEngine(rpcUrl, method, params = [], timeoutMs = 4000) {
  if (!rpcUrl || !method) {
    return { ok: false, source: "local", error: "RPC_NOT_CONFIGURED" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
      signal: controller.signal
    });
    if (!res.ok) return { ok: false, source: "rpc", error: `HTTP_${res.status}` };
    const data = await res.json();
    return { ok: data?.result !== undefined, source: "rpc", result: data?.result ?? null };
  } catch (err) {
    return { ok: false, source: "rpc", error: err?.name === "AbortError" ? "TIMEOUT" : "RPC_ERROR" };
  } finally {
    clearTimeout(timer);
  }
}
