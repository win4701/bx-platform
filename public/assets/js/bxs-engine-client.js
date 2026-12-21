(() => {
  const TOKEN_SVG_MAP = {
    BX: "/assets/tokens/bx.svg",
    EUBX: "/assets/tokens/eubx.svg",
    STR: "/assets/tokens/str.svg",
    USDC: "/assets/tokens/usdc.svg",
    USDT: "/assets/tokens/usdt.svg",
    WEXB: "/assets/tokens/wexb.svg",
    BTC: "/assets/tokens/btc.svg",
    ETH: "/assets/tokens/eth.svg",
    BNB: "/assets/tokens/bnb.svg"
  };

  function upgradeIconsToSvg() {
    document.querySelectorAll("[data-token], .token-badge, .icon-box, .module-icon").forEach((el) => {
      const sym = (el.dataset.token || el.textContent || "").trim().toUpperCase();
      const src = TOKEN_SVG_MAP[sym];
      if (!src) return;
      let img = el.querySelector("img");
      if (!img) {
        img = document.createElement("img");
        img.alt = sym;
        img.loading = "eager";
        img.style.cssText = "width:28px;height:28px;border-radius:50%;object-fit:cover;display:block;";
        el.replaceChildren(img);
      }
      if (!img.src.endsWith(src)) img.src = src;
    });
  }

  async function pollEngines() {
    const statusEl = document.querySelector("#bxsStatusBanner, .status-banner, [data-status-banner]");
    try {
      const [healthRes, overviewRes] = await Promise.all([
        fetch("/api/health/live", { cache: "no-store" }),
        fetch("/api/network/overview", { cache: "no-store" })
      ]);
      if (healthRes.ok && overviewRes.ok) {
        const overview = await overviewRes.json();
        window.__BXS_ENGINE_STATE__ = { online: true, overview, updatedAt: Date.now() };
        if (statusEl) {
          statusEl.textContent = `BXS Engine Live · Block: ${overview.latestBlock ?? "syncing"}`;
          statusEl.dataset.state = "live";
        }
        document.dispatchEvent(new CustomEvent("bxs:engine:ready", { detail: overview }));
        return;
      }
      throw new Error("ENGINE_HTTP_ERROR");
    } catch (_) {
      window.__BXS_ENGINE_STATE__ = { online: false, updatedAt: Date.now() };
      if (statusEl && statusEl.dataset.state !== "live") {
        statusEl.textContent = "Engine Standby · Reconnecting";
      }
    }
  }

  function boot() {
    upgradeIconsToSvg();
    pollEngines();
    setInterval(pollEngines, 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
