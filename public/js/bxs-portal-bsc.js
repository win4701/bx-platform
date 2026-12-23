(() => {
  if (window.__BXS_PORTAL_BSC_V2__) return;
  window.__BXS_PORTAL_BSC_V2__ = true;

  const STYLE_ID = "bxs-portal-bsc-style";

  const ROUTE_MAP = [
    { match: /\bcore\s*modules\b/i, href: "/bx-explorer/explorer.html" },
    { match: /\bbridge\s*adapters\b/i, href: "/bx-bridge/bridge.html" },
    { match: /\bconsensus\b|\bbx-pos\b/i, href: "/bx-validator/validator.html" },
    { match: /\bwexb\s*engine\b|\biso\s*20022\b/i, href: "/bx-chain/chain.html" },
    { match: /\bmarket\s*capitalization\b|\bcharts\b/i, href: "/bx-charts/charts.html" },
    { match: /\bwallet\b|\btransfer\b/i, href: "/bx-wallet/wallet.html" },
    { match: /\bgovernance\b/i, href: "/bx-governance/governance.html" },
    { match: /\bidentity\b/i, href: "/bx-identity/identity.html" },
    { match: /\blaunchpad\b/i, href: "/bx-launchpad/launchpad.html" },
    { match: /\bdocs\b/i, href: "/bx-docs/docs.html" }
  ];

  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.head.append(style);
    }
    style.textContent = `
      /* إزالة شريط BxScan Portal العلوي بالكامل */
      .bxs-portal-bar,
      .bxs-portal-strip,
      [data-portal-bar],
      [data-bxs-removed="1"] {
        display: none !important;
      }

      /* تنظيف أي أيقونات/روابط مكررة حقنتها النسخة السابقة */
      .bxs-service-head-icon {
        display: none !important;
      }

      .bxs-service-link-card {
        position: relative;
        cursor: pointer;
        border-color: rgba(23, 184, 196, 0.24);
        transition: border-color 0.16s ease, background-color 0.16s ease;
      }

      .bxs-service-link-card:hover {
        border-color: #17B8C4 !important;
      }

      .bxs-service-go {
        display: inline-flex !important;
        align-items: center;
        gap: 4px;
        white-space: nowrap !important;
        flex: 0 0 auto;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1.2;
        color: #17B8C4 !important;
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.35);
        text-decoration: none !important;
        margin-inline-start: auto;
      }

      .bxs-service-go:hover {
        background: #17B8C4;
        color: #022C32 !important;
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

  function cleanupOldInjections() {
    document.querySelectorAll(".bxs-service-head-icon").forEach((n) => n.remove());
  }

  function wireServiceCards() {
    cleanupOldInjections();
    const seenCards = new Set();

    const candidates = [...document.querySelectorAll(".card, .module-card, .bxs-card, [class*='card'], section > div > div")];
    for (const card of candidates) {
      if (card.closest("header, .bxs-header, .bxs-drawer")) continue;
      if ([...seenCards].some((prev) => prev.contains(card) || card.contains(prev))) continue;

      const text = (card.textContent || "").trim();
      if (!text || text.length > 260) continue;

      const hit = ROUTE_MAP.find((r) => r.match.test(text));
      if (!hit) continue;

      seenCards.add(card);
      card.classList.add("bxs-service-link-card");
      card.dataset.bxsHref = hit.href;

      if (!card.dataset.bxsBound) {
        card.dataset.bxsBound = "1";
        card.addEventListener("click", (e) => {
          if (e.target.closest("a, button, input")) return;
          location.href = card.dataset.bxsHref || hit.href;
        });
      }

      const extras = [...card.querySelectorAll(".bxs-service-go")];
      extras.slice(1).forEach((el) => el.remove());

      let go = extras[0];
      if (!go) {
        go = document.createElement("a");
        go.className = "bxs-service-go";
        go.href = hit.href;
        go.textContent = "فتح →";

        // ضع الشارة في صف العنوان أو أسفل الكارت دون كسر الأيقونات
        const badgeTarget =
          card.querySelector(".badge, .status, [class*='badge'], [class*='status']")?.parentElement ||
          card.querySelector("h1, h2, h3, h4, .title, [class*='title']")?.parentElement ||
          card;

        if (badgeTarget === card) {
          go.style.marginTop = "8px";
          card.append(go);
        } else {
          badgeTarget.style.display = "flex";
          badgeTarget.style.alignItems = "center";
          badgeTarget.style.gap = "8px";
          badgeTarget.style.flexWrap = "nowrap";
          badgeTarget.append(go);
        }
      } else {
        go.href = hit.href;
      }
    }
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
      } else if (!el.querySelector("a.bxs-view-all-link")) {
        const a = document.createElement("a");
        a.href = found.href;
        a.className = "bxs-view-all-link";
        a.textContent = t;
        el.replaceWith(a);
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
  setTimeout(boot, 400);
  setTimeout(boot, 1200);
})();
