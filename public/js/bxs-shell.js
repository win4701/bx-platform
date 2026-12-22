(() => {
  if (window.__BXS_SHELL_CLEAN__) return;
  window.__BXS_SHELL_CLEAN__ = true;

  function cleanOnce() {
    const header = document.querySelector("header, .bxs-header");
    if (header) {
      header.querySelectorAll(".bxs-brand svg, .bxs-header-metrics, [data-hdr-gas]").forEach((el) => el.remove());
      const brand = header.querySelector(".bxs-brand");
      if (brand) {
        const labels = [...brand.querySelectorAll(".bxs-brand-label-100")];
        labels.slice(1).forEach((el) => el.remove());
      }
    }

    document.querySelectorAll(".bxs-unified-banner__cta, .bxs-pinned-banner__cta").forEach((el) => el.remove());

    document.querySelectorAll("a.bxs-chart-link").forEach((a) => {
      a.textContent = "Open Chart";
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", cleanOnce, { once: true });
  } else {
    cleanOnce();
  }
})();
