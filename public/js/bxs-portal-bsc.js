(() => {
  if (window.__BXS_PORTAL_BSC__) return;
  window.__BXS_PORTAL_BSC__ = true;

  const STYLE_ID = "bxs-portal-bsc-style";

  const ROUTE_MAP = [
    { match: /core\s*modules/i, href: "/bx-explorer/explorer.html", icon: "grid" },
    { match: /bridge\s*adapters/i, href: "/bx-bridge/bridge.html", icon: "bridge" },
    { match: /consensus|bx-pos/i, href: "/bx-validator/validator.html", icon: "shield" },
    { match: /wexb\s*engine|iso\s*20022/i, href: "/bx-chain/chain.html", icon: "cpu" },
    { match: /market\s*cap|telemetry|charts/i, href: "/bx-charts/charts.html", icon: "chart" },
    { match: /wallet|transfer/i, href: "/bx-wallet/wallet.html", icon: "wallet" },
    { match: /governance/i, href: "/bx-governance/governance.html", icon: "vote" },
    { match: /identity/i, href: "/bx-identity/identity.html", icon: "id" },
    { match: /launchpad/i, href: "/bx-launchpad/launchpad.html", icon: "rocket" },
    { match: /docs/i, href: "/bx-docs/docs.html", icon: "book" }
  ];

  const ICONS = {
    grid: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    bridge: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17h16"/><path d="M6 17a6 6 0 0 1 12 0"/><path d="M9 17v-3"/><path d="M15 17v-3"/></svg>`,
    shield: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 3v6c0 5-3.2 8.2-7 9-3.8-.8-7-4-7-9V6l7-3z"/></svg>`,
    cpu: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>`,
    chart: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 19h18"/><path d="M6 15l4-5 4 3 5-7"/></svg>`,
    wallet: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12.5h5"/></svg>`,
    vote: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`,
    id: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="10" r="2.5"/><path d="M5 17a4 4 0 0 1 8 0"/><path d="M15 9h4M15 13h4"/></svg>`,
    rocket: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 19l4-1 9-9-3-3-9 9-1 4z"/></svg>`,
    book: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19a2 2 0 0 1 2-2h14"/><path d="M6 4h14v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>`
  };

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      /* أبعاد وتنظيم مستوحى من BscScan بألوان BxScan فقط */
      main, .bxs-main, .container {
        max-width: 1180px;
      }

      /* حذف شريط BxScan Portal العلوي */
      .bxs-portal-bar,
      .bxs-portal-strip,
      [data-portal-bar] {
        display: none !important;
      }

      .bxs-service-link-card {
        position: relative;
        cursor: pointer;
        transition: border-color 0.16s ease, transform 0.16s ease;
      }

      .bxs-service-link-card:hover {
        border-color: #17B8C4 !important;
        transform: translateY(-1px);
      }

      .bxs-service-head-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: #022C32;
        color: #17B8C4;
        border: 1px solid rgba(23, 184, 196, 0.28);
        margin-inline-end: 8px;
        flex: 0 0 auto;
      }

      .bxs-service-go {
        margin-inline-start: auto;
        font-size: 12px;
        font-weight: 700;
        color: #17B8C4;
        text-decoration: none;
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

      .bxs-view-all-link:hover {
        background: #03464F;
        border-color: #17B8C4;
      }
    `;
    document.head.append(style);
  }

  function removeBxScanPortalBar() {
    document.querySelectorAll("div, section, a, button").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer, main > section:nth-child(2)")) return;
      const t = (el.textContent || "").trim();
      if (t === "BxScan Portal" && el.children.length <= 2 && (el.offsetHeight || 0) <= 85) {
        el.remove();
      }
    });
  }

  function wireServiceCards() {
    const cards = document.querySelectorAll(".card, .module-card, .bxs-card, [class*='card'], section > div > div");
    cards.forEach((card) => {
      if (card.closest("header, .bxs-header, .bxs-drawer")) return;
      const text = (card.textContent || "").trim();
      if (!text || text.length > 260) return;

      const hit = ROUTE_MAP.find((r) => r.match.test(text));
      if (!hit) return;

      card.classList.add("bxs-service-link-card");
      if (!card.dataset.bxsHref) {
        card.dataset.bxsHref = hit.href;
        card.addEventListener("click", (e) => {
          if (e.target.closest("a, button, input")) return;
          location.href = hit.href;
        });
      }

      const titleEl = card.querySelector("h1, h2, h3, h4, .title, [class*='title']") || card.firstElementChild;
      if (titleEl && !titleEl.querySelector(".bxs-service-head-icon")) {
        const badge = document.createElement("span");
        badge.className = "bxs-service-head-icon";
        badge.innerHTML = ICONS[hit.icon] || ICONS.grid;
        titleEl.prepend(badge);
      }

      if (!card.querySelector(".bxs-service-go")) {
        const go = document.createElement("a");
        go.className = "bxs-service-go";
        go.href = hit.href;
        go.textContent = "فتح →";
        if (titleEl && titleEl.parentElement) {
          titleEl.style.display = "flex";
          titleEl.style.alignItems = "center";
          titleEl.append(go);
        }
      }
    });
  }

  function wireViewAllLinks() {
    const targets = [
      { re: /عرض جميع الكتل|view all blocks/i, href: "/bx-explorer/explorer.html?tab=blocks" },
      { re: /عرض جميع المعاملات|view all transactions/i, href: "/bx-explorer/explorer.html?tab=txs" }
    ];

    document.querySelectorAll("a, button, div").forEach((el) => {
      if (el.closest("header, .bxs-header, .bxs-drawer")) return;
      const t = (el.textContent || "").trim();
      const found = targets.find((x) => x.re.test(t) && t.length < 45);
      if (!found) return;

      if (el.tagName === "A") {
        el.href = found.href;
        el.classList.add("bxs-view-all-link");
      } else {
        const parent = el.closest("div, section") || el;
        const existingLink = parent.querySelector("a.bxs-view-all-link");
        if (!existingLink) {
          const a = document.createElement("a");
          a.href = found.href;
          a.className = "bxs-view-all-link";
          a.textContent = t;
          el.replaceWith(a);
        }
      }
    });
  }

  function boot() {
    injectStyles();
    removeBxScanPortalBar();
    wireServiceCards();
    wireViewAllLinks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(boot, 500);
})();
