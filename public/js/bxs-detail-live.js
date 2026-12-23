(() => {
  if (window.__BXS_DETAIL_LIVE__) return;
  window.__BXS_DETAIL_LIVE__ = true;

  const PALETTE_STYLE_ID = "bxs-detail-live-style";

  function injectStyles() {
    if (document.getElementById(PALETTE_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = PALETTE_STYLE_ID;
    style.textContent = `
      .bxs-header__bar > img:not(.bxs-brand img),
      .bxs-header__bar > .bxs-logo-mark:not(.bxs-brand .bxs-logo-mark),
      .bxs-header-actions > img,
      .bxs-header-actions > .bxs-logo-mark {
        display: none !important;
      }
      .bxs-detail-shell {
        max-width: 960px;
        margin: 18px auto 32px;
        padding: 0 14px;
        display: grid;
        gap: 14px;
      }
      .bxs-detail-panel {
        background: #03464F;
        border: 1px solid rgba(23, 184, 196, 0.35);
        border-radius: 16px;
        padding: 18px;
        color: #E9F7F8;
        box-shadow: 0 10px 28px rgba(2, 44, 50, 0.35);
      }
      .bxs-detail-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
      }
      .bxs-detail-title {
        margin: 0;
        font-size: 24px;
        font-weight: 800;
        color: #FFFFFF;
      }
      .bxs-detail-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.45);
        color: #17B8C4;
      }
      .bxs-detail-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 10px;
      }
      .bxs-detail-kv {
        background: #022C32;
        border: 1px solid rgba(23, 184, 196, 0.22);
        border-radius: 12px;
        padding: 12px 14px;
      }
      .bxs-detail-kv small {
        display: block;
        color: #8FC2C7;
        font-size: 12px;
        margin-bottom: 4px;
      }
      .bxs-detail-kv strong {
        font-size: 15px;
        color: #FFFFFF;
        word-break: break-all;
      }
      .bxs-detail-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 14px;
      }
      .bxs-detail-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 9px 14px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 700;
        text-decoration: none;
        border: 1px solid rgba(23, 184, 196, 0.45);
        background: #022C32;
        color: #E9F7F8;
        cursor: pointer;
      }
      .bxs-detail-btn--primary {
        background: #17B8C4;
        color: #022C32;
        border-color: #17B8C4;
      }
      .bxs-detail-note {
        font-size: 13px;
        color: #B4D7DA;
        line-height: 1.6;
      }
    `;
    document.head.append(style);
  }

  function cleanHeaderDuplicates() {
    document.querySelectorAll(".bxs-header__bar").forEach((bar) => {
      const brand = bar.querySelector(".bxs-brand");
      const actions = bar.querySelector(".bxs-header-actions");
      [...bar.children].forEach((node) => {
        if (node !== brand && node !== actions && !node.classList.contains("bxs-drawer") && !node.classList.contains("bxs-drawer-backdrop")) {
          if (node.matches("img, svg") || node.querySelector?.("img[src*='logo']")) {
            node.remove();
          }
        }
      });
    });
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

  function detectPageKind() {
    const p = location.pathname.toLowerCase();
    const txt = document.body?.innerText || "";
    if (p.includes("delegator") || /Delegator Profile/i.test(txt)) return "delegator";
    if (p.includes("block") || /Produced Block/i.test(txt)) return "block";
    return null;
  }

  function formatStake(val) {
    if (val == null || val === "") return "—";
    const num = Number(val);
    return Number.isFinite(num) ? `${num.toLocaleString()} BXS` : String(val);
  }

  async function renderLiveDetail(kind) {
    const params = new URLSearchParams(location.search);
    const address = params.get("address") || params.get("delegator") || "";
    const blockId = params.get("block") || params.get("height") || params.get("id") || "";

    const telemetry = await fetchJsonSafe([
      kind === "delegator" && address ? `/api/validator/delegator?address=${encodeURIComponent(address)}` : "",
      kind === "block" && blockId ? `/api/explorer/block?block=${encodeURIComponent(blockId)}` : "",
      "/api/network/telemetry",
      "/api/telemetry"
    ].filter(Boolean));

    const payload = telemetry?.data || {};
    const liveHeight = payload.height ?? payload.blockHeight ?? payload.latestBlock ?? "—";
    const liveTps = payload.tps ?? "—";
    const liveValidators = payload.validators ?? payload.activeValidators ?? "—";

    const main = document.querySelector("main") || document.body;
    const oldLegacy = main.querySelectorAll("h1, h2, p, hr, br");
    let removedLegacy = false;

    const shell = document.createElement("section");
    shell.className = "bxs-detail-shell";
    shell.dataset.bxsLiveRendered = "1";

    if (kind === "delegator") {
      const item = payload.delegator || payload.item || payload;
      const resolvedAddr = address || item.address || "Not selected";
      const stake = formatStake(item.stake ?? item.amount ?? payload.totalStake);
      const share = item.share != null ? `${item.share}%` : "—";

      shell.innerHTML = `
        <div class="bxs-detail-panel">
          <div class="bxs-detail-top">
            <h1 class="bxs-detail-title">Delegator Profile</h1>
            <span class="bxs-detail-badge">${telemetry ? "Live API" : "Telemetry Standby"}</span>
          </div>
          <div class="bxs-detail-grid">
            <div class="bxs-detail-kv"><small>Address</small><strong>${resolvedAddr}</strong></div>
            <div class="bxs-detail-kv"><small>Stake</small><strong>${stake}</strong></div>
            <div class="bxs-detail-kv"><small>Share</small><strong>${share}</strong></div>
            <div class="bxs-detail-kv"><small>Network Height</small><strong>#${liveHeight}</strong></div>
          </div>
          <div class="bxs-detail-actions">
            <a class="bxs-detail-btn bxs-detail-btn--primary" href="/bx-validator/validator.html">Back to Validator</a>
            <a class="bxs-detail-btn" href="/bx-wallet/wallet.html">Open Wallet</a>
            <button type="button" class="bxs-detail-btn" id="bxs-copy-ref">Copy Address</button>
          </div>
          <p class="bxs-detail-note" style="margin-top:12px;">
            ${address
              ? `Synced delegator query for ${address}.`
              : `No ?address= parameter was provided; showing live network height (#${liveHeight}) and active validators (${liveValidators}).`}
          </p>
        </div>
      `;
    } else {
      const item = payload.block || payload.item || payload;
      const resolvedBlock = blockId || item.number || item.height || (liveHeight !== "—" ? String(liveHeight) : "Not selected");
      const reward = item.reward != null ? `${item.reward} BXS` : "—";
      const age = item.age || (telemetry ? `TPS ${liveTps}` : "—");

      shell.innerHTML = `
        <div class="bxs-detail-panel">
          <div class="bxs-detail-top">
            <h1 class="bxs-detail-title">Produced Block</h1>
            <span class="bxs-detail-badge">${telemetry ? "Live API" : "Telemetry Standby"}</span>
          </div>
          <div class="bxs-detail-grid">
            <div class="bxs-detail-kv"><small>Block</small><strong>#${resolvedBlock}</strong></div>
            <div class="bxs-detail-kv"><small>Reward</small><strong>${reward}</strong></div>
            <div class="bxs-detail-kv"><small>Age / Throughput</small><strong>${age}</strong></div>
            <div class="bxs-detail-kv"><small>Validators</small><strong>${liveValidators}</strong></div>
          </div>
          <div class="bxs-detail-actions">
            <a class="bxs-detail-btn bxs-detail-btn--primary" href="/bx-validator/validator.html">Back to Validator</a>
            <a class="bxs-detail-btn" href="/bx-explorer/explorer.html">Open Explorer</a>
            <button type="button" class="bxs-detail-btn" id="bxs-copy-ref">Copy Block</button>
          </div>
          <p class="bxs-detail-note" style="margin-top:12px;">
            ${blockId
              ? `Synced block query #${blockId}.`
              : `Showing latest network telemetry block #${liveHeight} until a specific ?block= query is selected.`}
          </p>
        </div>
      `;
    }

    if (!main.querySelector("[data-bxs-live-rendered='1']")) {
      // إخفاء الكتل النصية القديمة المكررة داخل main فقط مع الإبقاء على الهيدر والقائمة
      [...main.children].forEach((child) => {
        if (!child.classList?.contains("bxs-header") && !child.classList?.contains("bxs-drawer")) {
          child.style.display = "none";
          removedLegacy = true;
        }
      });
      if (!removedLegacy) main.innerHTML = "";
      main.append(shell);
    }

    const copyBtn = shell.querySelector("#bxs-copy-ref");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const val = kind === "delegator" ? (address || String(liveHeight)) : (blockId || String(liveHeight));
        try {
          await navigator.clipboard?.writeText(val);
          copyBtn.textContent = "Copied";
          setTimeout(() => (copyBtn.textContent = kind === "delegator" ? "Copy Address" : "Copy Block"), 1400);
        } catch (_) {}
      });
    }
  }

  function boot() {
    injectStyles();
    cleanHeaderDuplicates();
    const kind = detectPageKind();
    if (kind) renderLiveDetail(kind);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
  setTimeout(cleanHeaderDuplicates, 400);
})();
