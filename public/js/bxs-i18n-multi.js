(() => {
  const LANGS = ["en","ar","fr","es","de","tr","zh","ja","ko","ru"];
  const DICTS = {
    en: { ph: "Search block, tx, address, or service...", btn: "Search", footer: "BxScan · Unified Design System for BXS Network" },
    ar: { ph: "ابحث بالكتلة أو المعاملة أو العنوان أو الخدمة...", btn: "بحث", footer: "BxScan · نظام تصميم موحد لجميع خدمات BXS Network" }
  };
  function applyLang(lang) {
    const code = LANGS.includes(lang) ? lang : "en";
    const isRtl = code === "ar";
    document.documentElement.lang = code;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
    document.body.dir = isRtl ? "rtl" : "ltr";
    localStorage.setItem("bxs_lang", code);
    const d = DICTS[code] || DICTS.en;
    document.querySelectorAll("input.search-input, #bxs-search-input").forEach((el) => { if (!el.dataset.lockedPh) el.placeholder = d.ph; });
    document.querySelectorAll("button.search-btn").forEach((b) => { if (!b.querySelector("svg")) b.textContent = d.btn; });
    const f = document.querySelector("footer.footer .container");
    if (f) f.textContent = d.footer;
  }
  function mount() {
    if (document.getElementById("bxs-lang-select")) return;
    const h = document.querySelector("header .container, header.navbar-inner, header");
    if (!h) return;
    const s = document.createElement("select");
    s.id = "bxs-lang-select";
    s.style.cssText = "background:#03464F;color:#EAF8F9;border:1px solid rgba(23,184,196,.4);padding:4px 8px;font-size:12px;margin-inline-start:8px;cursor:pointer;";
    LANGS.forEach((c) => { const o = document.createElement("option"); o.value = c; o.textContent = c.toUpperCase(); s.appendChild(o); });
    const saved = localStorage.getItem("bxs_lang") || "en";
    s.value = LANGS.includes(saved) ? saved : "en";
    s.addEventListener("change", () => applyLang(s.value));
    h.appendChild(s);
    applyLang(s.value);
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", mount) : mount();
})();
