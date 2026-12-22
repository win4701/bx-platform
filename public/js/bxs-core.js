(() => {
  if (window.__BXS_CORE_BOOTED__) return;
  window.__BXS_CORE_BOOTED__ = true;

  const API = {
    telemetry: "/api/network/telemetry",
    marketCap: "/api/market-cap",
    search: "/api/search"
  };

  function hydrateTelemetryDom(data) {
    if (!data || typeof data !== "object") return;
    window.__BXS_TELEMETRY__ = data;

    const latestBlock = data?.blocks?.latest ?? data?.latestBlock ?? null;
    if (latestBlock !== null) {
      const blkText = `#${Number(latestBlock).toLocaleString()}`;
      document.querySelectorAll("[data-hdr-block], [data-kpi-block], [data-bxs-shell-live], [data-bxs-fix-live]").forEach((el) => {
        el.textContent = blkText;
      });
    }

    const tps = data?.tps ?? data?.network?.tps ?? null;
    if (tps !== null) {
      document.querySelectorAll("[data-hdr-tps]").forEach((el) => {
        el.textContent = String(tps);
      });
    }

    const tvl = data?.tvlUsd ?? data?.market?.tvlUsd ?? null;
    if (tvl !== null) {
      const tvlText = typeof tvl === "number" ? `$${tvl.toLocaleString()}` : String(tvl);
      document.querySelectorAll("[data-bxs-live-tvl], [data-kpi-tvl], [data-hdr-tvl]").forEach((el) => {
        el.textContent = tvlText;
      });
    }

    // إخفاء لافتة 404 القديمة إذا عادت الاستجابة بنجاح
    document.querySelectorAll("*").forEach((el) => {
      if (el.children.length > 0 || el.closest("[data-bxs-shell-banner]")) return;
      if (/HTTP\s*404|انقطع الاتصال بالخدمة/i.test(el.textContent || "")) {
        const box = el.closest(".banner, .alert, .status-banner, .bxs-card, section, div") || el;
        box.style.display = "none";
      }
    });

    window.dispatchEvent(new CustomEvent("bxs:telemetry", { detail: data }));
  }

  async function pollTelemetry() {
    try {
      const res = await fetch(API.telemetry, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      hydrateTelemetryDom(data);
    } catch (_) {}
  }

  async function runSearch(query) {
    const q = (query || "").trim();
    if (!q) return;

    try {
      const res = await fetch(`${API.search}?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      if (res.ok) {
        const payload = await res.json();
        const target = payload?.redirect || payload?.url;
        if (target) {
          location.href = target;
          return;
        }
      }
    } catch (_) {}

    if (/^0x[a-fA-F0-9]{40}$/.test(q)) {
      location.href = `/bx-explorer/explorer.html?address=${encodeURIComponent(q)}`;
    } else if (/^\d+$/.test(q)) {
      location.href = `/bx-explorer/explorer.html?block=${encodeURIComponent(q)}`;
    } else {
      location.href = `/bx-explorer/explorer.html?q=${encodeURIComponent(q)}`;
    }
  }

  function bindGlobalSearch() {
    document.querySelectorAll("form, .search-box, .search-wrap, .bxs-search-bar").forEach((wrap) => {
      if (wrap.dataset.bxsCoreSearch === "1") return;
      const input = wrap.querySelector("input[type='search'], input[type='text'], input:not([type])");
      if (!input) return;
      wrap.dataset.bxsCoreSearch = "1";

      if (wrap.tagName === "FORM") {
        wrap.addEventListener("submit", (e) => {
          e.preventDefault();
          runSearch(input.value);
        });
      }

      const btn = wrap.querySelector("button, [type='submit'], [role='button']");
      if (btn) {
        btn.addEventListener("click", (e) => {
          if (wrap.tagName !== "FORM") e.preventDefault();
          runSearch(input.value);
        });
      }

      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runSearch(input.value);
        }
      });
    });
  }

  function boot() {
    bindGlobalSearch();
    pollTelemetry();
    const timer = setInterval(pollTelemetry, 8000);
    window.addEventListener("beforeunload", () => clearInterval(timer), { once: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
