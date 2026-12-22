(() => {
  const V = "20261222-banner-lens-lock1";
  const LENS_MARKUP =
    '<svg class="bxs-lens-lock-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#022C32" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="7"/>' +
    '<path d="m20 20-3.5-3.5"/>' +
    '</svg>';

  function replacePortalIconWithBanner() {
    const banner = document.querySelector(".bxs-unified-banner");
    if (!banner) return;

    // إزالة أيقونة portal الدائرية داخل البانر فقط مع الإبقاء على شعار الهيدر
    banner.querySelectorAll(".bxs-unified-banner__logo, img, svg").forEach((el) => {
      if (!el.closest(".bxs-unified-banner__actions")) el.remove();
    });

    banner.classList.add("bxs-banner-full");
    if (!banner.querySelector(".bxs-banner-full__strip")) {
      const strip = document.createElement("div");
      strip.className = "bxs-banner-full__strip";
      strip.innerHTML =
        '<span class="bxs-banner-full__pill">BXS Mainnet</span>' +
        '<a class="bxs-banner-full__link" href="/bx-explorer/explorer.html">Explorer</a>' +
        '<a class="bxs-banner-full__link" href="/bx-charts/charts.html">Charts</a>';
      const brand = banner.querySelector(".bxs-unified-banner__brand");
      if (brand) brand.appendChild(strip);
    }
  }

  function lockSearchLens(root = document) {
    const candidates = new Set();

    root.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar, [class*='search']").forEach((wrap) => {
      const input = wrap.querySelector("input[type='search'], input[type='text'], input:not([type])");
      if (!input) return;
      const btn = wrap.querySelector("button, [type='submit'], [role='button']");
      if (btn) candidates.add(btn);
    });

    root.querySelectorAll("button[aria-label='Search'], button.bxs-search-btn--lens, button.bxs-search-btn-enforced").forEach((btn) => {
      candidates.add(btn);
    });

    candidates.forEach((btn) => {
      if (btn.closest("header") && !btn.closest("form, .search-box, .search-wrap, .bxs-search-bar")) return;
      btn.setAttribute("aria-label", "Search");
      btn.classList.add("bxs-search-lens-locked");

      const svg = btn.querySelector("svg.bxs-lens-lock-svg");
      if (!svg || btn.children.length !== 1) {
        btn.innerHTML = LENS_MARKUP;
      }
    });
  }

  function runLock() {
    replacePortalIconWithBanner();
    lockSearchLens(document);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", runLock, { once: true });
  } else {
    runLock();
  }

  const obs = new MutationObserver((muts) => {
    let needsRun = false;
    for (const m of muts) {
      if (m.type === "childList" && m.addedNodes.length) {
        needsRun = true;
        break;
      }
    }
    if (needsRun) runLock();
  });

  obs.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(runLock, 1200);
})();
