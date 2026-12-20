(() => {
  const API_BASE = window.BXS_API_BASE || "";

  async function apiGet(path) {
    const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function ensureStatusBar() {
    let bar = document.getElementById("bxsLiveStatusBar");
    if (bar) return bar;
    const host = document.querySelector("main") || document.body;
    bar = document.createElement("div");
    bar.id = "bxsLiveStatusBar";
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 14px;margin:0 0 12px;border-radius:10px;border:1px solid rgba(34,193,195,0.28);background:#043840;color:#e8f9fa;font-size:0.82rem;";
    bar.innerHTML = `<span id="bxsLiveText">جاري الاتصال بخدمات BXS...</span><button type="button" id="bxsLiveRefreshBtn" style="border:1px solid rgba(34,193,195,0.45);background:#065762;color:#fff;border-radius:7px;padding:4px 10px;cursor:pointer;font-size:0.78rem;">تحديث</button>`;
    host.prepend(bar);
    bar.querySelector("#bxsLiveRefreshBtn").addEventListener("click", refreshAll);
    return bar;
  }

  function wireSearchForm() {
    const input = document.querySelector(".search-input");
    const btn = document.querySelector(".search-btn");
    if (!input || !btn || btn.dataset.bxsWired) return;
    btn.dataset.bxsWired = "1";

    const runSearch = async () => {
      const q = input.value.trim();
      if (!q) return;
      if (/^0x[a-fA-F0-9]{40}$/.test(q)) {
        try {
          const data = await apiGet(`/api/wallets/summary?address=${encodeURIComponent(q)}`);
          alert(`Wallet: ${q}\nStatus: ${data.status}\nTx Count: ${data.txCount ?? "—"}`);
        } catch (e) {
          alert(`تعذر جلب بيانات المحفظة: ${e.message}`);
        }
      } else {
        window.location.href = `/bx-explorer/?q=${encodeURIComponent(q)}`;
      }
    };

    btn.addEventListener("click", (e) => { e.preventDefault(); runSearch(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); runSearch(); }
    });
  }

  async function refreshAll() {
    ensureStatusBar();
    wireSearchForm();
    const statusText = document.getElementById("bxsLiveText");

    try {
      const [health, overview] = await Promise.all([
        apiGet("/api/health/live"),
        apiGet("/api/network/overview").catch(() => null)
      ]);

      const rpcLive = health.rpc && health.rpc.connected;
      if (statusText) {
        statusText.textContent = rpcLive
          ? `متصل · Block #${Number(health.rpc.blockNumber).toLocaleString()} · Uptime ${health.uptimeSec}s`
          : `الخادم متصل · RPC: ${health.rpc ? health.rpc.status : "unconfigured"} · Uptime ${health.uptimeSec}s`;
      }

      if (overview && overview.latestBlock !== null) {
        const el = document.querySelector('[data-service-key="BX Explorer"] .row-secondary');
        if (el) el.textContent = `Block #${Number(overview.latestBlock).toLocaleString()} (Live)`;
      }
    } catch (e) {
      if (statusText) statusText.textContent = `انقطع الاتصال بالخدمة (${e.message})`;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      refreshAll();
      setInterval(refreshAll, 15000);
    });
  } else {
    refreshAll();
    setInterval(refreshAll, 15000);
  }
})();


function mountCoreModuleBxIcon() {
  const cards = document.querySelectorAll(".primary-card, .module-card, .card");
  cards.forEach((card) => {
    const title = (card.textContent || "").toLowerCase();
    if (!title.includes("core modules")) return;
    const boxes = card.querySelectorAll(".icon-box, .module-icon, .card-icon, [data-icon]");
    boxes.forEach((box) => {
      const txt = (box.textContent || "").trim().toUpperCase();
      if (txt === "BX" || box.querySelector("svg") === null) {
        const img = document.createElement("img");
        img.src = "/assets/tokens/bx.svg?v=20261220c";
        img.alt = "BX";
        img.className = "bxs-token-img";
        img.style.width = "28px";
        img.style.height = "28px";
        img.style.borderRadius = "50%";
        img.style.objectFit = "cover";
        img.style.display = "block";
        img.onerror = () => {
          img.remove();
          box.textContent = "BX";
        };
        box.innerHTML = "";
        box.appendChild(img);
      }
    });
  });
}

;(() => {
  const run = () => mountCoreModuleBxIcon();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
  setTimeout(run, 400);
})();
