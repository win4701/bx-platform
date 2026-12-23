(() => {
  if (window.__BXS_I18N_GUARD_V2__) return;
  window.__BXS_I18N_GUARD_V2__ = true;

  const BASE_LANG = "en";
  const SUPPORTED_LANGS = new Set(["en", "ar", "fr", "es", "de", "tr", "zh", "ja", "ko", "ru"]);
  const RTL_LANGS = new Set(["ar"]);

  // القاموس المرجعي (en) يوحّد العبارات العربية القديمة إلى مفاتيح إنجليزية قياسية
  const AR_TO_EN_KEYS = {
    "BX Chain منصة إطلاق المشاريع والاكتتابات على": "launchpad_hero",
    "BX Launchpad — Project Launch & Token Sale Platform on BX Chain": "launchpad_hero",
    "ابحث باسم المشروع / فئة الإطلاق / جدول الاستحقاق": "launchpad_search",
    "Search by project, category, or vesting schedule": "launchpad_search",
    "إجمالي التمويل المحقق": "launchpad_raised_sub",
    "Total capital raised across verified launches": "launchpad_raised_sub",
    "جولات مفتوحة حالياً": "launchpad_sales_sub",
    "Active launchpad rounds currently live": "launchpad_sales_sub",
    "المستثمرون المؤهلون": "launchpad_participants_sub",
    "Verified KYC-eligible participants": "launchpad_participants_sub",
    "معدل اكتمال الجولات": "launchpad_success_sub",
    "Historical round completion rate": "launchpad_success_sub"
  };

  // جميع اللغات الـ10 مبنية على نفس المفاتيح المرجعية؛ en هو المقياس الافتراضي
  const LOCALES = {
    en: {
      launchpad_hero: "BX Launchpad — Project Launch & Token Sale Platform on BX Chain",
      launchpad_search: "Search by project, category, or vesting schedule",
      launchpad_raised_sub: "Total capital raised across verified launches",
      launchpad_sales_sub: "Active launchpad rounds currently live",
      launchpad_participants_sub: "Verified KYC-eligible participants",
      launchpad_success_sub: "Historical round completion rate"
    },
    ar: {
      launchpad_hero: "BX Chain منصة إطلاق المشاريع والاكتتابات على",
      launchpad_search: "ابحث باسم المشروع / فئة الإطلاق / جدول الاستحقاق",
      launchpad_raised_sub: "إجمالي التمويل المحقق",
      launchpad_sales_sub: "جولات مفتوحة حالياً",
      launchpad_participants_sub: "المستثمرون المؤهلون",
      launchpad_success_sub: "معدل اكتمال الجولات"
    },
    fr: {
      launchpad_hero: "BX Launchpad — Plateforme de lancement et de vente de tokens sur BX Chain",
      launchpad_search: "Rechercher par projet, catégorie ou calendrier d'acquisition",
      launchpad_raised_sub: "Capital total levé sur les lancements vérifiés",
      launchpad_sales_sub: "Sessions de lancement actives en direct",
      launchpad_participants_sub: "Participants éligibles KYC vérifiés",
      launchpad_success_sub: "Taux historique d'achèvement des tours"
    },
    es: {
      launchpad_hero: "BX Launchpad — Plataforma de lanzamiento y venta de tokens en BX Chain",
      launchpad_search: "Buscar por proyecto, categoría o calendario de desbloqueo",
      launchpad_raised_sub: "Capital total recaudado en lanzamientos verificados",
      launchpad_sales_sub: "Rondas de lanzamiento activas en vivo",
      launchpad_participants_sub: "Participantes elegibles con KYC verificado",
      launchpad_success_sub: "Tasa histórica de finalización de rondas"
    },
    de: {
      launchpad_hero: "BX Launchpad — Plattform für Projektstarts und Token-Sales auf BX Chain",
      launchpad_search: "Nach Projekt, Kategorie oder Vesting-Zeitplan suchen",
      launchpad_raised_sub: "Gesamtkapital über geprüfte Launches hinweg",
      launchpad_sales_sub: "Aktive Launchpad-Runden live",
      launchpad_participants_sub: "Geprüfte KYC-berechtigte Teilnehmer",
      launchpad_success_sub: "Historische Abschlussquote der Runden"
    },
    tr: {
      launchpad_hero: "BX Launchpad — BX Chain Üzerinde Proje Başlatma ve Token Satış Platformu",
      launchpad_search: "Proje, kategori veya kilit açılım takvimine göre ara",
      launchpad_raised_sub: "Doğrulanmış lansmanlarda toplanan toplam sermaye",
      launchpad_sales_sub: "Şu anda canlı olan aktif launchpad turları",
      launchpad_participants_sub: "KYC onaylı uygun katılımcılar",
      launchpad_success_sub: "Geçmiş tur tamamlama oranı"
    },
    zh: {
      launchpad_hero: "BX Launchpad — BX Chain 项目启动与代币发行平台",
      launchpad_search: "按项目、类别或解锁计划搜索",
      launchpad_raised_sub: "已验证发射累计募集资金",
      launchpad_sales_sub: "当前正在进行的发射轮次",
      launchpad_participants_sub: "已通过 KYC 的符合资格参与者",
      launchpad_success_sub: "历史轮次完成率"
    },
    ja: {
      launchpad_hero: "BX Launchpad — BX Chain 上のプロジェクトローンチ＆セール基盤",
      launchpad_search: "プロジェクト・カテゴリ・ベスティング日程で検索",
      launchpad_raised_sub: "検証済みローンチの累計調達額",
      launchpad_sales_sub: "現在開催中のローンチラウンド",
      launchpad_participants_sub: "KYC確認済みの参加対象ユーザー",
      launchpad_success_sub: "過去のラウンド完了率"
    },
    ko: {
      launchpad_hero: "BX Launchpad — BX Chain 프로젝트 런치 및 토큰 세일 플랫폼",
      launchpad_search: "프로젝트, 카테고리 또는 베스팅 일정으로 검색",
      launchpad_raised_sub: "검증된 런치 누적 모금액",
      launchpad_sales_sub: "현재 진행 중인 런치패드 라운드",
      launchpad_participants_sub: "KYC 인증된 참여 가능 사용자",
      launchpad_success_sub: "역대 라운드 완료율"
    },
    ru: {
      launchpad_hero: "BX Launchpad — Платформа запуска проектов и продаж токенов на BX Chain",
      launchpad_search: "Поиск по проекту, категории или графику вестинга",
      launchpad_raised_sub: "Общий объём привлечённых средств по проверенным запускам",
      launchpad_sales_sub: "Активные раунды лаунчпада в эфире",
      launchpad_participants_sub: "Верифицированные участники с пройденным KYC",
      launchpad_success_sub: "Исторический процент завершения раундов"
    }
  };

  const REVERSE_INDEX = new Map();
  for (const [key, enText] of Object.entries(LOCALES[BASE_LANG])) {
    REVERSE_INDEX.set(enText, key);
  }
  for (const [rawText, key] of Object.entries(AR_TO_EN_KEYS)) {
    REVERSE_INDEX.set(rawText, key);
  }
  for (const [lang, table] of Object.entries(LOCALES)) {
    if (lang === BASE_LANG) continue;
    for (const [key, text] of Object.entries(table)) {
      REVERSE_INDEX.set(text, key);
    }
  }

  function resolveLang() {
    const q = (new URLSearchParams(location.search).get("lang") || "").toLowerCase().slice(0, 2);
    const saved = (localStorage.getItem("bxs_lang") || localStorage.getItem("lang") || "").toLowerCase().slice(0, 2);
    const htmlLang = (document.documentElement.lang || "").toLowerCase().slice(0, 2);
    const candidate = q || saved || htmlLang || BASE_LANG;
    const active = SUPPORTED_LANGS.has(candidate) ? candidate : BASE_LANG;
    if (!saved && !q) {
      try { localStorage.setItem("bxs_lang", BASE_LANG); } catch (_) {}
    }
    return active;
  }

  function textFor(key, lang) {
    return LOCALES[lang]?.[key] ?? LOCALES[BASE_LANG][key];
  }

  let applying = false;
  function applyLocale() {
    if (applying) return;
    applying = true;
    try {
      const lang = resolveLang();
      const isRtl = RTL_LANGS.has(lang);

      if (document.documentElement.lang !== lang) document.documentElement.lang = lang;
      const desiredDir = isRtl ? "rtl" : "ltr";
      if (document.documentElement.dir !== desiredDir) document.documentElement.dir = desiredDir;

      const root = document.body || document.documentElement;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || parent.closest("script, style, header, .bxs-header")) continue;
        const trimmed = (node.nodeValue || "").trim();
        if (!trimmed) continue;
        const key = REVERSE_INDEX.get(trimmed);
        if (!key) continue;
        const nextText = textFor(key, lang);
        if (nextText && nextText !== trimmed) {
          node.nodeValue = node.nodeValue.replace(trimmed, nextText);
        }
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        const ph = (el.getAttribute("placeholder") || "").trim();
        const key = REVERSE_INDEX.get(ph);
        if (key) {
          const nextPh = textFor(key, lang);
          if (nextPh && nextPh !== ph) el.setAttribute("placeholder", nextPh);
        }
        el.style.textAlign = isRtl ? "right" : "left";
        el.dir = isRtl ? "rtl" : "ltr";
      });
    } finally {
      applying = false;
    }
  }

  function boot() {
    applyLocale();
    const obs = new MutationObserver(() => applyLocale());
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
      setTimeout(applyLocale, 100);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
