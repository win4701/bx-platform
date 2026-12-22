(() => {
  const V = "20261222-add-svg1";
  const LENS_SVG = `<svg class="bxs-search-lens" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

  const CARD_ICONS = [
    { match: /core\s*modules/i,      file: "grid-pulse.svg" },
    { match: /bridge\s*adapters/i,    file: "spark-beam.svg" },
    { match: /consensus|bx-pos/i,     file: "node-ring.svg" },
    { match: /wexb|iso\s*20022/i,     file: "shield-check.svg" },
    { match: /ecosystem|overview/i,   file: "grid-pulse.svg" }
  ];

  function forceSearchLens(root = document) {
    const forms = root.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar");
    forms.forEach((box) => {
      const btn = box.querySelector('button[type="submit"], button, [role="button"]');
      if (!btn || btn.dataset.bxsLensLocked === "1") return;
      if (btn.closest("header") && !box.querySelector("input")) return;

      btn.dataset.bxsLensLocked = "1";
      btn.setAttribute("aria-label", "Search");
      btn.classList.add("bxs-search-btn--lens");
      btn.innerHTML = LENS_SVG;
    });

    if (typeof window.BXS_INIT_GLOBAL_SEARCH === "function") {
      try { window.BXS_INIT_GLOBAL_SEARCH(); } catch (_) {}
    }
  }

  function restoreCardAccessories(root = document) {
    root.querySelectorAll(".card, .stat-card, .metric-card, .panel, .bxs-card, [class*='card']").forEach((card) => {
      if (card.dataset.bxsCardSvg === "1") return;
      const text = (card.textContent || "").trim();
      const hit = CARD_ICONS.find((item) => item.match.test(text));
      if (!hit) return;

      const hasSvg = card.querySelector("svg, img.bxs-card-svg, img.bxs-svg-accessory-img");
      if (hasSvg) {
        card.dataset.bxsCardSvg = "1";
        return;
      }

      const target = card.querySelector(".card-title, .stat-title, h3, h4, .label") || card.firstElementChild;
      if (!target) return;

      card.dataset.bxsCardSvg = "1";
      const img = document.createElement("img");
      img.className = "bxs-card-svg";
      img.src = `/assets/icons/${hit.file}?v=${V}`;
      img.alt = "";
      img.loading = "lazy";
      target.prepend(img);
    });
  }

  function syncTelemetryBanner() {
    fetch("/api/network/telemetry", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        window.__BXS_TELEMETRY__ = data;
        window.dispatchEvent(new CustomEvent("bxs:telemetry", { detail: data }));

        document.querySelectorAll("*").forEach((el) => {
          if (el.children.length > 0 || el.closest(".bxs-pinned-banner")) return;
          if (/HTTP\s*404|انقطع الاتصال بالخدمة/i.test(el.textContent || "")) {
            const box = el.closest(".banner, .alert, .status-banner, div") || el;
            box.style.display = "none";
          }
        });
      })
      .catch(() => {});
  }

  function runAdditive() {
    forceSearchLens(document);
    restoreCardAccessories(document);
    if (typeof window.BXS_INIT_SVG_ACCESSORIES === "function") {
      try { window.BXS_INIT_SVG_ACCESSORIES(); } catch (_) {}
    }
  }

  function boot() {
    runAdditive();
    syncTelemetryBanner();

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            forceSearchLens(node);
            restoreCardAccessories(node);
          }
        });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
