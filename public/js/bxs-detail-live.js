(() => {
  if (window.__BXS_DETAIL_LIVE_BSC__) return;
  window.__BXS_DETAIL_LIVE_BSC__ = true;

  const STYLE_ID = "bxs-bsc-detail-style";

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .bxs-header__bar > img:not(.bxs-brand img),
      .bxs-header__bar > .bxs-logo-mark:not(.bxs-brand .bxs-logo-mark),
      .bxs-header-actions > img,
      .bxs-header-actions > .bxs-logo-mark {
        display: none !important;
      }

      .bxs-bsc-wrap {
        max-width: 1040px;
        margin: 16px auto 36px;
        padding: 0 14px;
        color: #E6F4F5;
        font-family: inherit;
      }

      .bxs-bsc-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-bottom: 12px;
        margin-bottom: 12px;
        border-bottom: 1px solid rgba(23, 184, 196, 0.22);
      }

      .bxs-bsc-title-group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
      }

      .bxs-bsc-title {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
        color: #FFFFFF;
        letter-spacing: -0.01em;
      }

      .bxs-bsc-sub {
        font-size: 12px;
        color: #98C2C6;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      .bxs-bsc-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 600;
        background: #03464F;
        color: #17B8C4;
        border: 1px solid rgba(23, 184, 196, 0.32);
      }

      .bxs-bsc-tabs {
        display: flex;
        gap: 6px;
        margin-bottom: 12px;
        border-bottom: 1px solid rgba(23, 184, 196, 0.18);
      }

      .bxs-bsc-tab {
        appearance: none;
        background: transparent;
        border: 0;
        border-bottom: 2px solid transparent;
        padding: 9px 14px;
        font-size: 13px;
        font-weight: 600;
        color: #98C2C6;
        cursor: pointer;
      }

      .bxs-bsc-tab.is-active {
        color: #FFFFFF;
        border-bottom-color: #17B8C4;
      }

      .bxs-bsc-card {
        background: #03464F;
        border: 1px solid rgba(23, 184, 196, 0.25);
        border-radius: 10px;
        overflow: hidden;
      }

      .bxs-bsc-card__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 11px 16px;
        background: #022C32;
        border-bottom: 1px solid rgba(23, 184, 196, 0.2);
        font-size: 13px;
        font-weight: 700;
        color: #FFFFFF;
      }

      .bxs-bsc-rows {
        padding: 0 16px;
      }

      .bxs-bsc-row {
        display: grid;
        grid-template-columns: 150px minmax(0, 1fr);
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid rgba(23, 184, 196, 0.14);
        align-items: center;
        font-size: 13px;
      }

      .bxs-bsc-row:last-child {
        border-bottom: 0;
      }

      @media (max-width: 600px) {
        .bxs-bsc-row {
          grid-template-columns: 1fr;
          gap: 4px;
          padding: 11px 0;
        }
      }

      .bxs-bsc-label {
        color: #9CC5C9;
        font-weight: 500;
      }

      .bxs-bsc-val {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        color: #FFFFFF;
        font-weight: 600;
        word-break: break-all;
      }

      .bxs-bsc-mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 12.5px;
      }

      .bxs-bsc-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 12px 16px;
        background: #022C32;
        border-top: 1px solid rgba(23, 184, 196, 0.2);
      }

      .bxs-bsc-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 7px 12px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        text-decoration: none;
        border: 1px solid rgba(23, 184, 196, 0.35);
        background: #03464F;
        color: #E6F4F5;
        cursor: pointer;
      }

      .bxs-bsc-btn--primary {
        background: #17B8C4;
        border-color: #17B8C4;
        color: #022C32;
      }

      .bxs-bsc-pre {
        margin: 0;
        padding: 14px 16px;
        font-size: 12px;
        line-height: 1.55;
        color: #CFE9EB;
        background: #022C32;
        overflow-x: auto;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }

      .bxs-bsc-foot {
        margin-top: 10px;
        font-size: 12px;
        color: #98C2C6;
      }
    `;
    document.head.append(style);
  }

  function cleanHeaderDuplicates() {
    document.querySelectorAll("header, .bxs-header").forEach((header) => {
      const bar = header.querySelector(".bxs-header__bar");
      const brand = header.querySelector(".bxs-brand");
      const actions = header.querySelector(".bxs-header-actions");
      const keep = new Set([bar, brand, actions].filter(Boolean));

      header.querySelectorAll("img[src*='logo'], .bxs-logo-mark").forEach((el) => {
        if (brand && brand.contains(el)) return;
        const holder = el.closest("a, button, div, span") || el;
        if (holder !== brand && !keep.has(holder) && !holder.closest(".bxs-drawer")) {
          holder.remove();
        }
      });
    });
  }

  function detectKind() {
    const p = location.pathname.toLowerCase();
    const t = document.body?.innerText || "";
    if (p.includes("delegator") || /Delegator Profile/i.test(t)) return "delegator";
    if (p.includes("block") || /Produced Block/i.test(t)) return "block";
    return null;
  }

  async function fetchJsonSafe(urls) {
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const data = await res.json();
        if (data && typeof data === "object") return { data, source: url };
      } catch (_) {}
    }
    return null;
  }

  function fmtNum(val, suffix = "") {
    if (val == null || val === "") return "—";
    const n = Number(val);
    const out = Number.isFinite(n) ? n.toLocaleString() : String(val);
    return suffix ? `${out} ${suffix}` : out;
  }

  function rowHtml(label, value, mono = false, copyValue = "") {
    const copyBtn = copyValue
      ? `<button type="button" class="bxs-bsc-btn" data-copy="${encodeURIComponent(copyValue)}">Copy</button>`
      : "";
    return `
      <div class="bxs-bsc-row">
        <div class="bxs-bsc-label">${label}</div>
        <div class="bxs-bsc-val">
          <span class="${mono ? "bxs-bsc-mono" : ""}">${value}</span>
          ${copyBtn}
        </div>
      </div>
    `;
  }

  async function render(kind) {
    const params = new URLSearchParams(location.search);
    const address = params.get("address") || params.get("delegator") || "";
    const blockId = params.get("block") || params.get("height") || params.get("id") || "";

    const endpoints = [
      kind === "delegator" && address ? `/api/validator/delegator?address=${encodeURIComponent(address)}` : "",
      kind === "block" && blockId ? `/api/explorer/block?block=${encodeURIComponent(blockId)}` : "",
      "/api/network/telemetry",
      "/api/telemetry"
    ].filter(Boolean);

    const res = await fetchJsonSafe(endpoints);
    const payload = res?.data || {};
    const statusLabel = res ? "Live API" : "Telemetry Standby";

    const height = payload.height ?? payload.blockHeight ?? payload.latestBlock ?? "—";
    const validators = payload.validators ?? payload.activeValidators ?? "—";
    const tps = payload.tps ?? "—";

    const main = document.querySelector("main") || document.body;
    if (main.querySelector("[data-bxs-bsc-rendered='1']")) return;

    const wrap = document.createElement("section");
    wrap.className = "bxs-bsc-wrap";
    wrap.dataset.bxsBscRendered = "1";

    if (kind === "delegator") {
      const item = payload.delegator || payload.item || payload;
      const addr = address || item.address || "Not selected";
      const stake = fmtNum(item.stake ?? item.amount ?? payload.totalStake, "BXS");
      const share = item.share != null ? `${item.share}%` : "—";

      wrap.innerHTML = `
        <div class="bxs-bsc-head">
          <div class="bxs-bsc-title-group">
            <h1 class="bxs-bsc-title">Delegator Profile</h1>
            <span class="bxs-bsc-sub">${address ? address : "No address query"}</span>
          </div>
          <span class="bxs-bsc-pill">${statusLabel}</span>
        </div>

        <div class="bxs-bsc-tabs" role="tablist">
          <button type="button" class="bxs-bsc-tab is-active" data-tab="overview">Overview</button>
          <button type="button" class="bxs-bsc-tab" data-tab="raw">Telemetry JSON</button>
        </div>

        <div class="bxs-bsc-card" data-panel="overview">
          <div class="bxs-bsc-card__head"><span>Overview</span><span>BxScan Network</span></div>
          <div class="bxs-bsc-rows">
            ${rowHtml("Address", addr, true, address || "")}
            ${rowHtml("Stake", stake, true)}
            ${rowHtml("Share", share, true)}
            ${rowHtml("Network Height", height === "—" ? "—" : `#${fmtNum(height)}`, true)}
            ${rowHtml("Active Validators", fmtNum(validators), true)}
          </div>
          <div class="bxs-bsc-actions">
            <a class="bxs-bsc-btn bxs-bsc-btn--primary" href="/bx-validator/validator.html">Back to Validator</a>
            <a class="bxs-bsc-btn" href="/bx-wallet/wallet.html">Open Wallet</a>
            <a class="bxs-bsc-btn" href="/bx-explorer/explorer.html">Explorer</a>
          </div>
        </div>

        <div class="bxs-bsc-card" data-panel="raw" hidden>
          <div class="bxs-bsc-card__head"><span>Source</span><span>${res?.source || "none"}</span></div>
          <pre class="bxs-bsc-pre">${JSON.stringify({ address: addr, telemetry: payload }, null, 2)}</pre>
        </div>

        <p class="bxs-bsc-foot">
          ${address
            ? `Synced delegator query for ${address}.`
            : "Select a delegator from Validators with ?address= to load specific delegation metrics."}
        </p>
      `;
    } else {
      const item = payload.block || payload.item || payload;
      const blk = blockId || item.number || item.height || (height !== "—" ? String(height) : "Not selected");
      const reward = item.reward != null ? fmtNum(item.reward, "BXS") : "—";
      const age = item.age || (res ? `TPS ${fmtNum(tps)}` : "—");

      wrap.innerHTML = `
        <div class="bxs-bsc-head">
          <div class="bxs-bsc-title-group">
            <h1 class="bxs-bsc-title">Block</h1>
            <span class="bxs-bsc-sub">${blk === "Not selected" ? "No block query" : `#${blk}`}</span>
          </div>
          <span class="bxs-bsc-pill">${statusLabel}</span>
        </div>

        <div class="bxs-bsc-tabs" role="tablist">
          <button type="button" class="bxs-bsc-tab is-active" data-tab="overview">Overview</button>
          <button type="button" class="bxs-bsc-tab" data-tab="raw">Telemetry JSON</button>
        </div>

        <div class="bxs-bsc-card" data-panel="overview">
          <div class="bxs-bsc-card__head"><span>Overview</span><span>BxScan Network</span></div>
          <div class="bxs-bsc-rows">
            ${rowHtml("Block Height", blk === "Not selected" ? "Not selected" : `#${fmtNum(blk)}`, true, blockId || "")}
            ${rowHtml("Block Reward", reward, true)}
            ${rowHtml("Age / Throughput", age, true)}
            ${rowHtml("Validators", fmtNum(validators), true)}
            ${rowHtml("Latest Height", height === "—" ? "—" : `#${fmtNum(height)}`, true)}
          </div>
          <div class="bxs-bsc-actions">
            <a class="bxs-bsc-btn bxs-bsc-btn--primary" href="/bx-validator/validator.html">Back to Validator</a>
            <a class="bxs-bsc-btn" href="/bx-explorer/explorer.html">Open Explorer</a>
            <a class="bxs-bsc-btn" href="/bx-charts/charts.html">Charts</a>
          </div>
        </div>

        <div class="bxs-bsc-card" data-panel="raw" hidden>
          <div class="bxs-bsc-card__head"><span>Source</span><span>${res?.source || "none"}</span></div>
          <pre class="bxs-bsc-pre">${JSON.stringify({ block: blk, telemetry: payload }, null, 2)}</pre>
        </div>

        <p class="bxs-bsc-foot">
          ${blockId
            ? `Synced block query #${blockId}.`
            : "Showing network telemetry standby until a specific ?block= parameter is provided."}
        </p>
      `;
    }

    [...main.children].forEach((child) => {
      if (!child.classList?.contains("bxs-header") && !child.classList?.contains("bxs-drawer")) {
        child.style.display = "none";
      }
    });
    main.append(wrap);

    wrap.querySelectorAll(".bxs-bsc-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        wrap.querySelectorAll(".bxs-bsc-tab").forEach((b) => b.classList.toggle("is-active", b === btn));
        wrap.querySelectorAll("[data-panel]").forEach((p) => {
          p.hidden = p.dataset.panel !== target;
        });
      });
    });

    wrap.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const val = decodeURIComponent(btn.dataset.copy || "");
        if (!val) return;
        try {
          await navigator.clipboard?.writeText(val);
          const prev = btn.textContent;
          btn.textContent = "Copied";
          setTimeout(() => (btn.textContent = prev), 1200);
        } catch (_) {}
      });
    });
  }

  function boot() {
    injectStyles();
    cleanHeaderDuplicates();
    const kind = detectKind();
    if (kind) render(kind);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(cleanHeaderDuplicates, 400);
})();
