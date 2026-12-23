(() => {
  if (window.__BXS_I18N_GUARD_V5__) return;
  window.__BXS_I18N_GUARD_V5__ = true;

  const BASE_LANG = "en";
  const SUPPORTED = new Set(["en", "ar", "fr", "es", "de", "tr", "zh", "ja", "ko", "ru"]);
  const RTL = new Set(["ar"]);

  const PAIR_MAP = [
    ["BX Chain Network & Consensus Dashboard", "BX Chain لوحة تحكم شبكة والإجماع"],
    ["Manage validator nodes, staking, and rewards on BX Chain", "BX Chain إدارة عُقد التحقق والمراهنة والمكافآت على"],
    ["Monitor response latency and sync uptime to avoid slashing penalties.", "راقب زمن الاستجابة ونسبة التزامن لتجنب عقوبات الخمول (Slashing)."],
    ["Monitor Network", "مراقبة الشبكة"],
    ["Open Explorer", "افتح المستكشف"],
    ["View all", "عرض الكل"],
    ["Latest finalized block", "آخر كتلة مؤكدة"],
    ["Voting quorum reached", "نصاب التصويت مكتمل"],
    ["Active validator nodes", "العُقد النشطة"],
    ["Pending mempool transactions", "المعاملات المعلقة"],
    ["Consensus node health & liveness", "حالة عقدة الإجماع"],
    ["Total staked across active validators", "إجمالي الحصص المرهونة"],
    ["Blocks finalized successfully", "الكتل المنتجة بنجاح"],
    ["Rewards available to claim", "المكافآت المتاحة للمطالبة"],
    ["Search by block number, validator, or checkpoint...", "ابحث برقم الكتلة / المدقق / نقطة التفتيش..."],
    ["Search by validator address, block number, or delegator...", "ابحث بعنوان المدقق / رقم الكتلة / المفوّض..."]
  ];

  const EN_TO_AR = new Map(PAIR_MAP);
  const AR_TO_EN = new Map(PAIR_MAP.map(([en, ar]) => [ar, en]));

  function getLang() {
    const q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase().slice(0, 2);
    const saved = (localStorage.getItem("bxs_lang") || localStorage.getItem("lang") || "").toLowerCase().slice(0, 2);
    const lang = SUPPORTED.has(q) ? q : (SUPPORTED.has(saved) ? saved : BASE_LANG);
    try { if (!saved && !q) localStorage.setItem("bxs_lang", BASE_LANG); } catch (_) {}
    return lang;
  }

  function convertRelativeTime(str, lang) {
    const s = str.trim();
    if (lang === "ar") {
      return s
        .replace(/^(\d+)s ago$/i, "منذ $1 ثانية")
        .replace(/^(\d+)m ago$/i, "منذ $1 دقيقة");
    }
    return s
      .replace(/^منذ\s+دقيقتين$/u, "2m ago")
      .replace(/^منذ\s+(\d+)\s+ثوان[ٍي]?$/u, "$1s ago")
      .replace(/^منذ\s+(\d+)\s+دقائق?$/u, "$1m ago");
  }

  function translateText(text, lang) {
    const trimmed = text.trim();
    if (!trimmed) return text;
    if (lang === "ar") {
      if (EN_TO_AR.has(trimmed)) return text.replace(trimmed, EN_TO_AR.get(trimmed));
      return text.replace(trimmed, convertRelativeTime(trimmed, "ar"));
    }
    if (AR_TO_EN.has(trimmed)) return text.replace(trimmed, AR_TO_EN.get(trimmed));
    return text.replace(trimmed, convertRelativeTime(trimmed, "en"));
  }

  function hideSubHeaderStrip() {
    const main = document.querySelector("main") || document.body;
    const first = main?.firstElementChild;
    if (!first) return;
    const txt = (first.textContent || "").trim();
    if (
      first.tagName !== "H1" &&
      !first.querySelector("input, form, table") &&
      txt.length > 0 &&
      txt.length <= 32 &&
      (first.offsetHeight || 0) <= 92 &&
      /^(bx\s+(chain|validator|launchpad|bridge|explorer)|bxscan portal)$/i.test(txt)
    ) {
      first.style.display = "none";
    }
  }

  let busy = false;
  function run() {
    if (busy) return;
    busy = true;
    try {
      const lang = getLang();
      const isRtl = RTL.has(lang);
      document.documentElement.lang = lang;
      document.documentElement.dir = isRtl ? "rtl" : "ltr";
      hideSubHeaderStrip();

      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!p || p.closest("script, style, header, .bxs-header")) continue;
        const next = translateText(n.nodeValue || "", lang);
        if (next !== n.nodeValue) n.nodeValue = next;
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        const ph = el.getAttribute("placeholder") || "";
        const next = translateText(ph, lang);
        if (next !== ph) el.setAttribute("placeholder", next);
        el.dir = isRtl ? "rtl" : "ltr";
        el.style.textAlign = isRtl ? "right" : "left";
      });
    } finally {
      busy = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }
  setTimeout(run, 300);
})();
