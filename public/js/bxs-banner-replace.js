(() => {
  const V = "20261222-banner-replace1";

  function getPageMeta() {
    const p = location.pathname.toLowerCase();
    const map = [
      { re: /explorer/,   title: "BX Explorer",   sub: "Blocks & Txns",  href: "/bx-explorer/explorer.html",   icon: "grid-pulse.svg" },
      { re: /wallet/,     title: "BX Wallet",     sub: "Self-Custody",   href: "/bx-wallet/wallet.html",     icon: "shield-check.svg" },
      { re: /validator/,  title: "BX Validator",  sub: "PoS Consensus",  href: "/bx-validator/validator.html", icon: "node-ring.svg" },
      { re: /chain/,      title: "BX Chain",      sub: "Tokenomics",     href: "/bx-chain/chain.html",       icon: "node-ring.svg" },
      { re: /bridge/,     title: "BX Bridge",     sub: "21 Adapters",    href: "/bx-bridge/bridge.html",     icon: "spark-beam.svg" },
      { re: /governance/, title: "BX Governance", sub: "DAO Quorum",     href: "/bx-governance/governance.html", icon: "shield-check.svg" },
      { re: /charts/,     title: "BX Charts",     sub: "Live Analytics", href: "/bx-charts/charts.html",     icon: "grid-pulse.svg" }
    ];
    return map.find((m) => m.re.test(p)) || {
      title: "BxScan Portal",
      sub: "BXS Mainnet",
      href: "/bx-explorer/explorer.html",
      icon: "node-ring.svg"
    };
  }

  function replaceDuplicateBanners() {
    const meta = getPageMeta();

    // حذف البانرات القديمة والمكررة (باستثناء لافتة الخطأ إن وُجدت)
    document.querySelectorAll(
      ".bxs-pinned-banner, .bxs-service-photo-banner, .hero-banner, .promo-banner, .announcement-banner"
    ).forEach((el) => {
      if (/HTTP\s*404|انقطع الاتصال بالخدمة/i.test(el.textContent || "")) return;
      el.remove();
    });

    const header = document.querySelector("header, .site-header, .topbar, .navbar, .bxs-header");
    const banner = document.createElement("section");
    banner.className = "bxs-unified-banner";
    banner.setAttribute("aria-label", "BXS Unified Banner");
    banner.innerHTML = `
      <div class="bxs-unified-banner__brand">
        <img class="bxs-unified-banner__logo" src="/assets/icons/logo.png?v=${V}" alt="BXS" onerror="this.src='/assets/icons/${meta.icon}?v=${V}';" />
        <div class="bxs-unified-banner__text">
          <span class="bxs-unified-banner__title">${meta.title}</span>
          <span class="bxs-unified-banner__sub">${meta.sub}</span>
        </div>
      </div>
      <div class="bxs-unified-banner__actions">
        <span class="bxs-unified-banner__live" data-bxs-unified-live>Live</span>
        <a class="bxs-unified-banner__cta" href="${meta.href}">Open</a>
      </div>
    `;

    if (header && header.parentNode) {
      header.insertAdjacentElement("afterend", banner);
    } else {
      document.body.prepend(banner);
    }
  }

  function syncLiveBlock() {
    const badge = document.querySelector("[data-bxs-unified-live]");
    const t = window.__BXS_TELEMETRY__;
    if (badge && t?.blocks?.latest) {
      badge.textContent = `#${t.blocks.latest}`;
    }
  }

  function boot() {
    replaceDuplicateBanners();
    syncLiveBlock();
    window.addEventListener("bxs:telemetry", syncLiveBlock);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
