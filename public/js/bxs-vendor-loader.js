(() => {
  const V = "20261224-vendor1";
  const DEFAULT_MAP = {
    portal:     ["dayjs.min.js", "i18next.min.js", "chart.umd.min.js"],
    explorer:   ["dayjs.min.js", "axios.min.js", "chart.umd.min.js", "socket.io.min.js"],
    wallet:     ["dayjs.min.js", "axios.min.js", "crypto-js.min.js", "qrcode.min.js", "chart.umd.min.js"],
    validator:  ["dayjs.min.js", "axios.min.js", "socket.io.min.js", "chart.umd.min.js"],
    chain:      ["dayjs.min.js", "socket.io.min.js"],
    bridge:     ["dayjs.min.js", "axios.min.js", "socket.io.min.js"],
    governance: ["dayjs.min.js", "axios.min.js", "chart.umd.min.js"],
    launchpad:  ["dayjs.min.js", "axios.min.js", "chart.umd.min.js", "gsap.min.js"],
    identity:   ["dayjs.min.js", "crypto-js.min.js", "qrcode.min.js"],
    deploy:     ["dayjs.min.js", "axios.min.js", "crypto-js.min.js"],
    docs:       ["dayjs.min.js", "i18next.min.js"]
  };

  function detectService() {
    const attr = document.body?.dataset?.bxsService || document.documentElement?.dataset?.bxsService;
    if (attr) return attr.toLowerCase();
    const m = location.pathname.match(/\/bx-([a-z0-9_-]+)\//i);
    return m ? m[1].toLowerCase() : "portal";
  }

  function loadScript(src) {
    if (document.querySelector(`script[src^="${src}"]`)) return Promise.resolve();
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = `${src}?v=${V}`;
      s.defer = true;
      s.onload = resolve;
      s.onerror = resolve;
      document.head.appendChild(s);
    });
  }

  async function boot() {
    let registry = null;
    for (const candidate of ["/vendor/service-registry.mjs", "/js/service-registry.mjs"]) {
      try {
        registry = await import(`${candidate}?v=${V}`);
        break;
      } catch (_) {}
    }

    const service = detectService();
    const map = registry?.SERVICE_VENDOR_MAP || registry?.default?.vendorMap || DEFAULT_MAP;
    const files = map[service] || DEFAULT_MAP.portal;

    for (const file of files) {
      const clean = file.replace(/^\/?(vendor\/)?/, "");
      await loadScript(`/vendor/${clean}`);
    }
    window.dispatchEvent(new CustomEvent("bxs:vendor-ready", { detail: { service, files } }));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
