(() => {
  const STORAGE_KEY = "bxs_telemetry_history_v1";
  const state = {
    range: "7D",
    metric: "block",
    points: [],
    overview: null,
    latestBlock: null
  };

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = JSON.parse(raw || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(points) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(points.slice(-60)));
    } catch (_) {}
  }

  async function safeJson(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  function hydrateTokenIcons() {
    if (!window.BXS_TOKENS) return;
    document.querySelectorAll("[data-token]").forEach((el) => {
      const sym = el.getAttribute("data-token");
      el.innerHTML = "";
      el.appendChild(window.BXS_TOKENS.img(sym, sym));
    });
  }

  function renderChart(card) {
    const frame = card.querySelector(".eco-svg-frame");
    const meta = card.querySelector(".eco-live-meta");
    if (!frame || !meta) return;

    const limitMap = { "7D": 7, "14D": 14, "30D": 30 };
    const rows = state.points.slice(-(limitMap[state.range] || 7));

    if (!rows.length) {
      frame.innerHTML = `<div style="padding:28px 12px;text-align:center;color:var(--text-muted);font-size:0.86rem;">
        لا توجد قراءات شبكة مسجلة بعد. اضبط <code>BXS_RPC_URL</code> في Render لبدء التسجيل الفعلي.
      </div>`;
      meta.innerHTML = `<span class="eco-live-dot" style="color:#f59e0b;">RPC Unconfigured</span><span>Gas Ref: BX · No mock data</span>`;
      return;
    }

    const vals = rows.map((r) => Number(state.metric === "gas" ? (r.gasGwei ?? 0) : (r.block ?? 0)));
    const maxV = Math.max(...vals, 1);
    const minV = Math.min(...vals, 0);
    const span = Math.max(maxV - minV, 1);

    const W = 640;
    const H = 165;
    const padX = 24;
    const padTop = 18;
    const padBot = 28;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBot;

    const coords = rows.map((r, i) => {
      const x = padX + (rows.length === 1 ? plotW / 2 : (i / (rows.length - 1)) * plotW);
      const val = Number(state.metric === "gas" ? (r.gasGwei ?? 0) : (r.block ?? 0));
      const norm = (val - minV) / span;
      const y = padTop + plotH - (0.15 + norm * 0.85) * plotH;
      return { x, y, r, val };
    });

    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const dots = coords.map((c) =>
      `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="#22C1C3" stroke="#022C32" stroke-width="1.5"/>`
    ).join("");

    frame.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="BXS Network Live Telemetry">
      <line x1="${padX}" y1="${padTop + plotH}" x2="${W - padX}" y2="${padTop + plotH}" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
      <polyline points="${linePts}" fill="none" stroke="#22C1C3" stroke-width="2.5" stroke-linejoin="round"/>
      ${dots}
    </svg>`;

    const last = rows[rows.length - 1];
    const statusLabel = state.overview && state.overview.status === "live" ? "RPC Live" : (state.overview ? state.overview.status : "Offline");
    meta.innerHTML = `<span class="eco-live-dot">${statusLabel}</span>
      <span>Block: <strong>${last.block ?? "—"}</strong> · Gas (BX ref): <strong>${last.gasGwei ?? "—"} Gwei</strong> · Chain ID: <strong>${state.overview?.chainId ?? "—"}</strong></span>`;
  }

  function mountChart() {
    const card = document.querySelector(".secondary-card:not(.ad-card)");
    if (!card) return;
    card.querySelectorAll(".chart-placeholder, .eco-chart-wrap").forEach((el) => el.remove());

    if (!card.querySelector(".eco-toolbar")) {
      const toolbar = document.createElement("div");
      toolbar.className = "eco-toolbar";
      const title = card.querySelector(".card-title-sm");
      if (title) toolbar.appendChild(title);

      const controls = document.createElement("div");
      controls.style.display = "flex";
      controls.style.gap = "8px";
      controls.style.flexWrap = "wrap";

      const metricWrap = document.createElement("div");
      metricWrap.className = "eco-metric-tabs";
      [["block", "Blocks"], ["gas", "Gas (BX)"]].forEach(([k, label]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "eco-chip-btn" + (state.metric === k ? " is-active" : "");
        b.textContent = label;
        b.addEventListener("click", () => {
          state.metric = k;
          metricWrap.querySelectorAll(".eco-chip-btn").forEach((x) => x.classList.toggle("is-active", x === b));
          renderChart(card);
        });
        metricWrap.appendChild(b);
      });

      const rangeWrap = document.createElement("div");
      rangeWrap.className = "eco-range-tabs";
      ["7D", "14D", "30D"].forEach((r) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "eco-chip-btn" + (state.range === r ? " is-active" : "");
        b.textContent = r;
        b.addEventListener("click", () => {
          state.range = r;
          rangeWrap.querySelectorAll(".eco-chip-btn").forEach((x) => x.classList.toggle("is-active", x === b));
          renderChart(card);
        });
        rangeWrap.appendChild(b);
      });

      controls.append(metricWrap, rangeWrap);
      toolbar.appendChild(controls);
      card.prepend(toolbar);
    }

    if (!card.querySelector(".eco-svg-frame")) {
      const frame = document.createElement("div");
      frame.className = "eco-svg-frame";
      const meta = document.createElement("div");
      meta.className = "eco-live-meta";
      card.append(frame, meta);
    }

    renderChart(card);
  }

  async function syncRealNetwork() {
    hydrateTokenIcons();
    state.points = loadHistory();
    mountChart();

    const [overview, latestBlock] = await Promise.all([
      safeJson("/api/network/overview"),
      safeJson("/api/blocks/latest")
    ]);

    state.overview = overview;
    state.latestBlock = latestBlock;

    if (overview && overview.status === "live" && overview.latestBlock !== null) {
      const prev = state.points[state.points.length - 1];
      if (!prev || prev.block !== overview.latestBlock) {
        state.points.push({
          t: Date.now(),
          block: overview.latestBlock,
          gasGwei: overview.gasPriceGwei
        });
        saveHistory(state.points);
      }
      const explorerSub = document.querySelector('[data-service-key="BX Explorer"] .row-secondary');
      if (explorerSub) explorerSub.textContent = `Block #${Number(overview.latestBlock).toLocaleString()} (Live)`;
    }

    const card = document.querySelector(".secondary-card:not(.ad-card)");
    if (card) renderChart(card);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      syncRealNetwork();
      setInterval(syncRealNetwork, 20000);
    });
  } else {
    syncRealNetwork();
    setInterval(syncRealNetwork, 20000);
  }
})();
