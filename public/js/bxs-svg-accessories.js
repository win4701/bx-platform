(() => {
  const V = "20261222-acc-banner1";

  const PAGE_MAP = [
    { match: /explorer/,   title: "BX Explorer",   tag: "Blocks & Txns",    icon: "grid-pulse",   href: "/bx-explorer/explorer.html" },
    { match: /wallet/,     title: "BX Wallet",     tag: "Self-Custody",     icon: "shield-check", href: "/bx-wallet/wallet.html" },
    { match: /validator/,  title: "BX Validator",  tag: "PoS Consensus",    icon: "node-ring",    href: "/bx-validator/validator.html" },
    { match: /chain/,      title: "BX Chain",      tag: "Tokenomics",       icon: "node-ring",    href: "/bx-chain/chain.html" },
    { match: /bridge/,     title: "BX Bridge",     tag: "21 Adapters",      icon: "spark-beam",   href: "/bx-bridge/bridge.html" },
    { match: /governance/, title: "BX Governance", tag: "DAO Quorum",       icon: "shield-check", href: "/bx-governance/governance.html" },
    { match: /launchpad/,  title: "BX Launchpad",  tag: "Deployments",      icon: "spark-beam",   href: "/bx-launchpad/launchpad.html" },
    { match: /identity/,   title: "BX Identity",   tag: "Verified ID",      icon: "shield-check", href: "/bx-identity/identity.html" },
    { match: /deploy/,     title: "BX Deploy",     tag: "Contracts",        icon: "grid-pulse",   href: "/bx-deploy/deploy.html" },
    { match: /docs/,       title: "BX Docs",       tag: "Specifications",   icon: "grid-pulse",   href: "/bx-docs/docs.html" }
  ];

  function iconSrc(name) {
    const safe = ["grid-pulse", "node-ring", "shield-check", "spark-beam"].includes(name)
      ? name
      : "grid-pulse";
    return `/assets/icons/${safe}.svg?v=${V}`;
  }

  function resolvePageMeta() {
    const p = location.pathname.toLowerCase();
    return PAGE_MAP.find((item) => item.match.test(p)) || {
      title: "BxScan Portal",
      tag: "BXS Mainnet",
      icon: "node-ring",
      href: "/bx-explorer/explorer.html"
    };
  }

  function mountPinnedBanner() {
    const meta = resolvePageMeta();
    const existing = document.querySelectorAll(".bxs-pinned-banner");
    existing.forEach((el, idx) => { if (idx > 0) el.remove(); });

    let banner = existing[0];
    if (!banner) {
      banner = document.createElement("div");
      banner.className = "bxs-pinned-banner";
      banner.setAttribute("role", "region");
      banner.setAttribute("aria-label", "BXS Network Status Banner");
      banner.innerHTML = `
        <div class="bxs-pinned-banner__left">
          <img class="bxs-pinned-banner__icon" src="${iconSrc(meta.icon)}" alt="" />
          <span class="bxs-pinned-banner__title">${meta.title}</span>
          <span class="bxs-pinned-banner__tag">${meta.tag}</span>
        </div>
        <div class="bxs-pinned-banner__right">
          <span class="bxs-pinned-banner__live" data-bxs-banner-telemetry>Live</span>
          <a class="bxs-pinned-banner__cta" href="${meta.href}">Open</a>
        </div>
      `;

      const header = document.querySelector("header, .site-header, .topbar, .navbar, .bxs-header");
      if (header && header.parentNode) {
        header.insertAdjacentElement("afterend", banner);
      } else {
        document.body.prepend(banner);
      }
    }

    // إخفاء أي لافتة 404 قديمة إذا كانت موجودة
    document.querySelectorAll("*").forEach((el) => {
      if (el.children.length > 0 || el.closest(".bxs-pinned-banner")) return;
      if (/HTTP\s*404|قطع الاتصال بالخدمة/i.test(el.textContent || "")) {
        const box = el.closest(".banner, .alert, .status-banner, div") || el;
        box.style.display = "none";
      }
    });
  }

  function hydrateSvgAccessories(root = document) {
    const slots = root.querySelectorAll("[data-bxs-svg], [data-bxs-accessory], .bxs-svg-slot");
    slots.forEach((el, i) => {
      if (el.dataset.bxsSvgReady === "1") return;
      const requested = (el.dataset.bxsSvg || el.dataset.bxsAccessory || "").trim().toLowerCase();
      const fallbackList = ["grid-pulse", "node-ring", "shield-check", "spark-beam"];
      const name = requested || fallbackList[i % fallbackList.length];

      el.dataset.bxsSvgReady = "1";
      el.classList.add("bxs-svg-accessory-wrap");
      el.innerHTML = `<img class="bxs-svg-accessory-img" src="${iconSrc(name)}" alt="${name}" loading="lazy" />`;
    });

    // إضافة شارة SVG خفيفة لعناوين الأقسام الخالية من أيقونة
    const meta = resolvePageMeta();
    root.querySelectorAll("h2, h3").forEach((h) => {
      if (h.dataset.bxsHeadingSvg === "1" || h.querySelector("img, svg")) return;
      if (h.closest(".bxs-drawer, .bxs-search-results")) return;
      const txt = (h.textContent || "").trim();
      if (!txt || txt.length > 48) return;
      h.dataset.bxsHeadingSvg = "1";
      const img = document.createElement("img");
      img.className = "bxs-heading-svg";
      img.src = iconSrc(meta.icon);
      img.alt = "";
      h.prepend(img);
    });
  }

  function updateTelemetryBadge(ev) {
    const el = document.querySelector("[data-bxs-banner-telemetry]");
    if (!el) return;
    const t = ev?.detail || window.__BXS_TELEMETRY__;
    const block = t?.blocks?.latest;
    if (block) {
      el.textContent = `Block #${block}`;
    }
  }

  function init() {
    mountPinnedBanner();
    hydrateSvgAccessories(document);
    updateTelemetryBadge();

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1 && !node.classList?.contains("bxs-pinned-banner")) {
            hydrateSvgAccessories(node);
          }
        });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.BXS_INIT_SVG_ACCESSORIES = init;
  window.addEventListener("bxs:telemetry", updateTelemetryBadge);
  window.addEventListener("bxs:accessories-restore", mountPinnedBanner);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
