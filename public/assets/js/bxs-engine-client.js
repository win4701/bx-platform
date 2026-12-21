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
    link.href = "/css/bxs-layout-sync.css?v=2";
    link.dataset.bxsLayoutSync = "1";
    document.head.appendChild(link);
  }

  function purgeFloatingTokenStrips() {
    const searchBox = document.querySelector(
      ".search-box, .search-wrap, .search-bar, [data-search-box], form[role='search']"
    );

    // 1) إزالة أي حاوية معروفة خارج البحث
    document
      .querySelectorAll(
        ".token-strip, .tokens-bar, .quick-tokens, .token-pills, .chips-row, [data-tokens-bar]"
      )
      .forEach((el) => {
        if (!searchBox || !searchBox.contains(el)) {
          el.dataset.bxsRemovedStrip = "1";
          el.remove();
        }
      });

    // 2) إزالة أي شريط شرائح عملات يظهر بين بانر الحالة وبطاقات Core Modules
    const banner = document.querySelector("#bxsStatusBanner, .status-banner, [data-status-banner]");
    if (banner && banner.parentElement) {
      let sib = banner.nextElementSibling;
      while (sib) {
        const next = sib.nextElementSibling;
        const txt = (sib.textContent || "").toUpperCase();
        const looksLikeCard = sib.querySelector("h1, h2, h3, .card-title, .module-title");
        const hasTokenChips =
          (txt.includes("GAS REF") || txt.includes("EUBX") || txt.includes("STR")) &&
          !looksLikeCard &&
          sib.tagName !== "SCRIPT" &&
          sib.tagName !== "STYLE";
        if (hasTokenChips) {
          sib.dataset.bxsRemovedStrip = "1";
          sib.remove();
        } else if (looksLikeCard) {
          break;
        }
        sib = next;
      }
    }
  }

  function upgradeIconsToSvg() {
    document.querySelectorAll("[data-token], .token-badge, .icon-box, .module-icon").forEach((el) => {
      const sym = (el.dataset.token || "").trim().toUpperCase();
      if (!sym || !TOKEN_SVG_MAP[sym]) return;
      const src = TOKEN_SVG_MAP[sym];
      let img = el.querySelector("img");
      if (!img) {
        img = document.createElement("img");
        img.alt = sym;
        img.loading = "eager";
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

  function observeDom() {
    if (!document.body || document.body.dataset.bxsObserver) return;
    document.body.dataset.bxsObserver = "1";
    const obs = new MutationObserver(() => {
      purgeFloatingTokenStrips();
      upgradeIconsToSvg();
      bindRefreshButton();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function boot() {
    ensureLayoutStylesheet();
    purgeFloatingTokenStrips();
    upgradeIconsToSvg();
    bindRefreshButton();
    observeDom();
    pollEngines(false);
    setInterval(() => pollEngines(false), 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
