(() => {
  if (window.__BXS_CHARTS_MATCH_V1__) return;
  window.__BXS_CHARTS_MATCH_V1__ = true;

  const RANGES = {
    "1M":  { pts: 30,  stepMs: 86400000,    vol: 0.018 },
    "6M":  { pts: 90,  stepMs: 86400000 * 2, vol: 0.032 },
    "1Y":  { pts: 120, stepMs: 86400000 * 3, vol: 0.045 },
    "ALL": { pts: 180, stepMs: 86400000 * 4, vol: 0.06  }
  };

  let activeRange = "ALL";
  let chartMode = "area";
  let series = [];
  let liveTimer = null;

  function seedSeries(rangeKey, basePrice = 0.6816) {
    const cfg = RANGES[rangeKey] || RANGES.ALL;
    const now = Date.now();
    let cur = Math.max(0.1, basePrice * 0.62);
    const out = [];
    for (let i = 0; i < cfg.pts; i++) {
      const wave = Math.sin(i * 0.16) * cfg.vol * 0.55;
      const drift = (i / cfg.pts) * 0.52;
      const noise = (Math.sin(i * 12.9898) * 43758.5453 % 1) * cfg.vol;
      cur = Math.max(0.08, basePrice * (0.48 + drift + wave + noise));
      out.push({ t: now - (cfg.pts - i) * cfg.stepMs, v: Number(cur.toFixed(4)) });
    }
    out[out.length - 1].v = Number(basePrice.toFixed(4));
    return out;
  }

  function findHost() {
    return (
      document.querySelector("[data-bxs-chart-root]") ||
      document.querySelector(".bxs-gc-shell")?.parentElement ||
      document.querySelector("main") ||
      document.body
    );
  }

  function buildShell(host) {
    let wrap = document.getElementById("bxs-chart-matched-wrap");
    if (!wrap) {
      wrap = document.createElement("section");
      wrap.id = "bxs-chart-matched-wrap";
      wrap.className = "bxs-chart-ref";
      const existingShell = host.querySelector(".bxs-gc-shell");
      if (existingShell) existingShell.replaceWith(wrap);
      else host.append(wrap);
    }

    wrap.innerHTML = `
      <div class="bxs-chart-ref__head">
        <a class="bxs-chart-ref__back" href="/index.html">← Charts &amp; Stats</a>
        <h2 class="bxs-chart-ref__title">BXS Daily Price (USD) Chart</h2>
      </div>
      <div class="bxs-chart-ref__card">
        <div class="bxs-chart-ref__card-top">
          <div>
            <div class="bxs-chart-ref__card-title">BXS Daily Price (USD) Chart</div>
            <div class="bxs-chart-ref__hint">Click and drag in the plot area to zoom in</div>
          </div>
          <span class="bxs-gc-live-pill"><span class="bxs-gc-live-dot"></span>LIVE</span>
        </div>
        <div class="bxs-chart-ref__toolbar">
          <div class="bxs-chart-ref__ranges">
            ${Object.keys(RANGES).map((k) => `<button type="button" class="bxs-ref-btn ${k === activeRange ? "is-active" : ""}" data-range="${k}">${k}</button>`).join("")}
          </div>
          <div class="bxs-chart-ref__tools">
            <button type="button" class="bxs-ref-btn" data-mode="toggle" title="Area / Line">Area/Line</button>
            <button type="button" class="bxs-ref-btn" data-action="csv" title="Download CSV">CSV</button>
          </div>
        </div>
        <div class="bxs-chart-ref__plot">
          <div class="bxs-chart-ref__yaxis" id="bxs-ref-yaxis"></div>
          <div class="bxs-chart-ref__canvas-box">
            <div class="bxs-chart-ref__watermark">BxScan</div>
            <svg id="bxs-ref-svg" viewBox="0 0 720 300" preserveAspectRatio="none"></svg>
            <div class="bxs-chart-ref__readout" id="bxs-ref-readout"></div>
          </div>
        </div>
      </div>
    `;

    wrap.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRange = btn.dataset.range;
        series = seedSeries(activeRange, series.at(-1)?.v || 0.6816);
        buildShell(host);
        renderChart();
      });
    });

    wrap.querySelector('[data-mode="toggle"]')?.addEventListener("click", () => {
      chartMode = chartMode === "area" ? "line" : "area";
      renderChart();
    });

    wrap.querySelector('[data-action="csv"]')?.addEventListener("click", () => {
      const csv = ["timestamp,price_usd", ...series.map((p) => `${new Date(p.t).toISOString()},${p.v}`)].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bxs-price-${activeRange.toLowerCase()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function renderChart() {
    const svg = document.getElementById("bxs-ref-svg");
    const yaxis = document.getElementById("bxs-ref-yaxis");
    const readout = document.getElementById("bxs-ref-readout");
    if (!svg || !series.length) return;

    const vals = series.map((d) => d.v);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.0001, max - min);
    const w = 720;
    const h = 300;

    const coords = series.map((d, i) => {
      const x = (i / Math.max(1, series.length - 1)) * w;
      const y = h - ((d.v - min) / span) * (h - 24) - 12;
      return [x, y];
    });

    const lineD = coords.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const areaD = `${lineD} L${w},${h} L0,${h} Z`;

    svg.innerHTML = `
      <defs>
        <linearGradient id="bxsRefGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#17B8C4" stop-opacity="0.32" />
          <stop offset="100%" stop-color="#17B8C4" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      ${[0.2, 0.5, 0.8].map((r) => `<line x1="0" y1="${(h * r).toFixed(1)}" x2="${w}" y2="${(h * r).toFixed(1)}" stroke="rgba(23,184,196,0.16)" stroke-dasharray="4 4" />`).join("")}
      ${chartMode === "area" ? `<path d="${areaD}" fill="url(#bxsRefGrad)" />` : ""}
      <path d="${lineD}" fill="none" stroke="#17B8C4" stroke-width="2.2" />
    `;

    if (yaxis) {
      const ticks = [max, max - span * 0.33, max - span * 0.66, min];
      yaxis.innerHTML = ticks.map((t) => `<span>$${t.toFixed(4)}</span>`).join("");
    }
    if (readout) {
      const last = series.at(-1);
      readout.textContent = `Last: $${last.v.toFixed(4)} · ${new Date(last.t).toLocaleTimeString()}`;
    }
  }

  async function pullLivePrice() {
    try {
      const res = await fetch("/api/network/telemetry", { cache: "no-store" }).catch(() => fetch("/api/telemetry", { cache: "no-store" }));
      if (!res.ok) return;
      const data = await res.json();
      const price = Number(data?.priceUsd ?? data?.bxsPrice);
      if (Number.isFinite(price) && price > 0) {
        series.push({ t: Date.now(), v: Number(price.toFixed(4)) });
        if (series.length > 180) series.shift();
        renderChart();
      }
    } catch (_) {}
  }

  function init() {
    const host = findHost();
    if (!host) return;
    series = seedSeries(activeRange, 0.6816);
    buildShell(host);
    renderChart();
    pullLivePrice();
    clearInterval(liveTimer);
    liveTimer = setInterval(pullLivePrice, 15000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
