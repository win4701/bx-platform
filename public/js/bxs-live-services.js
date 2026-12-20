(() => {
  const FALLBACK_SERIES = {
    "7D": [
      { label: "D-6", tx: 18.2, blocks: 28410, wallets: 412 },
      { label: "D-5", tx: 19.6, blocks: 28520, wallets: 428 },
      { label: "D-4", tx: 18.9, blocks: 28495, wallets: 435 },
      { label: "D-3", tx: 21.4, blocks: 28640, wallets: 451 },
      { label: "D-2", tx: 20.8, blocks: 28590, wallets: 462 },
      { label: "D-1", tx: 22.9, blocks: 28730, wallets: 479 },
      { label: "Now", tx: 23.7, blocks: 28810, wallets: 496 }
    ],
    "14D": [
      { label: "1", tx: 14.1, blocks: 28100, wallets: 340 },
      { label: "2", tx: 15.4, blocks: 28160, wallets: 352 },
      { label: "3", tx: 14.9, blocks: 28140, wallets: 359 },
      { label: "4", tx: 16.8, blocks: 28250, wallets: 374 },
      { label: "5", tx: 17.2, blocks: 28290, wallets: 381 },
      { label: "6", tx: 16.5, blocks: 28240, wallets: 388 },
      { label: "7", tx: 18.2, blocks: 28400, wallets: 404 },
      { label: "8", tx: 19.1, blocks: 28470, wallets: 418 },
      { label: "9", tx: 18.5, blocks: 28430, wallets: 425 },
      { label: "10", tx: 20.4, blocks: 28550, wallets: 441 },
      { label: "11", tx: 21.0, blocks: 28600, wallets: 458 },
      { label: "12", tx: 20.2, blocks: 28540, wallets: 469 },
      { label: "13", tx: 22.4, blocks: 28690, wallets: 484 },
      { label: "14", tx: 23.7, blocks: 28810, wallets: 496 }
    ],
    "30D": [
      { label: "W1", tx: 13.8, blocks: 196000, wallets: 310 },
      { label: "W2", tx: 16.2, blocks: 198400, wallets: 365 },
      { label: "W3", tx: 19.5, blocks: 200100, wallets: 428 },
      { label: "W4", tx: 23.7, blocks: 201900, wallets: 496 }
    ]
  };

  const state = {
    range: "14D",
    metric: "tx",
    series: FALLBACK_SERIES,
    source: "Baseline",
    selectedIndex: -1,
    services: {}
  };

  async function safeJson(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  function renderSvgChart(container) {
    const rows = state.series[state.range] || FALLBACK_SERIES["14D"];
    if (!rows.length) return;
    const idx = state.selectedIndex >= 0 && state.selectedIndex < rows.length ? state.selectedIndex : rows.length - 1;
    const metric = state.metric;
    const vals = rows.map((r) => Number(r[metric] || 0));
    const maxV = Math.max(...vals, 1);
    const minV = Math.min(...vals, 0);
    const span = Math.max(maxV - minV, 1);

    const W = 640;
    const H = 165;
    const padX = 24;
    const padTop = 16;
    const padBot = 28;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBot;

    const coords = rows.map((r, i) => {
      const x = padX + (rows.length === 1 ? plotW / 2 : (i / (rows.length - 1)) * plotW);
      const norm = (Number(r[metric] || 0) - minV) / span;
      const y = padTop + plotH - (0.15 + norm * 0.85) * plotH;
      return { x, y, r };
    });

    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const areaPts = `${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)}`;

    const frame = container.querySelector(".eco-svg-frame");
    const meta = container.querySelector(".eco-live-meta");

    const circles = coords.map((c, i) => {
      const active = i === idx;
      return `<g class="eco-pt" data-idx="${i}" style="cursor:pointer">
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${active ? 6 : 4}" fill="${active ? "#c6f065" : "#22C1C3"}" stroke="#022C32" stroke-width="1.5"/>
        <text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#9BBEC2" font-size="10">${c.r.label}</text>
      </g>`;
    }).join("");

    frame.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ecosystem Activity Overview Chart">
      <defs>
        <linearGradient id="bxsEcoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#22C1C3" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#22C1C3" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padTop + plotH}" x2="${W - padX}" y2="${padTop + plotH}" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
      <polygon points="${areaPts}" fill="url(#bxsEcoGrad)"/>
      <polyline points="${linePts}" fill="none" stroke="#22C1C3" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${circles}
    </svg>`;

    frame.querySelectorAll(".eco-pt").forEach((g) => {
      const onPick = () => {
        state.selectedIndex = Number(g.dataset.idx);
        renderSvgChart(container);
      };
      g.addEventListener("mouseenter", onPick);
      g.addEventListener("click", onPick);
    });

    const cur = coords[idx].r;
    const unit = metric === "tx" ? "M TX" : metric === "wallets" ? "K Wallets" : " Blocks";
    meta.innerHTML = `<span class="eco-live-dot">${state.source}</span>
      <span><strong>${cur.label}</strong>: ${cur[metric]}${unit} · TX ${cur.tx}M · Blocks ${Number(cur.blocks).toLocaleString()} · Wallets ${cur.wallets}K</span>`;
  }

  function mountChart() {
    const card = document.querySelector(".secondary-card:not(.ad-card)");
    if (!card) return;

    const oldPlaceholder = card.querySelector(".chart-placeholder, .eco-chart-wrap");
    if (oldPlaceholder) oldPlaceholder.remove();

    let toolbar = card.querySelector(".eco-toolbar");
    if (!toolbar) {
      const title = card.querySelector(".card-title-sm");
      toolbar = document.createElement("div");
      toolbar.className = "eco-toolbar";
      if (title) toolbar.appendChild(title);

      const controls = document.createElement("div");
      controls.style.display = "flex";
      controls.style.gap = "8px";
      controls.style.flexWrap = "wrap";

      const metricTabs = document.createElement("div");
      metricTabs.className = "eco-metric-tabs";
      [
        ["tx", "TX"],
        ["blocks", "Blocks"],
        ["wallets", "Wallets"]
      ].forEach(([key, lbl]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "eco-chip-btn" + (state.metric === key ? " is-active" : "");
        btn.textContent = lbl;
        btn.addEventListener("click", () => {
          state.metric = key;
          metricTabs.querySelectorAll(".eco-chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderSvgChart(card);
        });
        metricTabs.appendChild(btn);
      });

      const rangeTabs = document.createElement("div");
      rangeTabs.className = "eco-range-tabs";
      ["7D", "14D", "30D"].forEach((r) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "eco-chip-btn" + (state.range === r ? " is-active" : "");
        btn.textContent = r;
        btn.addEventListener("click", () => {
          state.range = r;
          state.selectedIndex = -1;
          rangeTabs.querySelectorAll(".eco-chip-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderSvgChart(card);
        });
        rangeTabs.appendChild(btn);
      });

      controls.append(metricTabs, rangeTabs);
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

    renderSvgChart(card);
  }

  function hydrateServiceCards(data) {
    if (!data) return;
    const setText = (sel, val) => {
      if (val === undefined || val === null) return;
      const el = document.querySelector(sel);
      if (el) el.textContent = String(val);
    };

    if (data.blocks && data.blocks.latestHeight) {
      setText('[data-service-key="BX Explorer"] .row-secondary', `Block #${Number(data.blocks.latestHeight).toLocaleString()}`);
    }
    if (data.wallets && data.wallets.activeCount !== undefined) {
      setText('[data-service-key="BX Wallet"] .row-secondary', `${Number(data.wallets.activeCount).toLocaleString()} active wallets`);
    }
    if (data.validators && data.validators.activeCount !== undefined) {
      setText('[data-service-key="BX Validator"] .row-secondary', `${data.validators.activeCount} validators live`);
    }
    if (data.bridge && data.bridge.adapters !== undefined) {
      setText('[data-service-key="BX Bridge"] .row-secondary', `${data.bridge.adapters} cross-chain networks`);
    }
    if (data.governance && data.governance.proposals !== undefined) {
      setText('[data-service-key="BX Governance"] .row-secondary', `${data.governance.proposals} active proposals`);
    }
  }

  async function syncLiveServices() {
    mountChart();

    const [eco, explorer, blocks, wallets, validators, bridge, governance] = await Promise.all([
      safeJson("/api/ecosystem/activity"),
      safeJson("/api/explorer/stats"),
      safeJson("/api/blocks/latest"),
      safeJson("/api/wallets/summary"),
      safeJson("/api/validators/stats"),
      safeJson("/api/bridge/stats"),
      safeJson("/api/governance/stats")
    ]);

    if (eco && (eco["7D"] || eco["14D"] || eco["30D"])) {
      state.series = Object.assign({}, FALLBACK_SERIES, eco);
      state.source = "Live API";
      const card = document.querySelector(".secondary-card:not(.ad-card)");
      if (card) renderSvgChart(card);
    }

    const merged = {
      blocks: blocks || (explorer && explorer.blocks),
      wallets: wallets || (explorer && explorer.wallets),
      validators: validators || (explorer && explorer.validators),
      bridge: bridge || (explorer && explorer.bridge),
      governance: governance || (explorer && explorer.governance)
    };
    hydrateServiceCards(merged);
    window.BXS_LIVE = { state, refresh: syncLiveServices };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncLiveServices);
  } else {
    syncLiveServices();
  }
})();


function hydrateTokenIcons() {
  if (!window.BXS_TOKENS) return;
  document.querySelectorAll("[data-token]").forEach((el) => {
    const sym = el.getAttribute("data-token");
    el.innerHTML = "";
    el.appendChild(window.BXS_TOKENS.img(sym, sym));
  });
}

;(() => { const run = () => hydrateTokenIcons(); if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run(); })();
