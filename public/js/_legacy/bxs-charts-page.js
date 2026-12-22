(() => {
  const LENS = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#022C32" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

  function fixSearchLens() {
    document.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar").forEach((box) => {
      const input = box.querySelector("input");
      const btn = box.querySelector("button, [type='submit']");
      if (!input || !btn) return;
      btn.style.fontSize = "0";
      btn.style.display = "inline-flex";
      btn.style.alignItems = "center";
      btn.style.justifyContent = "center";
      btn.style.background = "#17B8C4";
      btn.style.color = "#022C32";
      btn.innerHTML = LENS;
    });
  }

  function wireActivityOverviewToStandalonePage() {
    if (location.pathname.includes("/bx-charts/")) return;

    document.querySelectorAll(".card, .stat-card, .metric-card, section, div").forEach((el) => {
      const heading = (el.querySelector("h2, h3, .card-title")?.textContent || "").toLowerCase();
      if (!/ecosystem activity overview|activity overview/.test(heading)) return;

      // إزالة المخطط المزدوج المدمج داخل index.html لتبقى البطاقة رابطاً نظيفاً للصفحة المستقلة
      el.querySelectorAll(".bxs-bsc-chart-box").forEach((box) => box.remove());

      if (el.dataset.bxsOverviewWired === "1") return;
      el.dataset.bxsOverviewWired = "1";
      el.style.cursor = "pointer";
      el.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        location.href = "/bx-charts/charts.html";
      });

      const titleEl = el.querySelector("h2, h3, .card-title");
      if (titleEl && !titleEl.querySelector("a.bxs-chart-link")) {
        const a = document.createElement("a");
        a.href = "/bx-charts/charts.html";
        a.className = "bxs-chart-link";
        a.textContent = "Open Chart →";
        a.style.cssText = "margin-inline-start:10px;font-size:12px;color:#17B8C4;text-decoration:none;";
        titleEl.appendChild(a);
      }
    });
  }

  function hideStale404WhenHealthy() {
    fetch("/api/network/telemetry", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        window.__BXS_TELEMETRY__ = data;
        document.querySelectorAll("*").forEach((el) => {
          if (el.children.length > 0 || el.closest(".bxs-pinned-banner")) return;
          if (/HTTP\s*404|انقطع الاتصال بالخدمة/i.test(el.textContent || "")) {
            const box = el.closest(".banner, .alert, .status-banner, div") || el;
            box.style.display = "none";
          }
        });
      })
      .catch(() => {});
  }

  function initStandaloneChart() {
    const svg = document.getElementById("bxs-chart-svg");
    if (!svg) return;
    const tip = document.getElementById("bxs-chart-tip");

    const seriesMap = {
      "7D":  [0.76, 0.79, 0.78, 0.81, 0.83, 0.82, 0.842],
      "14D": [0.71, 0.74, 0.73, 0.77, 0.76, 0.80, 0.79, 0.82, 0.81, 0.842],
      "30D": [0.62, 0.65, 0.68, 0.64, 0.70, 0.73, 0.72, 0.78, 0.81, 0.842],
      "ALL": [0.28, 0.35, 0.42, 0.39, 0.55, 0.61, 0.58, 0.74, 0.79, 0.842]
    };

    let current = "7D";
    const w = 760, h = 280, padL = 56, padR = 18, padT = 20, padB = 34;

    function draw(key) {
      current = key;
      const vals = seriesMap[key] || seriesMap["7D"];
      const min = Math.min(...vals) * 0.92;
      const max = Math.max(...vals) * 1.05;

      const pts = vals.map((val, i) => {
        const x = padL + (i / Math.max(1, vals.length - 1)) * (w - padL - padR);
        const y = padT + (1 - (val - min) / Math.max(1e-6, max - min)) * (h - padT - padB);
        return { x, y, val };
      });

      const lineD = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const areaD = `${lineD} L${pts.at(-1).x.toFixed(1)},${(h - padB).toFixed(1)} L${pts[0].x.toFixed(1)},${(h - padB).toFixed(1)} Z`;

      const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + t * (h - padT - padB);
        const label = (max - t * (max - min)).toFixed(2);
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(23,184,196,0.16)" stroke-dasharray="3 3"/>
                <text x="8" y="${y + 4}" fill="#9CC2C6" font-size="11">$${label}</text>`;
      }).join("");

      svg.innerHTML = `
        <defs>
          <linearGradient id="bxsChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#17B8C4" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#17B8C4" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${yTicks}
        <path d="${areaD}" fill="url(#bxsChartGrad)"/>
        <path d="${lineD}" fill="none" stroke="#17B8C4" stroke-width="2.6"/>
        <line class="bxs-v-line" x1="0" y1="${padT}" x2="0" y2="${h - padB}" stroke="#E9F7F8" stroke-dasharray="4 3" opacity="0"/>
        <circle class="bxs-dot" cx="0" cy="0" r="5" fill="#17B8C4" stroke="#022C32" stroke-width="2" opacity="0"/>
      `;

      const vLine = svg.querySelector(".bxs-v-line");
      const dot = svg.querySelector(".bxs-dot");

      svg.onmousemove = (e) => {
        const r = svg.getBoundingClientRect();
        const relX = ((e.clientX - r.left) / r.width) * w;
        const idx = Math.max(0, Math.min(pts.length - 1, Math.round(((relX - padL) / (w - padL - padR)) * (pts.length - 1))));
        const p = pts[idx];
        vLine.setAttribute("x1", p.x); vLine.setAttribute("x2", p.x); vLine.setAttribute("opacity", "0.75");
        dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y); dot.setAttribute("opacity", "1");
        if (tip) {
          tip.hidden = false;
          tip.style.left = `${Math.min(78, Math.max(8, (p.x / w) * 100))}%`;
          tip.innerHTML = `<strong>${key} #${idx + 1}</strong><span>$${p.val.toFixed(3)}</span>`;
        }
      };
      svg.onmouseleave = () => {
        vLine.setAttribute("opacity", "0");
        dot.setAttribute("opacity", "0");
        if (tip) tip.hidden = true;
      };
    }

    document.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-range]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        draw(btn.dataset.range);
      });
    });

    document.querySelector("[data-export-csv]")?.addEventListener("click", () => {
      const vals = seriesMap[current] || seriesMap["7D"];
      const csv = ["range,point,usd", ...vals.map((v, i) => `${current},${i + 1},${v}`)].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `bx-activity-${current.toLowerCase()}.csv`;
      a.click();
    });

    draw("7D");
  }

  function run() {
    fixSearchLens();
    wireActivityOverviewToStandalonePage();
    hideStale404WhenHealthy();
    initStandaloneChart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }
})();
