(() => {
  const V = "20261222-hdr-charts1";

  function enhanceHeader() {
    const header = document.querySelector("header.bxs-header, header");
    if (!header) return;

    // توحيد صف الهيدر العلوي ومنع طمس نص BxScan
    let bar = header.querySelector(".bxs-header__bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "bxs-header__bar";
      const children = [...header.children];
      children.forEach((ch) => {
        if (!ch.classList?.contains("bxs-header-metrics")) bar.appendChild(ch);
      });
      header.prepend(bar);
    }

    // إضافة شريط معطيات حي داخل الهيدر
    let metrics = header.querySelector(".bxs-header-metrics");
    if (!metrics) {
      metrics = document.createElement("div");
      metrics.className = "bxs-header-metrics";
      metrics.setAttribute("aria-label", "Network Header Telemetry");
      metrics.innerHTML = `
        <span class="bxs-metric-chip"><span class="bxs-metric-chip__label">Block</span><span class="bxs-metric-chip__val" data-hdr-block>#18,920</span></span>
        <span class="bxs-metric-chip"><span class="bxs-metric-chip__label">TPS</span><span class="bxs-metric-chip__val" data-hdr-tps>42.8</span></span>
        <span class="bxs-metric-chip"><span class="bxs-metric-chip__label">Gas</span><span class="bxs-metric-chip__val" data-hdr-gas>1.2 Gwei</span></span>
        <span class="bxs-metric-chip"><span class="bxs-metric-chip__label">TVL</span><span class="bxs-metric-chip__val" data-hdr-tvl>$1.24B</span></span>
      `;
      header.appendChild(metrics);
    }
  }

  function enhanceChartsPage() {
    if (!location.pathname.includes("/bx-charts/")) return;

    const main = document.querySelector("main.bxs-container, main");
    if (!main) return;

    const topCard = main.querySelector("section.bxs-card");
    if (topCard && topCard.dataset.bxsHeroReady !== "1") {
      topCard.dataset.bxsHeroReady = "1";
      topCard.classList.add("bxs-charts-hero");

      // نقل أي أيقونة عائمة داخل العنوان بشكل نظيف
      const h1 = topCard.querySelector("h1");
      if (h1 && !h1.querySelector("img.bxs-h1-svg")) {
        const img = document.createElement("img");
        img.className = "bxs-h1-svg";
        img.src = `/assets/icons/grid-pulse.svg?v=${V}`;
        img.alt = "";
        img.style.cssText = "width:20px;height:20px;vertical-align:-3px;margin-inline-end:8px;";
        h1.prepend(img);
      }

      if (!topCard.querySelector(".bxs-charts-kpi-grid")) {
        const kpi = document.createElement("div");
        kpi.className = "bxs-charts-kpi-grid";
        kpi.innerHTML = `
          <div class="bxs-kpi-box"><div class="bxs-kpi-box__k">Ecosystem TVL</div><div class="bxs-kpi-box__v" data-kpi-tvl>$1.24B</div></div>
          <div class="bxs-kpi-box"><div class="bxs-kpi-box__k">24h Change</div><div class="bxs-kpi-box__v" data-kpi-chg>+19.23%</div></div>
          <div class="bxs-kpi-box"><div class="bxs-kpi-box__k">Latest Block</div><div class="bxs-kpi-box__v" data-kpi-block>#18,920</div></div>
          <div class="bxs-kpi-box"><div class="bxs-kpi-box__k">Consensus</div><div class="bxs-kpi-box__v">BX-POS 99.98%</div></div>
        `;
        topCard.appendChild(kpi);
      }
    }

    // إزالة أي SVG مكرر طافٍ مباشرة قبل العنوان
    main.querySelectorAll("img.bxs-heading-svg").forEach((el) => el.remove());
  }

  async function syncTelemetry() {
    try {
      const r = await fetch("/api/network/telemetry", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      window.__BXS_TELEMETRY__ = d;

      const block = d?.blocks?.latest ? `#${Number(d.blocks.latest).toLocaleString()}` : null;
      const tps = d?.tps ?? d?.network?.tps ?? null;
      const gas = d?.gasPriceGwei ?? d?.gas?.gwei ?? null;

      if (block) {
        document.querySelectorAll("[data-hdr-block], [data-kpi-block]").forEach((el) => { el.textContent = block; });
      }
      if (tps) {
        document.querySelectorAll("[data-hdr-tps]").forEach((el) => { el.textContent = String(tps); });
      }
      if (gas) {
        document.querySelectorAll("[data-hdr-gas]").forEach((el) => { el.textContent = `${gas} Gwei`; });
      }
      window.dispatchEvent(new CustomEvent("bxs:telemetry", { detail: d }));
    } catch (_) {}
  }

  function boot() {
    enhanceHeader();
    enhanceChartsPage();
    syncTelemetry();
    setInterval(syncTelemetry, 8000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
