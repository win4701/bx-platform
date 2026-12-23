(() => {
  if (window.__BXS_PORTAL_BSC_V4__) return;
  window.__BXS_PORTAL_BSC_V4__ = true;

  const STYLE_ID = "bxs-portal-bsc-style";
  const STRIP_ATTR = "data-bxs-bsc-metrics";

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

  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.head.append(style);
    }

    style.textContent = `
      /* تثبيت اتجاه الهيدر أفقيًا حتى مع RTL */
      header .bxs-header__bar,
      .bxs-header .bxs-header__bar {
        flex-direction: row !important;
        direction: ltr !important;
      }

      /* إزالة شريط BxScan Portal العلوي */
      .bxs-portal-bar,
      .bxs-portal-strip,
      [data-portal-bar],
      [data-bxs-removed="1"] {
        display: none !important;
      }

      /* إزالة أي حقن قديمة متداخلة */
      .bxs-service-head-icon,
      .bxs-service-go {
        display: none !important;
      }

      /* حاوية إحصاءات BscScan الموحّدة بألوان BxScan */
      .bxs-bsc-metrics {
        max-width: 1120px;
        margin: 12px auto 16px;
        background: #03464F;
        border: 1px solid rgba(23, 184, 196, 0.25);
        border-radius: 10px;
        overflow: hidden;
        direction: ltr;
        text-align: left;
      }

      .bxs-bsc-metric-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-bottom: 1px solid rgba(23, 184, 196, 0.14);
        text-decoration: none;
        color: #E9F7F8;
        min-width: 0;
      }

      .bxs-bsc-metric-row:last-child {
        border-bottom: 0;
      }

      .bxs-bsc-metric-row:hover {
        background: #022C32;
      }

      .bxs-bsc-metric-pair {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        border-bottom: 1px solid rgba(23, 184, 196, 0.14);
      }

      .bxs-bsc-metric-pair:last-child {
        border-bottom: 0;
      }

      .bxs-bsc-metric-pair .bxs-bsc-metric-row {
        border-bottom: 0;
      }

      .bxs-bsc-metric-pair .bxs-bsc-metric-row + .bxs-bsc-metric-row {
        border-left: 1px solid rgba(23, 184, 196, 0.14);
      }

      @media (max-width: 640px) {
        .bxs-bsc-metric-pair {
          grid-template-columns: 1fr;
        }
        .bxs-bsc-metric-pair .bxs-bsc-metric-row + .bxs-bsc-metric-row {
          border-left: 0;
          border-top: 1px solid rgba(23, 184, 196, 0.14);
        }
      }

      .bxs-bsc-metric-ic {
        width: 32px;
        height: 32px;
        border-radius: 999px;
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.35);
        color: #17B8C4;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 32px;
        font-size: 11.5px;
        font-weight: 700;
      }

      .bxs-bsc-metric-body {
        min-width: 0;
        flex: 1;
      }

      .bxs-bsc-metric-k {
        font-size: 10.5px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #9CC5C9;
        margin-bottom: 2px;
      }

      .bxs-bsc-metric-v {
        font-size: 14px;
        font-weight: 700;
        color: #FFFFFF;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .bxs-bsc-metric-v span {
        color: #9CC5C9;
        font-weight: 500;
        font-size: 12px;
      }
    `;
  }

  function isHomePage() {
    const p = location.pathname.replace(/\/+$/, "") || "/";
    return p === "/" || p === "/index.html";
  }

  function dedupeMetricsStrips() {
    const strips = [...document.querySelectorAll(`[${STRIP_ATTR}="1"]`)];
    strips.slice(1).forEach((el) => el.remove());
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

  function autoOpenFromQuery() {
    const openKey = (new URLSearchParams(location.search).get("open") || "").toLowerCase();
    if (!openKey || !ROUTES[openKey]) return;
    const target = ROUTES[openKey];
    if (location.pathname + location.search !== target) {
      location.replace(target);
    }
  }

  let mounting = false;
  async function mountBscMetricsStrip() {
    if (!isHomePage() || mounting) return;
    mounting = true;
    try {
      dedupeMetricsStrips();
      if (document.querySelector(`[${STRIP_ATTR}="1"]`)) return;

      const main = document.querySelector("main") || document.body;
      const searchInput = main.querySelector("input[type='search'], input[placeholder*='Search']");
      const anchor = searchInput?.closest("form, div, section") || main.firstElementChild;
      if (!anchor) return;

      let telemetry = {};
      try {
        const r = await fetch("/api/network/telemetry", { cache: "no-store" });
        if (r.ok) telemetry = await r.json();
      } catch (_) {}

      dedupeMetricsStrips();
      if (document.querySelector(`[${STRIP_ATTR}="1"]`)) return;

      const height = telemetry.height ?? telemetry.blockHeight ?? "—";
      const tps = telemetry.tps ?? "—";
      const validators = telemetry.validators ?? telemetry.activeValidators ?? "—";
      const gas = telemetry.gasPrice ?? "0.05 Gwei";

      const strip = document.createElement("section");
      strip.className = "bxs-bsc-metrics";
      strip.setAttribute(STRIP_ATTR, "1");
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
    } finally {
      mounting = false;
    }
  }

  function boot() {
    autoOpenFromQuery();
    injectStyles();
    removeBxScanPortalBar();
    dedupeMetricsStrips();
    mountBscMetricsStrip();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(dedupeMetricsStrips, 600);
})();
