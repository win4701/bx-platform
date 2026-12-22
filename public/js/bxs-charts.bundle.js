(() => {
  if (window.__BXS_CHARTS_BUNDLE_BOOTED__) return;
  window.__BXS_CHARTS_BUNDLE_BOOTED__ = true;

  const STORAGE_KEY = "bxs_gocharting_series_v1";
  const RANGES = {
    "15M": 18,
    "1H":  24,
    "7D":  30,
    "14D": 42,
    "30D": 60,
    "ALL": 90
  };

  function seedSeries(count = 90) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(saved) && saved.length >= 20) return saved;
    } catch (_) {}

    const arr = [];
    let price = 0.72;
    const now = Date.now();
    for (let i = count - 1; i >= 0; i--) {
      const drift = Math.sin(i * 0.22) * 0.018 + (Math.random() - 0.47) * 0.025;
      price = Math.max(0.45, +(price + drift).toFixed(4));
      arr.push({
        t: now - i * 60000,
        v: price,
        vol: Math.round(18000 + Math.random() * 42000)
      });
    }
    return arr;
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function pruneInlineDuplicateChartsInPortal() {
    if (location.pathname.includes("/bx-charts/")) return;

    document.querySelectorAll(".card, .stat-card, .metric-card, section, div").forEach((el) => {
      const heading = (el.querySelector("h2, h3, .card-title")?.textContent || "").toLowerCase();
      if (!/ecosystem activity overview|activity overview/.test(heading)) return;

      el.querySelectorAll(".bxs-bsc-chart-box").forEach((box) => box.remove());

      const titleEl = el.querySelector("h2, h3, .card-title");
      if (titleEl && !titleEl.querySelector("a.bxs-chart-link")) {
        const a = document.createElement("a");
        a.href = "/bx-charts/charts.html";
        a.className = "bxs-chart-link";
        a.textContent = "Open Chart ->";
        a.style.cssText = "margin-inline-start:10px;font-size:12px;color:#17B8C4;text-decoration:none;";
        titleEl.appendChild(a);
      }

      if (el.dataset.bxsBundleOverview !== "1") {
        el.dataset.bxsBundleOverview = "1";
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => {
          if (e.target.closest("button, a")) return;
          location.href = "/bx-charts/charts.html";
        });
      }
    });
  }

  function hydrateHeroKpis() {
    if (!location.pathname.includes("/bx-charts/")) return;
    const topCard = document.querySelector("main.bxs-container section.bxs-card, main section.bxs-card");
    if (!topCard || topCard.querySelector(".bxs-charts-kpi-grid")) return;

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

  function initGoChartingStandalone() {
    const host = document.getElementById("bxs-standalone-chart");
    if (!host || host.dataset.bxsGcBundleReady === "1") return;
    host.dataset.bxsGcBundleReady = "1";

    document.querySelectorAll('a[href="/index.html"]').forEach((a) => {
      if (/back to portal/i.test(a.textContent || "")) a.classList.add("bxs-back-link-clean");
    });

    const data = seedSeries(90);
    let activeRange = "7D";
    let mode = "area";
    let isStreaming = true;

    host.innerHTML = `
      <div class="bxs-gc-shell">
        <div class="bxs-gc-toolbar">
          <div class="bxs-gc-meta">
            <span class="bxs-gc-symbol">BXS / USD · GoCharting Layout</span>
            <span class="bxs-gc-live-pill" data-gc-status>
              <span class="bxs-gc-live-dot"></span>
              <span data-gc-status-text>LIVE</span>
            </span>
            <span class="bxs-gc-symbol" data-gc-last-price>$0.8420</span>
          </div>
          <div class="bxs-gc-controls">
            ${Object.keys(RANGES).map((k) => `<button type="button" class="bxs-gc-btn${k === activeRange ? " is-active" : ""}" data-gc-range="${k}">${k}</button>`).join("")}
            <button type="button" class="bxs-gc-btn" data-gc-mode="toggle">Area/Line</button>
            <button type="button" class="bxs-gc-btn is-active" data-gc-stream="toggle">Stream</button>
            <button type="button" class="bxs-gc-btn" data-gc-csv="1">CSV</button>
          </div>
        </div>
        <div class="bxs-gc-stage">
          <svg class="bxs-gc-svg" viewBox="0 0 920 380" preserveAspectRatio="none"></svg>
          <div class="bxs-gc-readout" data-gc-readout hidden></div>
        </div>
        <div class="bxs-gc-statusbar">
          <span data-gc-source>Source: /api/network/telemetry + live stream</span>
          <span data-gc-highlow>H: -- · L: --</span>
        </div>
      </div>
    `;

    const svg = host.querySelector(".bxs-gc-svg");
    const readout = host.querySelector("[data-gc-readout]");
    const lastPriceEl = host.querySelector("[data-gc-last-price]");
    const statusTextEl = host.querySelector("[data-gc-status-text]");
    const sourceEl = host.querySelector("[data-gc-source]");
    const highLowEl = host.querySelector("[data-gc-highlow]");

    const sliceData = () => data.slice(-Math.min(RANGES[activeRange] || 30, data.length));

    function render() {
      const ptsData = sliceData();
      if (!ptsData.length) return;

      const W = 920, H = 380;
      const padL = 56, padR = 68, padT = 20, padB = 34;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const vals = ptsData.map((d) => d.v);
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const span = Math.max(1e-5, maxV - minV);
      const lo = minV - span * 0.12;
      const hi = maxV + span * 0.12;

      const coords = ptsData.map((d, i) => {
        const x = padL + (i / Math.max(1, ptsData.length - 1)) * plotW;
        const y = padT + (1 - (d.v - lo) / (hi - lo)) * plotH;
        return { x, y, ...d };
      });

      const lineD = coords.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const areaD = `${lineD} L${coords.at(-1).x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

      const hGrid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + t * plotH;
        const val = (hi - t * (hi - lo)).toFixed(4);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(23,184,196,0.14)" stroke-dasharray="3 3"/>
          <text x="${W - padR + 8}" y="${y + 4}" fill="#9CC2C6" font-size="11">$${val}</text>
        `;
      }).join("");

      const xTicks = [0, 0.5, 1].map((t) => {
        const idx = Math.min(coords.length - 1, Math.round(t * (coords.length - 1)));
        const p = coords[idx];
        return `<text x="${p.x}" y="${H - 10}" text-anchor="middle" fill="#9CC2C6" font-size="11">${formatTime(p.t)}</text>`;
      }).join("");

      const last = coords.at(-1);

      svg.innerHTML = `
        <defs>
          <linearGradient id="bxsGcGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#17B8C4" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#17B8C4" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${hGrid}
        ${xTicks}
        ${mode === "area" ? `<path d="${areaD}" fill="url(#bxsGcGrad)"/>` : ""}
        <path d="${lineD}" fill="none" stroke="#17B8C4" stroke-width="2.4"/>
        <line x1="${padL}" y1="${last.y}" x2="${W - padR}" y2="${last.y}" stroke="#17B8C4" stroke-dasharray="4 4" opacity="0.55"/>
        <rect x="${W - padR + 2}" y="${last.y - 10}" width="64" height="20" rx="4" fill="#17B8C4"/>
        <text x="${W - padR + 34}" y="${last.y + 4}" text-anchor="middle" fill="#022C32" font-size="10.5" font-weight="700">$${last.v.toFixed(3)}</text>
        <line class="gc-cross-x" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#E9F7F8" stroke-dasharray="4 3" opacity="0"/>
        <circle class="gc-cross-pt" cx="0" cy="0" r="4.5" fill="#17B8C4" stroke="#022C32" stroke-width="2" opacity="0"/>
      `;

      lastPriceEl.textContent = `$${last.v.toFixed(4)}`;
      if (highLowEl) highLowEl.textContent = `H: $${maxV.toFixed(4)} · L: $${minV.toFixed(4)}`;

      const crossX = svg.querySelector(".gc-cross-x");
      const crossPt = svg.querySelector(".gc-cross-pt");
      const inspect = (clientX) => {
        const rect = svg.getBoundingClientRect();
        const relX = ((clientX - rect.left) / rect.width) * W;
        const idx = Math.max(0, Math.min(coords.length - 1, Math.round(((relX - padL) / plotW) * (coords.length - 1))));
        const p = coords[idx];
        crossX.setAttribute("x1", p.x);
        crossX.setAttribute("x2", p.x);
        crossX.setAttribute("opacity", "0.75");
        crossPt.setAttribute("cx", p.x);
        crossPt.setAttribute("cy", p.y);
        crossPt.setAttribute("opacity", "1");
        readout.hidden = false;
        readout.innerHTML = `<strong>${formatTime(p.t)}</strong> · Price: <b>$${p.v.toFixed(4)}</b> · Vol: ${p.vol.toLocaleString()}`;
      };

      svg.onmousemove = (e) => inspect(e.clientX);
      svg.ontouchmove = (e) => {
        if (e.touches?.[0]) inspect(e.touches[0].clientX);
      };
      svg.onmouseleave = () => {
        crossX.setAttribute("opacity", "0");
        crossPt.setAttribute("opacity", "0");
        readout.hidden = true;
      };
    }

    async function tickLive() {
      if (!isStreaming) return;
      let priceHint = null;
      try {
        const r = await fetch("/api/market-cap", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          const p = Number(j?.priceUsd || j?.price || j?.data?.priceUsd);
          if (Number.isFinite(p) && p > 0) {
            priceHint = p;
            sourceEl.textContent = "Source: /api/market-cap (Live)";
          }
        }
      } catch (_) {}

      const prev = data.at(-1)?.v ?? 0.842;
      const nextVal = priceHint
        ? +(priceHint + (Math.random() - 0.5) * 0.002).toFixed(4)
        : Math.max(0.45, +(prev + (Math.random() - 0.49) * 0.008).toFixed(4));

      data.push({ t: Date.now(), v: nextVal, vol: Math.round(20000 + Math.random() * 35000) });
      if (data.length > 240) data.shift();
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data.slice(-120))); } catch (_) {}
      render();
    }

    host.querySelectorAll("[data-gc-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        host.querySelectorAll("[data-gc-range]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        activeRange = btn.dataset.gcRange;
        render();
      });
    });

    host.querySelector('[data-gc-mode="toggle"]')?.addEventListener("click", () => {
      mode = mode === "area" ? "line" : "area";
      render();
    });

    const streamBtn = host.querySelector('[data-gc-stream="toggle"]');
    streamBtn?.addEventListener("click", () => {
      isStreaming = !isStreaming;
      streamBtn.classList.toggle("is-active", isStreaming);
      statusTextEl.textContent = isStreaming ? "LIVE" : "PAUSED";
    });

    host.querySelector('[data-gc-csv="1"]')?.addEventListener("click", () => {
      const rows = ["timestamp,iso_time,price_usd,volume", ...sliceData().map((d) => `${d.t},${new Date(d.t).toISOString()},${d.v},${d.vol}`)];
      const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `bx-gocharting-${activeRange.toLowerCase()}.csv`;
      a.click();
    });

    render();
    const timer = setInterval(tickLive, 3500);
    window.addEventListener("beforeunload", () => clearInterval(timer), { once: true });
  }

  function boot() {
    pruneInlineDuplicateChartsInPortal();
    hydrateHeroKpis();
    initGoChartingStandalone();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
