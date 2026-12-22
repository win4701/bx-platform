(() => {
  const TARGET_SELECTORS = [
    ".bxs-unified-banner__cta",
    ".bxs-pinned-banner__cta",
    "[data-hdr-gas]",
    ".bxs-header-metrics"
  ];

  function removeMarkedElements(root = document) {
    TARGET_SELECTORS.forEach((sel) => {
      root.querySelectorAll(sel).forEach((el) => {
        const chip = el.closest(".bxs-metric-chip");
        if (chip && /gas/i.test(chip.textContent || "")) {
          chip.remove();
          return;
        }
        el.remove();
      });
    });

    // حذف شارة/نص Gwei المقطوع داخل الهيدر
    const header = document.querySelector("header, .bxs-header");
    if (header) {
      header.querySelectorAll("span, button, a, div").forEach((el) => {
        if (el.children.length > 0) return;
        const txt = (el.textContent || "").trim();
        if (/^\.?2?\s*Gwei$/i.test(txt) || /^Gas$/i.test(txt)) {
          (el.closest(".bxs-metric-chip") || el).remove();
        }
      });
    }

    // حذف زر "تحديث" المرتبط بلافتة الخطأ أو حالة الاتصال
    root.querySelectorAll("button, a").forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      if (txt !== "تحديث") return;
      const box = btn.closest(".banner, .alert, .status-banner, .bxs-card, section, div");
      if (box && /HTTP\s*404|انقطع الاتصال بالخدمة/i.test(box.textContent || "")) {
        btn.remove();
      }
    });
  }

  function boot() {
    removeMarkedElements(document);

    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) removeMarkedElements(node);
        });
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
