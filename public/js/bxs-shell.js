(() => {
  if (window.__BXS_SHELL_BOOTED__) return;
  window.__BXS_SHELL_BOOTED__ = true;

  const V = "20261222-shell-v1";
  const LENS_SVG =
    '<svg class="bxs-lens-lock-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#022C32" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="7"/>' +
    '<path d="m20 20-3.5-3.5"/>' +
    "</svg>";

  function getRouteMeta() {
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

  function syncBrandAndHeader(header) {
    if (!header) return;
    header.classList.add("bxs-header", "bxs-header--bloxio-fit");

    const brand =
      header.querySelector(".bxs-brand") ||
      header.querySelector("a[href='/index.html'], a[href='/'], a[href='./']");
    if (!brand) return;

    brand.classList.add("bxs-brand--side");

    // إبقاء أول صورة فقط وإزالة أي SVG/نصوص قديمة مثل Sc أو تكرار BxScan
    const imgs = [...brand.querySelectorAll("img")];
    let img = imgs[0] || null;
    imgs.slice(1).forEach((el) => el.remove());

    if (!img) {
      img = document.createElement("img");
      img.src = "/assets/icons/logo.png?v=20261222-shell-v2";
      img.alt = "BxScan";
      brand.prepend(img);
    }

    [...brand.childNodes].forEach((node) => {
      if (node === img) return;
      if (node.nodeType === 3) {
        node.remove();
        return;
      }
      if (node.nodeType === 1) {
        const txt = (node.textContent || "").trim();
        if (node.tagName === "SVG" || /^sc$/i.test(txt) || node.classList.contains("bxs-brand-label-100") || node.classList.contains("bxs-brand__text-svg") || node.classList.contains("bxs-brand__text")) {
          node.remove();
        }
      }
    });

    const label = document.createElement("span");
    label.className = "bxs-brand-label-100";
    label.textContent = "BxScan";
    brand.appendChild(label);

    // منع إخفاء أزرار الهيدر اليمنى على الجوال
    const actions = header.querySelector(".bxs-header__actions, .bxs-actions, .header-actions, nav:last-of-type");
    if (actions) {
      actions.style.display = "flex";
      actions.style.flexShrink = "0";
      actions.style.gap = "8px";
    }
  }

  function syncUnifiedBanner(header) {
    const meta = getRouteMeta();
    document.querySelectorAll(".bxs-unified-banner, .bxs-banner-full, .bxs-pinned-banner").forEach((el) => {
      if (el.dataset.bxsShellBanner === "1") return;
      if (/bxscan\s*portal|bx\s*portal/i.test(el.textContent || "")) el.remove();
    });

    let fix = document.querySelector('[data-bxs-shell-banner="1"]');
    if (!fix) {
      fix = document.createElement("div");
      fix.className = "bxs-banner-fix";
      fix.dataset.bxsShellBanner = "1";
      fix.innerHTML =
        `<span class="bxs-banner-fix__title">${meta.title}</span>` +
        `<span class="bxs-banner-fix__sep">·</span>` +
        `<span class="bxs-banner-fix__tag">${meta.tag}</span>` +
        `<span class="bxs-banner-fix__live" data-bxs-shell-live>Live</span>`;

      if (header?.parentNode) header.insertAdjacentElement("afterend", fix);
      else document.body.prepend(fix);
    }

    const blk = window.__BXS_TELEMETRY__?.blocks?.latest;
    const liveEl = fix.querySelector("[data-bxs-shell-live]");
    if (liveEl && blk) liveEl.textContent = `#${blk}`;
  }

  function lockSearchLens(root) {
    const targets = new Set();
    root.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar, [class*='search']").forEach((wrap) => {
      if (!wrap.querySelector("input[type='search'], input[type='text'], input:not([type])")) return;
      const btn = wrap.querySelector("button, [type='submit'], [role='button']");
      if (btn) targets.add(btn);
    });
    root.querySelectorAll("button[aria-label='Search'], button.bxs-search-btn--lens, button.bxs-search-btn-enforced").forEach((b) => {
      targets.add(b);
    });

    targets.forEach((btn) => {
      if (btn.closest("header") && !btn.closest("form, .search-box, .search-wrap, .bxs-search-bar")) return;
      btn.setAttribute("aria-label", "Search");
      btn.classList.add("bxs-search-lens-locked");
      if (btn.children.length !== 1 || !btn.querySelector("svg.bxs-lens-lock-svg")) {
        btn.innerHTML = LENS_SVG;
      }
    });
  }

  function pruneMarked(root, header) {
    root.querySelectorAll(".bxs-unified-banner__cta, .bxs-pinned-banner__cta, [data-hdr-gas], .bxs-header-metrics").forEach((el) => {
      el.remove();
    });

    if (header) {
      header.querySelectorAll("span, button, a, div").forEach((el) => {
        if (el.children.length > 0) return;
        const txt = (el.textContent || "").trim();
        if (/^\.?2?\s*Gwei$/i.test(txt) || /^Gas$/i.test(txt)) {
          (el.closest(".bxs-metric-chip") || el).remove();
        }
      });
    }

    root.querySelectorAll("button, a").forEach((btn) => {
      if ((btn.textContent || "").trim() !== "تحديث") return;
      const box = btn.closest(".banner, .alert, .status-banner, .bxs-card, section, div");
      if (box && /HTTP\s*404|انقطع الاتصال بالخدمة/i.test(box.textContent || "")) btn.remove();
    });
  }

  function wireActivityOverviewLinks() {
    if (location.pathname.includes("/bx-charts/")) return;
    document.querySelectorAll(".card, .stat-card, .metric-card, section, div").forEach((el) => {
      const heading = (el.querySelector("h2, h3, .card-title")?.textContent || "").toLowerCase();
      if (!/ecosystem activity overview|activity overview/.test(heading)) return;
      if (el.dataset.bxsShellOverview === "1") return;
      el.dataset.bxsShellOverview = "1";
      el.style.cursor = "pointer";
      el.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        location.href = "/bx-charts/charts.html";
      });
    });
  }

  let scheduled = false;
  function applyShell() {
    scheduled = false;
    const header = document.querySelector("header, .bxs-header");
    syncBrandAndHeader(header);
    syncUnifiedBanner(header);
    lockSearchLens(document);
    pruneMarked(document, header);
    wireActivityOverviewLinks();
  }

  function scheduleApply() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(applyShell);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyShell, { once: true });
  } else {
    applyShell();
  }

  window.addEventListener("bxs:telemetry", scheduleApply);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList" && m.addedNodes.length) {
        scheduleApply();
        break;
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
