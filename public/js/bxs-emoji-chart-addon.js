(() => {
  const V = "20261222-emoji-chart1";

  const LENS_SVG = `<svg class="bxs-search-lens-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#022C32" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;

  const EMOJI_REGEX = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;

  function pickSvgForContext(text) {
    const t = text.toLowerCase();
    if (/deploy|module|grid|block|overview/.test(t)) return "grid-pulse.svg";
    if (/node|consensus|stake|chain|price|cap/.test(t)) return "node-ring.svg";
    if (/security|backup|shield|wexb|iso|identity/.test(t)) return "shield-check.svg";
    return "spark-beam.svg";
  }

  function replaceEmojisWithSvg(root = document) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.parentElement) continue;
      if (n.parentElement.closest("script,style,textarea,input,code,pre")) continue;
      if (EMOJI_REGEX.test(n.nodeValue || "")) nodes.push(n);
      EMOJI_REGEX.lastIndex = 0;
    }

    nodes.forEach((textNode) => {
      const parent = textNode.parentElement;
      const ctxText = (parent?.closest(".card,.stat-card,.metric-card,.panel,section,header")?.textContent || "");
      const iconFile = pickSvgForContext(ctxText);
      const parts = (textNode.nodeValue || "").split(EMOJI_REGEX);
      const frag = document.createDocumentFragment();

      parts.forEach((part, idx) => {
        if (part) frag.appendChild(document.createTextNode(part));
        if (idx < parts.length - 1) {
          const img = document.createElement("img");
          img.className = "bxs-emoji-svg-replace";
          img.src = `/assets/icons/${iconFile}?v=${V}`;
          img.alt = "BXS Icon";
          img.title = iconFile.replace(".svg", "");
          img.dataset.bxsIconLabel = iconFile.replace(".svg", "");
          frag.appendChild(img);
        }
      });

      parent.replaceChild(frag, textNode);
    });
  }

  function enforceSearchSvg(root = document) {
    root.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar, [class*='search']").forEach((wrap) => {
      const input = wrap.querySelector("input");
      if (!input) return;
      const btn = wrap.querySelector("button, [type='submit'], [role='button']");
      if (!btn) return;
      btn.setAttribute("aria-label", "Search");
      btn.classList.add("bxs-search-btn-enforced");
      btn.innerHTML = LENS_SVG;
    });
  }

  function ensureServicePhotoBanner() {
    if (document.querySelector(".bxs-service-photo-banner")) return;
    const path = location.pathname.toLowerCase();
    const isServicePage = /\/bx-/.test(path) || path === "/" || path.endsWith("/index.html");
    if (!isServicePage) return;

    const moduleName = (path.match(/\/(bx-[a-z0-9-]+)/)?.[1] || "bx-portal")
      .replace("bx-", "BX ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    const banner = document.createElement("section");
    banner.className = "bxs-service-photo-banner";
    banner.setAttribute("aria-label", `${moduleName} Photo Banner`);
    banner.innerHTML = `
      <img class="bxs-service-photo-banner__img" src="/assets/icons/logo.png?v=${V}" alt="${moduleName} banner" onerror="this.style.display='none'" />
      <div class="bxs-service-photo-banner__meta">
        <span class="bxs-service-photo-banner__eyebrow">BXS NETWORK SERVICE</span>
        <strong class="bxs-service-photo-banner__title">${moduleName}</strong>
      </div>
      <span class="bxs-service-photo-banner__badge" data-bxs-svg-label="svg-verified">SVG Active</span>
    `;

    const pinned = document.querySelector(".bxs-pinned-banner");
    if (pinned && pinned.parentNode) {
      pinned.insertAdjacentElement("afterend", banner);
    } else {
      const main = document.querySelector("main") || document.body;
      main.prepend(banner);
    }
  }

  function mountBscStyleChart() {
    const host =
      document.querySelector("#bxs-bsc-chart") ||
      document.querySelector("[data-bxs-chart]") ||
      [...document.querySelectorAll(".card, section, div")].find((el) =>
        /ecosystem activity overview|price.*chart|chart/i.test((el.querySelector("h2,h3,.card-title")?.textContent || ""))
      );

    if (!host || host.dataset.bxsChartReady === "1") return;
    host.dataset.bxsChartReady = "1";

    const ranges = {
      "7D":  [0.76, 0.79, 0.78, 0.81, 0.83, 0.82, 0.842],
      "14D": [0.71, 0.74, 0.73, 0.77, 0.76, 0.80, 0.79, 0.82, 0.81, 0.842],
      "30D": [0.62, 0.65, 0.68, 0.64, 0.70, 0.73, 0.72, 0.78, 0.81, 0.842],
      "ALL": [0.28, 0.35, 0.42, 0.39, 0.55, 0.61, 0.58, 0.74, 0.79, 0.842]
    };

    const wrap = document.createElement("div");
    wrap.className = "bxs-bsc-chart-box";
    wrap.innerHTML = `
      <div class="bxs-bsc-chart__top">
        <div>
          <div class="bxs-bsc-chart__title">BX Daily Index (USD) Chart</div>
          <div class="bxs-bsc-chart__sub">Click or hover across the plot to inspect</div>
        </div>
        <div class="bxs-bsc-chart__controls">
          ${Object.keys(ranges).map((k, i) => `<button type="button" class="bxs-range-btn${i === 0 ? " is-active" : ""}" data-range="${k}">${k}</button>`).join("")}
          <button type="button" class="bxs-range-btn" data-export-csv="1">CSV</button>
        </div>
      </div>
      <div class="bxs-bsc-chart__canvas-wrap">
        <svg class="bxs-bsc-chart__svg" viewBox="0 0 640 220" preserveAspectRatio="none"></svg>
        <div class="bxs-bsc-chart__tooltip" hidden></div>
      </div>
    `;

    const existingCanvas = host.querySelector("canvas");
    if (existingCanvas) existingCanvas.replaceWith(wrap);
    else host.appendChild(wrap);

    const svg = wrap.querySelector(".bxs-bsc-chart__svg");
    const tip = wrap.querySelector(".bxs-bsc-chart__tooltip");
    let activeKey = "7D";

    function render(key) {
      activeKey = key;
      const series = ranges[key] || ranges["7D"];
      const min = Math.min(...series) * 0.92;
      const max = Math.max(...series) * 1.05;
      const w = 640, h = 220, padL = 44, padR = 14, padT = 16, padB = 26;

      const pts = series.map((val, i) => {
        const x = padL + (i / Math.max(1, series.length - 1)) * (w - padL - padR);
        const y = padT + (1 - (val - min) / Math.max(1e-6, max - min)) * (h - padT - padB);
        return { x, y, val };
      });

      const lineD = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(h - padB).toFixed(1)} L${pts[0].x.toFixed(1)},${(h - padB).toFixed(1)} Z`;

      const gridLines = [0, 0.5, 1].map((t) => {
        const y = padT + t * (h - padT - padB);
        const label = (max - t * (max - min)).toFixed(2);
        return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(23,184,196,0.16)" stroke-dasharray="3 3"/>
                <text x="6" y="${y + 4}" fill="#9CC2C6" font-size="10">$${label}</text>`;
      }).join("");

      svg.innerHTML = `
        <defs>
          <linearGradient id="bxsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#17B8C4" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#17B8C4" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaD}" fill="url(#bxsAreaGrad)"/>
        <path d="${lineD}" fill="none" stroke="#17B8C4" stroke-width="2.4"/>
        <line class="bxs-crosshair" x1="0" y1="${padT}" x2="0" y2="${h - padB}" stroke="rgba(233,247,248,0.55)" stroke-dasharray="4 3" opacity="0"/>
        <circle class="bxs-hover-dot" cx="0" cy="0" r="4.5" fill="#17B8C4" stroke="#022C32" stroke-width="2" opacity="0"/>
      `;

      const crosshair = svg.querySelector(".bxs-crosshair");
      const dot = svg.querySelector(".bxs-hover-dot");

      svg.onmousemove = (ev) => {
        const rect = svg.getBoundingClientRect();
        const relX = ((ev.clientX - rect.left) / rect.width) * w;
        const idx = Math.max(0, Math.min(pts.length - 1, Math.round(((relX - padL) / (w - padL - padR)) * (pts.length - 1))));
        const p = pts[idx];
        crosshair.setAttribute("x1", p.x);
        crosshair.setAttribute("x2", p.x);
        crosshair.setAttribute("opacity", "1");
        dot.setAttribute("cx", p.x);
        dot.setAttribute("cy", p.y);
        dot.setAttribute("opacity", "1");
        tip.hidden = false;
        tip.style.left = `${Math.min(72, Math.max(4, (p.x / w) * 100))}%`;
        tip.innerHTML = `<strong>${key} #${idx + 1}</strong><span>BX $${p.val.toFixed(3)}</span>`;
      };
      svg.onmouseleave = () => {
        crosshair.setAttribute("opacity", "0");
        dot.setAttribute("opacity", "0");
        tip.hidden = true;
      };
    }

    wrap.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        wrap.querySelectorAll("[data-range]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        render(btn.dataset.range);
      });
    });

    wrap.querySelector("[data-export-csv]")?.addEventListener("click", () => {
      const rows = ["range,index,value_usd", ...(ranges[activeKey] || []).map((v, i) => `${activeKey},${i + 1},${v}`)];
      const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `bxs-chart-${activeKey.toLowerCase()}.csv`;
      a.click();
    });

    render("7D");
  }

  function run() {
    replaceEmojisWithSvg(document);
    enforceSearchSvg(document);
    ensureServicePhotoBanner();
    mountBscStyleChart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }

  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      m.addedNodes.forEach((n) => {
        if (n.nodeType === 1) {
          replaceEmojisWithSvg(n);
          enforceSearchSvg(n);
        }
      });
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
