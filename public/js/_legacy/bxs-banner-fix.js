(() => {
  const V = "20261222-banner-fix1";

  function getRouteBannerMeta() {
    const p = location.pathname.toLowerCase();
    const routes = [
      { re: /explorer/,   title: "BX Explorer",   tag: "Blocks & Txns",  href: "/bx-explorer/explorer.html" },
      { re: /wallet/,     title: "BX Wallet",     tag: "Self-Custody",   href: "/bx-wallet/wallet.html" },
      { re: /validator/,  title: "BX Validator",  tag: "PoS Consensus",  href: "/bx-validator/validator.html" },
      { re: /chain/,      title: "BX Chain",      tag: "Tokenomics",     href: "/bx-chain/chain.html" },
      { re: /bridge/,     title: "BX Bridge",     tag: "21 Adapters",    href: "/bx-bridge/bridge.html" },
      { re: /governance/, title: "BX Governance", tag: "DAO Quorum",     href: "/bx-governance/governance.html" },
      { re: /charts/,     title: "BX Charts",     tag: "GoCharting",     href: "/bx-charts/charts.html" }
    ];
    return routes.find((r) => r.re.test(p)) || {
      title: "BXS Mainnet",
      tag: "Unified Portal",
      href: "/bx-charts/charts.html"
    };
  }

  function normalizeHeaderSideBySide() {
    const header = document.querySelector("header, .bxs-header");
    if (!header) return;

    header.classList.add("bxs-header--bloxio-fit");
    const brand = header.querySelector(".bxs-brand, a[href='/index.html'], a[href='/']");
    if (brand) brand.classList.add("bxs-brand--side");
  }

  function removePortalCardAndMountBannerFix(root = document) {
    // حذف كارد Portal الموجود تحت الهيدر
    root.querySelectorAll(".bxs-unified-banner, .bxs-banner-full, .bxs-pinned-banner").forEach((el) => {
      if (el.dataset.bxsBannerFix === "1") return;
      if (/bxscan\s*portal|bx\s*portal/i.test(el.textContent || "")) {
        el.remove();
      }
    });

    if (document.querySelector('[data-bxs-banner-fix="1"]')) return;

    const meta = getRouteBannerMeta();
    const header = document.querySelector("header, .bxs-header");
    const fix = document.createElement("div");
    fix.className = "bxs-banner-fix";
    fix.dataset.bxsBannerFix = "1";
    fix.innerHTML =
      `<span class="bxs-banner-fix__title">${meta.title}</span>` +
      `<span class="bxs-banner-fix__sep">·</span>` +
      `<span class="bxs-banner-fix__tag">${meta.tag}</span>` +
      `<span class="bxs-banner-fix__live" data-bxs-fix-live>Live</span>`;

    if (header && header.parentNode) {
      header.insertAdjacentElement("afterend", fix);
    } else {
      document.body.prepend(fix);
    }
  }

  function syncLive() {
    const el = document.querySelector("[data-bxs-fix-live]");
    const blk = window.__BXS_TELEMETRY__?.blocks?.latest;
    if (el && blk) el.textContent = `#${blk}`;
  }

  function applyAll(root = document) {
    normalizeHeaderSideBySide();
    removePortalCardAndMountBannerFix(root);
    syncLive();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => applyAll(document), { once: true });
  } else {
    applyAll(document);
  }

  window.addEventListener("bxs:telemetry", syncLive);

  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "childList" && m.addedNodes.length) {
        applyAll(document);
        break;
      }
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
