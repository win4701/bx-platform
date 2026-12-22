(() => {
  const FALLBACK_SERIES = {
    "7D":  [1.12, 1.15, 1.14, 1.19, 1.21, 1.20, 1.24],
    "14D": [1.04, 1.06, 1.09, 1.08, 1.11, 1.13, 1.12, 1.15, 1.14, 1.18, 1.20, 1.19, 1.22, 1.24],
    "30D": [0.92, 0.95, 0.98, 0.97, 1.01, 1.03, 1.05, 1.04, 1.08, 1.11, 1.14, 1.16, 1.19, 1.22, 1.24]
  };

  function formatBillions(val) {
    return `$${Number(val).toFixed(2)}B`;
  }

  async function fetchMarketSeries(range) {
    const endpoints = [`/api/market-cap?range=${encodeURIComponent(range)}`, `/api/portal/summary?range=${encodeURIComponent(range)}`];
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) continue;
        const data = await res.json();
        const series = data?.marketCap?.series?.[range] || data?.series?.[range];
        if (Array.isArray(series) && series.length >= 2) {
          return {
            values: series.map((pt) => (typeof pt === "number" ? pt : Number(pt.value))),
            changePct: data?.marketCap?.changePct ?? data?.changePct ?? null,
            live: true
          };
        }
      } catch (_) {
        // Fallback below
      }
    }
    const vals = FALLBACK_SERIES[range] || FALLBACK_SERIES["14D"];
    const first = vals[0];
    const last = vals[vals.length - 1];
    return {
      values: vals,
      changePct: (((last - first) / first) * 100).toFixed(2),
      live: false
    };
  }

  function renderSvgChart(container, values) {
    const w = 640;
    const h = 190;
    const padX = 12;
    const padY = 18;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    const coords = values.map((v, i) => {
      const x = padX + (i / (values.length - 1)) * (w - padX * 2);
      const y = h - padY - ((v - min) / span) * (h - padY * 2);
      return [x, y, v];
    });

    const linePath = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${h - padY} L${coords[0][0].toFixed(1)},${h - padY} Z`;

    container.innerHTML = `
      <svg class="bxs-mcap-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="BXS Market Capitalization Chart">
        <defs>
          <linearGradient id="bxsMcapArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#17B8C4" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#17B8C4" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" class="bxs-grid-line"/>
        <line x1="${padX}" y1="${h / 2}" x2="${w - padX}" y2="${h / 2}" class="bxs-grid-line"/>
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" class="bxs-grid-line"/>
        <path d="${areaPath}" fill="url(#bxsMcapArea)"/>
        <path d="${linePath}" fill="none" stroke="#17B8C4" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <line class="bxs-hover-line" x1="0" y1="${padY}" x2="0" y2="${h - padY}" opacity="0"/>
        <circle class="bxs-hover-dot" cx="0" cy="0" r="4.5" fill="#17B8C4" stroke="#022C32" stroke-width="2" opacity="0"/>
      </svg>
      <div class="bxs-mcap-tooltip" hidden></div>
    `;

    const svg = container.querySelector(".bxs-mcap-svg");
    const line = container.querySelector(".bxs-hover-line");
    const dot = container.querySelector(".bxs-hover-dot");
    const tip = container.querySelector(".bxs-mcap-tooltip");

    const updateHover = (clientX) => {
      const rect = svg.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
      const idx = Math.round(ratio * (coords.length - 1));
      const [x, y, val] = coords[idx];
      line.setAttribute("x1", x.toFixed(1));
      line.setAttribute("x2", x.toFixed(1));
      line.setAttribute("opacity", "1");
      dot.setAttribute("cx", x.toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      dot.setAttribute("opacity", "1");
      tip.hidden = false;
      tip.textContent = `Point ${idx + 1}: ${formatBillions(val)}`;
    };

    svg.addEventListener("pointermove", (e) => updateHover(e.clientX));
    svg.addEventListener("pointerleave", () => {
      line.setAttribute("opacity", "0");
      dot.setAttribute("opacity", "0");
      tip.hidden = true;
    });
  }

  async function mountMarketCapChart() {
    const host = document.getElementById("bxsMarketCapCard") || document.querySelector(".secondary-grid .secondary-card");
    if (!host) return;

    host.innerHTML = `
      <div class="bxs-mcap-head">
        <div>
          <h2 class="card-title-sm">Market Capitalization</h2>
          <div class="bxs-mcap-meta">
            <strong id="bxsMcapValue">$1.24B</strong>
            <span id="bxsMcapDelta" class="delta-positive">+6.20%</span>
            <span id="bxsMcapStatus" class="bxs-mcap-badge">Syncing</span>
          </div>
        </div>
        <div class="bxs-mcap-ranges" role="group" aria-label="Timeframe">
          <button type="button" data-range="7D">7D</button>
          <button type="button" data-range="14D" class="is-active">14D</button>
          <button type="button" data-range="30D">30D</button>
        </div>
      </div>
      <div id="bxsMarketCapCanvas" class="bxs-mcap-canvas"></div>
    `;

    const canvas = host.querySelector("#bxsMarketCapCanvas");
    const valEl = host.querySelector("#bxsMcapValue");
    const deltaEl = host.querySelector("#bxsMcapDelta");
    const statusEl = host.querySelector("#bxsMcapStatus");
    const buttons = [...host.querySelectorAll("[data-range]")];

    const loadRange = async (range) => {
      buttons.forEach((b) => b.classList.toggle("is-active", b.dataset.range === range));
      const { values, changePct, live } = await fetchMarketSeries(range);
      const latest = values[values.length - 1];
      valEl.textContent = formatBillions(latest);
      const numPct = Number(changePct);
      deltaEl.textContent = `${numPct >= 0 ? "+" : ""}${numPct}%`;
      deltaEl.className = numPct >= 0 ? "delta-positive" : "delta-negative";
      statusEl.textContent = live ? "Live" : "Cached";
      renderSvgChart(canvas, values);
    };

    buttons.forEach((btn) => btn.addEventListener("click", () => loadRange(btn.dataset.range)));
    await loadRange("14D");
    setInterval(() => {
      const active = buttons.find((b) => b.classList.contains("is-active"))?.dataset.range || "14D";
      loadRange(active);
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", mountMarketCapChart);
})();
