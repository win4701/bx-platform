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

  function relocateTokensIntoSearch() {
    const searchBox = document.querySelector(
      ".search-box, .search-wrap, .search-bar, [data-search-box], form[role='search']"
    );
    const tokenStrips = document.querySelectorAll(
      ".token-strip, .tokens-bar, .quick-tokens, [data-tokens-bar]"
    );

    tokenStrips.forEach((strip) => {
      if (searchBox && !searchBox.contains(strip)) {
        // حذف الشريط من مكانه الخارجي وإدخاله داخل حاوية البحث فقط
        strip.remove();
        let innerSlot = searchBox.querySelector("[data-search-tokens]");
        if (!innerSlot) {
          innerSlot = document.createElement("div");
          innerSlot.dataset.searchTokens = "1";
          innerSlot.style.cssText =
            "display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;";
          searchBox.appendChild(innerSlot);
        }
        innerSlot.appendChild(strip);
        strip.style.cssText =
          "display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0;padding:0;background:transparent;border:0;";
      } else if (!searchBox) {
        // إذا لم توجد حاوية بحث في الصفحة، احذف الشريط الخارجي حتى لا يظهر في غير مكانه
        strip.remove();
      }
    });
  }

  function upgradeIconsToSvg() {
    document.querySelectorAll("[data-token], .token-badge, .icon-box, .module-icon").forEach((el) => {
      if (el.closest(".token-strip, .tokens-bar, [data-tokens-bar]") && !el.closest("[data-search-box], .search-box, .search-wrap")) {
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
        img.style.cssText = "width:24px;height:24px;border-radius:50%;object-fit:cover;display:block;";
        el.replaceChildren(img);
      }
      if (!img.src.endsWith(src)) img.src = src;
    });
  }

  async function fetchFirstOk(urls) {
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) return { url, data: await res.json().catch(() => ({})) };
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
    relocateTokensIntoSearch();
    upgradeIconsToSvg();
    bindRefreshButton();
    pollEngines(false);
    setInterval(pollEngines, 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
