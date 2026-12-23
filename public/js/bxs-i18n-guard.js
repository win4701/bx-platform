(() => {
  if (window.__BXS_I18N_GUARD_V4__) return;
  window.__BXS_I18N_GUARD_V4__ = true;

  const BASE_LANG = "en";
  const SUPPORTED_LANGS = new Set(["en", "ar", "fr", "es", "de", "tr", "zh", "ja", "ko", "ru"]);
  const RTL_LANGS = new Set(["ar"]);

  const EXACT = {
    validator_search_ph: {
      en: "Search by validator address, block number, or delegator...",
      ar: "ابحث بعنوان المدقق أو رقم الكتلة أو المفوّض..."
    },
    validator_status_sub: {
      en: "Consensus node health & liveness",
      ar: "حالة عقدة الإجماع"
    },
    validator_stake_sub: {
      en: "Total staked across active validators",
      ar: "إجمالي الحصص المرهونة"
    },
    validator_blocks_sub: {
      en: "Blocks finalized successfully",
      ar: "الكتل المنتجة بنجاح"
    },
    validator_rewards_sub: {
      en: "Rewards available to claim",
      ar: "المكافآت المتاحة للمطالبة"
    },
    open_explorer: {
      en: "Open Explorer",
      ar: "افتح المستكشف"
    },
    view_all: {
      en: "View all",
      ar: "عرض الكل"
    },
    checkpoint_desc: {
      en: "Monitor checkpoints and sync state across live nodes.",
      ar: "راقب نقاط التفتيش وحالة المزامنة عبر عُقد مباشرة."
    }
  };

  const AR_TO_KEY = new Map();
  const EN_TO_KEY = new Map();
  for (const [key, pair] of Object.entries(EXACT)) {
    AR_TO_KEY.set(pair.ar, key);
    EN_TO_KEY.set(pair.en, key);
  }

  function resolveLang() {
    const q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase().slice(0, 2);
    const saved = (localStorage.getItem("bxs_lang") || localStorage.getItem("lang") || "").toLowerCase().slice(0, 2);
    const candidate = q || saved || BASE_LANG;
    const active = SUPPORTED_LANGS.has(candidate) ? candidate : BASE_LANG;
    try {
      if (!localStorage.getItem("bxs_lang")) localStorage.setItem("bxs_lang", BASE_LANG);
    } catch (_) {}
    return active;
  }

  function normalizeRelativeTime(text, lang) {
    if (lang === "ar") return text;
    return text
      .replace(/^منذ\s+(\d+)\s+ثانية$/u, "$1s ago")
      .replace(/^منذ\s+(\d+)\s+ثوانٍ?$/u, "$1s ago")
      .replace(/^منذ\s+(\d+)\s+دقيقة$/u, "$1m ago")
      .replace(/^منذ\s+(\d+)\s+دقائق$/u, "$1m ago");
  }

  function hideSubHeaderStrip() {
    if (!document.getElementById("bxs-hide-substrip-css")) {
      const s = document.createElement("style");
      s.id = "bxs-hide-substrip-css";
      s.textContent = `
        .bxs-subbar,
        .bxs-page-pill,
        .bxs-context-bar,
        [data-subbar],
        [data-bxs-substrip="1"] {
          display: none !important;
        }
      `;
      document.head.append(s);
    }

    const main = document.querySelector("main") || document.body;
    const first = main?.firstElementChild;
    if (!first) return;
    const txt = (first.textContent || "").trim();
    const looksLikeStrip =
      first.tagName !== "H1" &&
      !first.querySelector("input, form, table") &&
      txt.length > 0 &&
      txt.length <= 42 &&
      (first.offsetHeight || 0) <= 92 &&
      !/search|overview|latest/i.test(txt);

    if (looksLikeStrip && (first.querySelector("svg, img") || /^bx\s+/i.test(txt) || /portal/i.test(txt))) {
      first.dataset.bxsSubstrip = "1";
      first.style.display = "none";
    }
  }

  let running = false;
  function applyGuard() {
    if (running) return;
    running = true;
    try {
      const lang = resolveLang();
      const isRtl = RTL_LANGS.has(lang);

      if (document.documentElement.lang !== lang) document.documentElement.lang = lang;
      const targetDir = isRtl ? "rtl" : "ltr";
      if (document.documentElement.dir !== targetDir) document.documentElement.dir = targetDir;

      hideSubHeaderStrip();

      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || parent.closest("script, style, header, .bxs-header")) continue;
        const raw = node.nodeValue || "";
        const trimmed = raw.trim();
        if (!trimmed) continue;

        const key = AR_TO_KEY.get(trimmed) || EN_TO_KEY.get(trimmed);
        if (key && EXACT[key]) {
          const next = EXACT[key][lang] || EXACT[key][BASE_LANG];
          if (next && next !== trimmed) node.nodeValue = raw.replace(trimmed, next);
          continue;
        }

        const rel = normalizeRelativeTime(trimmed, lang);
        if (rel !== trimmed) node.nodeValue = raw.replace(trimmed, rel);
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        const ph = (el.getAttribute("placeholder") || "").trim();
        const key = AR_TO_KEY.get(ph) || EN_TO_KEY.get(ph);
        if (key && EXACT[key]) {
          el.setAttribute("placeholder", EXACT[key][lang] || EXACT[key][BASE_LANG]);
        }
        el.dir = isRtl ? "rtl" : "ltr";
        el.style.textAlign = isRtl ? "right" : "left";
      });
    } finally {
      running = false;
    }
  }

  function boot() {
    applyGuard();
    const obs = new MutationObserver(() => applyGuard());
    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["lang"]
    });
    document.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-lang], .bxs-lang-option, [lang]");
      if (!opt) return;
      const chosen = (opt.dataset.lang || opt.getAttribute("lang") || opt.textContent || "")
        .trim()
        .toLowerCase()
        .slice(0, 2);
      if (SUPPORTED_LANGS.has(chosen)) {
        try { localStorage.setItem("bxs_lang", chosen); } catch (_) {}
      }
      setTimeout(applyGuard, 120);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
