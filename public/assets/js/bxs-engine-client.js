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

  const HEALTH_ENDPOINTS = ["/api/health/live", "/api/health", "/health"];
  const OVERVIEW_ENDPOINTS = ["/api/network/overview", "/api/blocks/latest"];

  function ensureLayoutStylesheet() {
    if (document.querySelector('link[data-bxs-layout-sync]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/bxs-layout-sync.css";
    link.dataset.bxsLayoutSync = "1";
    document.head.appendChild(link);
  }

  function relocateTokensIntoSearch() {
    const searchBox = document.querySelector(
      ".search-box, .search-wrap, .search-bar, [data-search-box], form[role='search']"
    );
    const strips = document.querySelectorAll(
      ".token-strip, .tokens-bar, .quick-tokens, [data-tokens-bar]"
    );

    strips.forEach((strip) => {
      if (!searchBox) {
        strip.remove();
        return;
      }
      if (searchBox.contains(strip)) return;

      let slot = searchBox.querySelector("[data-search-tokens]");
      if (!slot) {
        slot = document.createElement("div");
        slot.dataset.searchTokens = "1";
        searchBox.appendChild(slot);
      }
      strip.remove();
      slot.appendChild(strip);
    });
  }

  function upgradeIconsToSvg() {
    document.querySelectorAll("[data-token], .token-badge, .icon-box, .module-icon").forEach((el) => {
      const outsideStrip = el.closest(".token-strip, .tokens-bar, .quick-tokens, [data-tokens-bar]");
      const insideSearch = el.closest("[data-search-box], .search-box, .search-wrap, .search-bar, form[role='search']");
      if (outsideStrip && !insideSearch) {
        el.remove();
        return;
      }

      const sym = (el.dataset.token || el.textContent || "").trim().toUpperCase();
      const src = TOKEN_SVG_MAP[sym];
      if (!src) return;

      let img = el.querySelector("img");
      if (!img) {
        img = document.createElement("img");
        img.alt = sym;
        img.loading = "eager";
        img.className = "bxs-token-svg";
        img.style.cssText = "width:24px;height:24px;border-radius:50%;object-fit:cover;display:block;";
        el.replaceChildren(img);
      }
      if (!img.getAttribute("src")?.endsWith(src)) img.src = src;
    });
  }

  async function fetchFirstOk(urls) {
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          return { url, data };
        }
      } catch (_) {}
    }
    return null;
  }

  async function pollEngines(manual = false) {
    const banner = document.querySelector("#bxsStatusBanner, .status-banner, [data-status-banner]");
    const textNode = banner?.querySelector(".status-text, [data-status-text]") || banner;

    if (manual && textNode) textNode.textContent = "جاري التحقق من المحرك...";

    const [health, overview] = await Promise.all([
      fetchFirstOk(HEALTH_ENDPOINTS),
      fetchFirstOk(OVERVIEW_ENDPOINTS)
    ]);

    if (health || overview) {
      const payload = overview?.data || health?.data || {};
      window.__BXS_ENGINE_STATE__ = {
        online: true,
        healthUrl: health?.url || null,
        overviewUrl: overview?.url || null,
        payload,
        updatedAt: Date.now()
      };
      if (banner) banner.dataset.state = "live";
      if (textNode) {
        const block = payload.latestBlock ?? payload.blockNumber ?? "live";
        textNode.textContent = `BXS Engine متصل · Block: ${block}`;
      }
      document.dispatchEvent(new CustomEvent("bxs:engine:ready", { detail: payload }));
      return;
    }

    window.__BXS_ENGINE_STATE__ = { online: false, updatedAt: Date.now() };
    if (banner) banner.dataset.state = "standby";
    if (textNode && manual) textNode.textContent = "المحرك في وضع الانتظار — أعد المحاولة";
  }

  function bindRefreshButton() {
    document.querySelectorAll("button, [role='button']").forEach((btn) => {
      if (btn.dataset.bxsRefreshBound) return;
      if (btn.textContent.trim() === "تحديث") {
        btn.dataset.bxsRefreshBound = "1";
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          pollEngines(true);
        });
      }
    });
  }

  function boot() {
    ensureLayoutStylesheet();
    relocateTokensIntoSearch();
    upgradeIconsToSvg();
    bindRefreshButton();
    pollEngines(false);
    setInterval(() => pollEngines(false), 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
