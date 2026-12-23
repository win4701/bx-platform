(() => {
  if (window.__BXS_PORTAL_BSC_V3__) return;
  window.__BXS_PORTAL_BSC_V3__ = true;

  const STYLE_ID = "bxs-portal-bsc-style";

  const ROUTES = {
    modules: "/bx-explorer/explorer.html",
    bridge: "/bx-bridge/bridge.html",
    validator: "/bx-validator/validator.html",
    chain: "/bx-chain/chain.html",
    charts: "/bx-charts/charts.html",
    wallet: "/bx-wallet/wallet.html",
    governance: "/bx-governance/governance.html",
    identity: "/bx-identity/identity.html",
    launchpad: "/bx-launchpad/launchpad.html",
    docs: "/bx-docs/docs.html",
    blocks: "/bx-explorer/explorer.html?tab=blocks",
    txs: "/bx-explorer/explorer.html?tab=txs"
  };

  const ROUTE_MATCHERS = [
    { re: /\bcore\s*modules\b/i, href: ROUTES.modules },
    { re: /\bbridge\s*adapters\b/i, href: ROUTES.bridge },
    { re: /\bconsensus\b|\bbx-pos\b/i, href: ROUTES.validator },
    { re: /\bwexb\s*engine\b|\biso\s*20022\b/i, href: ROUTES.chain },
    { re: /\bmarket\s*capitalization\b|\bcharts\b/i, href: ROUTES.charts },
    { re: /\bwallet\b|\btransfer\b/i, href: ROUTES.wallet },
    { re: /\bgovernance\b/i, href: ROUTES.governance },
    { re: /\bidentity\b/i, href: ROUTES.identity },
    { re: /\blaunchpad\b/i, href: ROUTES.launchpad },
    { re: /\bdocs\b/i, href: ROUTES.docs }
  ];

  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.head.append(style);
    }

    style.textContent = `
      /* إزالة شريط BxScan Portal العلوي نهائياً */
      .bxs-portal-bar,
      .bxs-portal-strip,
      [data-portal-bar],
      [data-bxs-removed="1"] {
        display: none !important;
      }

      /* تنظيف أي حقن سابقة تسبب تداخل */
      .bxs-service-head-icon,
      .bxs-service-go {
        display: none !important;
      }

      /* مقاسات وأبعاد مستوحاة من BscScan بألوان BxScan فقط */
      .bxs-bsc-metrics {
        max-width: 1140px;
        margin: 14px auto 18px;
        background: #03464F;
        border: 1px solid rgba(23, 184, 196, 0.24);
        border-radius: 12px;
        overflow: hidden;
      }

      .bxs-bsc-metric-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        border-bottom: 1px solid rgba(23, 184, 196, 0.14);
        text-decoration: none;
        color: #E9F7F8;
      }

      .bxs-bsc-metric-row:last-child {
        border-bottom: 0;
      }

      .bxs-bsc-metric-row:hover {
        background: rgba(2, 44, 50, 0.45);
      }

      .bxs-bsc-metric-pair {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        border-bottom: 1px solid rgba(23, 184, 196, 0.14);
      }

      .bxs-bsc-metric-pair .bxs-bsc-metric-row {
        border-bottom: 0;
      }

      .bxs-bsc-metric-pair .bxs-bsc-metric-row + .bxs-bsc-metric-row {
        border-inline-start: 1px solid rgba(23, 184, 196, 0.14);
      }

      @media (max-width: 640px) {
        .bxs-bsc-metric-pair {
          grid-template-columns: 1fr;
        }
        .bxs-bsc-metric-pair .bxs-bsc-metric-row + .bxs-bsc-metric-row {
          border-inline-start: 0;
          border-top: 1px solid rgba(23, 184, 196, 0.14);
        }
      }

      .bxs-bsc-metric-ic {
        width: 34px;
        height: 34px;
        border-radius: 999px;
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.35);
        color: #17B8C4;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
        font-size: 12px;
        font-weight: 700;
      }

      .bxs-bsc-metric-body {
        min-width: 0;
        flex: 1;
      }

      .bxs-bsc-metric-k {
        font-size: 11px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #9CC5C9;
        margin-bottom: 2px;
      }

      .bxs-bsc-metric-v {
        font-size: 15px;
        font-weight: 700;
        color: #FFFFFF;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .bxs-bsc-metric-v span {
        color: #9CC5C9;
        font-weight: 500;
        font-size: 12.5px;
      }

      .bxs-view-all-link {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 11px 14px;
        border-radius: 8px;
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.25);
        color: #17B8C4 !important;
        font-weight: 700;
        font-size: 13px;
        text-decoration: none !important;
      }
    `;
  }

  function removeBxScanPortalBar() {
    document.querySelectorAll("div, section, a, button").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer")) return;
      const t = (el.textContent || "").trim();
      if (t === "BxScan Portal" && el.children.length <= 3 && (el.offsetHeight || 0) <= 100) {
        el.dataset.bxsRemoved = "1";
        el.remove();
      }
    });
  }

  function cleanupLegacyInjections() {
    document.querySelectorAll(".bxs-service-head-icon, .bxs-service-go").forEach((n) => n.remove());
  }

  function autoOpenFromQuery() {
    const params = new URLSearchParams(location.search);
    const openKey = (params.get("open") || "").toLowerCase();
    if (!openKey || !ROUTES[openKey]) return;
    const target = ROUTES[openKey];
    if (location.pathname + location.search !== target) {
      location.replace(target);
    }
  }

  function wireDirectLinks() {
    const cards = [...document.querySelectorAll(".card, .module-card, .bxs-card, [class*='card'], section > div > div")];
    for (const card of cards) {
      if (card.closest("header, .bxs-header, .bxs-drawer")) continue;
      const txt = (card.textContent || "").trim();
      if (!txt || txt.length > 260) continue;
      const hit = ROUTE_MATCHERS.find((m) => m.re.test(txt));
      if (!hit) continue;

      card.style.cursor = "pointer";
      card.dataset.bxsHref = hit.href;
      if (!card.dataset.bxsDirectBound) {
        card.dataset.bxsDirectBound = "1";
        card.addEventListener("click", (e) => {
          if (e.target.closest("a, button, input")) return;
          location.href = card.dataset.bxsHref || hit.href;
        });
      }
    }

    const targets = [
      { re: /عرض جميع الكتل|view all blocks/i, href: ROUTES.blocks },
      { re: /عرض جميع المعاملات|view all transactions/i, href: ROUTES.txs }
    ];
    document.querySelectorAll("a, button, div").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer")) return;
      const t = (el.textContent || "").trim();
      const found = targets.find((x) => x.re.test(t) && t.length < 45);
      if (!found) return;
      if (el.tagName === "A") {
        el.href = found.href;
        el.classList.add("bxs-view-all-link");
      } else if (!el.querySelector("a.bxs-view-all-link")) {
        const a = document.createElement("a");
        a.href = found.href;
        a.className = "bxs-view-all-link";
        a.textContent = t;
        el.replaceWith(a);
      }
    });
  }

  async function mountBscMetricsStrip() {
    const main = document.querySelector("main") || document.body;
    if (main.querySelector("[data-bxs-bsc-metrics='1']")) return;

    const searchInput = main.querySelector("input[type='search'], input[placeholder*='Search']");
    const anchor = searchInput?.closest("form, div, section") || main.firstElementChild;
    if (!anchor) return;

    let telemetry = {};
    try {
      const r = await fetch("/api/network/telemetry", { cache: "no-store" });
      if (r.ok) telemetry = await r.json();
    } catch (_) {}

    const height = telemetry.height ?? telemetry.blockHeight ?? "—";
    const tps = telemetry.tps ?? "—";
    const validators = telemetry.validators ?? telemetry.activeValidators ?? "—";
    const gas = telemetry.gasPrice ?? "0.05 Gwei";

    const strip = document.createElement("section");
    strip.className = "bxs-bsc-metrics";
    strip.dataset.bxsBscMetrics = "1";
    strip.innerHTML = `
      <a class="bxs-bsc-metric-row" href="${ROUTES.modules}">
        <span class="bxs-bsc-metric-ic">10</span>
        <div class="bxs-bsc-metric-body">
          <div class="bxs-bsc-metric-k">Core Modules</div>
          <div class="bxs-bsc-metric-v">Unified Explorer <span>(Direct Open)</span></div>
        </div>
      </a>
      <a class="bxs-bsc-metric-row" href="${ROUTES.bridge}">
        <span class="bxs-bsc-metric-ic">21</span>
        <div class="bxs-bsc-metric-body">
          <div class="bxs-bsc-metric-k">Bridge Adapters</div>
          <div class="bxs-bsc-metric-v">Cross-Chain Live <span>(BXS Bridge)</span></div>
        </div>
      </a>
      <div class="bxs-bsc-metric-pair">
        <a class="bxs-bsc-metric-row" href="${ROUTES.txs}">
          <span class="bxs-bsc-metric-ic">Tx</span>
          <div class="bxs-bsc-metric-body">
            <div class="bxs-bsc-metric-k">Transactions</div>
            <div class="bxs-bsc-metric-v">Live <span>(${tps} TPS)</span></div>
          </div>
        </a>
        <a class="bxs-bsc-metric-row" href="${ROUTES.chain}">
          <span class="bxs-bsc-metric-ic">G</span>
          <div class="bxs-bsc-metric-body">
            <div class="bxs-bsc-metric-k">Med Gas Price</div>
            <div class="bxs-bsc-metric-v">${gas}</div>
          </div>
        </a>
      </div>
      <div class="bxs-bsc-metric-pair">
        <a class="bxs-bsc-metric-row" href="${ROUTES.blocks}">
          <span class="bxs-bsc-metric-ic">Bk</span>
          <div class="bxs-bsc-metric-body">
            <div class="bxs-bsc-metric-k">Latest Block</div>
            <div class="bxs-bsc-metric-v">#${height}</div>
          </div>
        </a>
        <a class="bxs-bsc-metric-row" href="${ROUTES.validator}">
          <span class="bxs-bsc-metric-ic">V</span>
          <div class="bxs-bsc-metric-body">
            <div class="bxs-bsc-metric-k">Validators</div>
            <div class="bxs-bsc-metric-v">${validators} <span>(BX-POS)</span></div>
          </div>
        </a>
      </div>
    `;

    anchor.insertAdjacentElement("afterend", strip);
  }

  function boot() {
    autoOpenFromQuery();
    injectStyles();
    cleanupLegacyInjections();
    removeBxScanPortalBar();
    wireDirectLinks();
    mountBscMetricsStrip();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(boot, 500);
})();
