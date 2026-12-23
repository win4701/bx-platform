(() => {
  if (window.__BXS_PORTAL_CLEAN__) return;
  window.__BXS_PORTAL_CLEAN__ = true;

  const ROUTES = {
    modules: "/bx-explorer/explorer.html",
    bridge: "/bx-bridge/bridge.html",
    validator: "/bx-validator/validator.html",
    chain: "/bx-chain/chain.html",
    charts: "/bx-charts/charts.html",
    wallet: "/bx-wallet/wallet.html",
    blocks: "/bx-explorer/explorer.html?tab=blocks",
    txs: "/bx-explorer/explorer.html?tab=txs"
  };

  const CARD_ROUTES = [
    { re: /\bcore\s*modules\b/i, href: ROUTES.modules },
    { re: /\bbridge\s*adapters\b/i, href: ROUTES.bridge },
    { re: /\bconsensus\b|\bbx-pos\b/i, href: ROUTES.validator },
    { re: /\bwexb\s*engine\b|\biso\s*20022\b/i, href: ROUTES.chain },
    { re: /\bmarket\s*capitalization\b|\bcharts\b/i, href: ROUTES.charts },
    { re: /\bwallet\b|\btransfer\b/i, href: ROUTES.wallet }
  ];

  function injectCleanCss() {
    if (document.getElementById("bxs-portal-clean-css")) return;
    const style = document.createElement("style");
    style.id = "bxs-portal-clean-css";
    style.textContent = `
      .bxs-bsc-metrics,
      [data-bxs-bsc-metrics],
      .bxs-service-head-icon,
      .bxs-service-go,
      .bxs-portal-bar,
      .bxs-portal-strip,
      [data-portal-bar] {
        display: none !important;
      }

      header .bxs-header__bar,
      .bxs-header .bxs-header__bar {
        flex-direction: row !important;
        direction: ltr !important;
      }
    `;
    document.head.append(style);
  }

  function removeStrayMetricsAndPortalBar() {
    document.querySelectorAll(".bxs-bsc-metrics, [data-bxs-bsc-metrics]").forEach((el) => el.remove());

    document.querySelectorAll("div, section, a, button").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer")) return;
      const t = (el.textContent || "").trim();
      if (t === "BxScan Portal" && el.children.length <= 3 && (el.offsetHeight || 0) <= 100) {
        el.remove();
      }
    });
  }

  function wireDirectNavigation() {
    document.querySelectorAll(".card, .module-card, .bxs-card, [class*='card'], section > div > div").forEach((card) => {
      if (card.closest("header, .bxs-header, .bxs-drawer")) return;
      const text = (card.textContent || "").trim();
      if (!text || text.length > 260) return;

      const hit = CARD_ROUTES.find((r) => r.re.test(text));
      if (!hit || card.dataset.bxsNavBound === "1") return;

      card.dataset.bxsNavBound = "1";
      card.style.cursor = "pointer";
      card.addEventListener("click", (e) => {
        if (e.target.closest("a, button, input, select, textarea")) return;
        location.href = hit.href;
      });
    });

    const viewAll = [
      { re: /عرض جميع الكتل|view all blocks/i, href: ROUTES.blocks },
      { re: /عرض جميع المعاملات|view all transactions/i, href: ROUTES.txs }
    ];

    document.querySelectorAll("a, button, div").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer")) return;
      const t = (el.textContent || "").trim();
      const match = viewAll.find((item) => item.re.test(t) && t.length < 45);
      if (!match) return;

      if (el.tagName === "A") {
        el.href = match.href;
      } else if (!el.dataset.bxsNavBound) {
        el.dataset.bxsNavBound = "1";
        el.style.cursor = "pointer";
        el.addEventListener("click", () => {
          location.href = match.href;
        });
      }
    });
  }

  function autoOpen() {
    const key = (new URLSearchParams(location.search).get("open") || "").toLowerCase();
    if (key && ROUTES[key] && location.pathname + location.search !== ROUTES[key]) {
      location.replace(ROUTES[key]);
    }
  }

  function boot() {
    autoOpen();
    injectCleanCss();
    removeStrayMetricsAndPortalBar();
    wireDirectNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(removeStrayMetricsAndPortalBar, 500);
})();
