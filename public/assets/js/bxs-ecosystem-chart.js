(() => {
  const SERIES = {
    "7D": [
      { label: "D-6", tx: 18.2, blocks: 28400, active: 94 },
      { label: "D-5", tx: 19.6, blocks: 28510, active: 96 },
      { label: "D-4", tx: 18.9, blocks: 28490, active: 95 },
      { label: "D-3", tx: 21.4, blocks: 28620, active: 98 },
      { label: "D-2", tx: 20.8, blocks: 28580, active: 97 },
      { label: "D-1", tx: 22.9, blocks: 28710, active: 99 },
      { label: "Now", tx: 23.7, blocks: 28790, active: 99.98 }
    ],
    "14D": [
      { label: "1", tx: 14.1, blocks: 28100, active: 91 },
      { label: "2", tx: 15.4, blocks: 28160, active: 92 },
      { label: "3", tx: 14.9, blocks: 28140, active: 92 },
      { label: "4", tx: 16.8, blocks: 28250, active: 94 },
      { label: "5", tx: 17.2, blocks: 28290, active: 94 },
      { label: "6", tx: 16.5, blocks: 28240, active: 93 },
      { label: "7", tx: 18.2, blocks: 28400, active: 95 },
      { label: "8", tx: 19.1, blocks: 28470, active: 96 },
      { label: "9", tx: 18.5, blocks: 28430, active: 95 },
      { label: "10", tx: 20.4, blocks: 28550, active: 97 },
      { label: "11", tx: 21.0, blocks: 28600, active: 97 },
      { label: "12", tx: 20.2, blocks: 28540, active: 96 },
      { label: "13", tx: 22.4, blocks: 28690, active: 99 },
      { label: "14", tx: 23.7, blocks: 28790, active: 99.98 }
    ],
    "30D": [
      { label: "W1", tx: 13.8, blocks: 196000, active: 92 },
      { label: "W2", tx: 16.2, blocks: 198400, active: 95 },
      { label: "W3", tx: 19.5, blocks: 200100, active: 97 },
      { label: "W4", tx: 23.7, blocks: 201900, active: 99.98 }
    ]
  };

  function renderChart(card, range = "14D", customData = null) {
    const data = (customData && customData[range]) || SERIES[range] || SERIES["14D"];
    const maxTx = Math.max(...data.map((d) => d.tx), 1);

    let head = card.querySelector(".eco-head");
    if (!head) {
      const oldTitle = card.querySelector(".card-title-sm");
      head = document.createElement("div");
      head.className = "eco-head";
      if (oldTitle) head.appendChild(oldTitle);
      const controls = document.createElement("div");
      controls.className = "eco-controls";
      ["7D", "14D", "30D"].forEach((r) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "eco-range-btn" + (r === range ? " is-active" : "");
        btn.dataset.range = r;
        btn.textContent = r;
        btn.addEventListener("click", () => {
          controls.querySelectorAll(".eco-range-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderChart(card, r, customData);
        });
        controls.appendChild(btn);
      });
      head.appendChild(controls);
      card.prepend(head);
    }

    let wrap = card.querySelector(".eco-chart-wrap");
    if (!wrap) {
      const oldChart = card.querySelector(".chart-placeholder");
      if (oldChart) oldChart.remove();
      wrap = document.createElement("div");
      wrap.className = "eco-chart-wrap";
      wrap.innerHTML = `<div class="eco-bars" role="list"></div><div class="eco-tooltip" aria-live="polite"></div>`;
      card.appendChild(wrap);
    }

    const barsEl = wrap.querySelector(".eco-bars");
    const tipEl = wrap.querySelector(".eco-tooltip");
    barsEl.style.setProperty("--eco-cols", String(data.length));
    barsEl.innerHTML = "";

    const updateTip = (pt) => {
      tipEl.innerHTML = `<span><strong>${pt.label}</strong> · TX: <strong>${pt.tx}M</strong></span><span>Blocks: <strong>${pt.blocks.toLocaleString()}</strong> · Uptime: <strong>${pt.active}%</strong></span>`;
    };

    data.forEach((pt, idx) => {
      const col = document.createElement("div");
      col.className = "eco-bar-col";
      col.setAttribute("role", "listitem");

      const bar = document.createElement("button");
      bar.type = "button";
      bar.className = "eco-bar";
      bar.style.height = `${Math.max(12, Math.round((pt.tx / maxTx) * 100))}%`;
      bar.setAttribute("aria-label", `${pt.label}: ${pt.tx}M tx`);
      bar.addEventListener("mouseenter", () => updateTip(pt));
      bar.addEventListener("focus", () => updateTip(pt));
      bar.addEventListener("click", () => updateTip(pt));

      const lbl = document.createElement("span");
      lbl.className = "eco-bar-lbl";
      lbl.textContent = pt.label;

      col.append(bar, lbl);
      barsEl.appendChild(col);
      if (idx === data.length - 1) updateTip(pt);
    });
  }

  async function initEcosystemOverview() {
    const card = document.querySelector(".secondary-card:not(.ad-card)");
    if (!card) return;

    renderChart(card, "14D");

    try {
      const res = await fetch("/api/ecosystem/activity", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json && (json["7D"] || json["14D"] || json["30D"])) {
        const activeRange = card.querySelector(".eco-range-btn.is-active")?.dataset.range || "14D";
        renderChart(card, activeRange, json);
      }
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEcosystemOverview);
  } else {
    initEcosystemOverview();
  }
})();
