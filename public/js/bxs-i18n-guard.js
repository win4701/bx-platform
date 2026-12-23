(() => {
  if (window.__BXS_I18N_GUARD_V3__) return;
  window.__BXS_I18N_GUARD_V3__ = true;

  const BASE_LANG = "en";
  const SUPPORTED_LANGS = new Set(["en", "ar", "fr", "es", "de", "tr", "zh", "ja", "ko", "ru"]);
  const RTL_LANGS = new Set(["ar"]);

  const CATALOG = {
    hero_portal: {
      en: "BXS Network & BxScan Unified Portal",
      ar: "بوابة BXS Network و BxScan الموحدة",
      fr: "Portail unifié BXS Network & BxScan",
      es: "Portal unificado de BXS Network y BxScan",
      de: "Einheitliches Portal für BXS Network & BxScan",
      tr: "BXS Network ve BxScan Birleşik Portalı",
      zh: "BXS Network 与 BxScan 统一门户",
      ja: "BXS Network & BxScan 統合ポータル",
      ko: "BXS Network 및 BxScan 통합 포털",
      ru: "Единый портал BXS Network и BxScan"
    },
    search_main: {
      en: "Search by Address / Txn Hash / Block / Token",
      ar: "ابحث بالعنوان / هاش المعاملة / الكتلة / الرمز",
      fr: "Rechercher par adresse / hash / bloc / jeton",
      es: "Buscar por dirección / hash / bloque / token",
      de: "Nach Adresse / Tx-Hash / Block / Token suchen",
      tr: "Adres / İşlem Hash / Blok / Token ile ara",
      zh: "按地址 / 交易哈希 / 区块 / 代币搜索",
      ja: "アドレス・Txハッシュ・ブロック・トークンで検索",
      ko: "주소 / 트랜잭션 해시 / 블록 / 토큰으로 검색",
      ru: "Поиск по адресу / хэшу / блоку / токену"
    },
    launchpad_hero: {
      en: "BX Launchpad — Project Launch & Token Sale Platform on BX Chain",
      ar: "BX Chain منصة إطلاق المشاريع والاكتتابات على",
      fr: "BX Launchpad — Plateforme de lancement et de vente de tokens sur BX Chain",
      es: "BX Launchpad — Plataforma de lanzamiento y venta de tokens en BX Chain",
      de: "BX Launchpad — Plattform für Projektstarts und Token-Sales auf BX Chain",
      tr: "BX Launchpad — BX Chain Üzerinde Proje Başlatma ve Token Satış Platformu",
      zh: "BX Launchpad — BX Chain 项目启动与代币发行平台",
      ja: "BX Launchpad — BX Chain 上のプロジェクトローンチ＆セール基盤",
      ko: "BX Launchpad — BX Chain 프로젝트 런치 및 토큰 세일 플랫폼",
      ru: "BX Launchpad — Платформа запуска проектов и продаж токенов на BX Chain"
    },
    launchpad_search: {
      en: "Search by project, category, or vesting schedule",
      ar: "ابحث باسم المشروع / فئة الإطلاق / جدول الاستحقاق",
      fr: "Rechercher par projet, catégorie ou calendrier d'acquisition",
      es: "Buscar por proyecto, categoría o calendario de desbloqueo",
      de: "Nach Projekt, Kategorie oder Vesting-Zeitplan suchen",
      tr: "Proje, kategori veya kilit açılım takvimine göre ara",
      zh: "按项目、类别或解锁计划搜索",
      ja: "プロジェクト・カテゴリ・ベスティング日程で検索",
      ko: "프로젝트, 카테고리 또는 베스팅 일정으로 검색",
      ru: "Поиск по проекту, категории или графику вестинга"
    },
    launchpad_raised_sub: {
      en: "Total capital raised across verified launches",
      ar: "إجمالي التمويل المحقق",
      fr: "Capital total levé sur les lancements vérifiés",
      es: "Capital total recaudado en lanzamientos verificados",
      de: "Gesamtkapital über geprüfte Launches hinweg",
      tr: "Doğrulanmış lansmanlarda toplanan toplam sermaye",
      zh: "已验证发射累计募集资金",
      ja: "検証済みローンチの累計調達額",
      ko: "검증된 런치 누적 모금액",
      ru: "Общий объём привлечённых средств по проверенным запускам"
    },
    launchpad_sales_sub: {
      en: "Active launchpad rounds currently live",
      ar: "جولات مفتوحة حالياً",
      fr: "Sessions de lancement actives en direct",
      es: "Rondas de lanzamiento activas en vivo",
      de: "Aktive Launchpad-Runden live",
      tr: "Şu anda canlı olan aktif launchpad turları",
      zh: "当前正在进行的发射轮次",
      ja: "現在開催中のローンチラウンド",
      ko: "현재 진행 중인 런치패드 라운드",
      ru: "Активные раунды лаунчпада в эфире"
    },
    launchpad_participants_sub: {
      en: "Verified KYC-eligible participants",
      ar: "المستثمرون المؤهلون",
      fr: "Participants éligibles KYC vérifiés",
      es: "Participantes elegibles con KYC verificado",
      de: "Geprüfte KYC-berechtigte Teilnehmer",
      tr: "KYC onaylı uygun katılımcılar",
      zh: "已通过 KYC 的符合资格参与者",
      ja: "KYC確認済みの参加対象ユーザー",
      ko: "KYC 인증된 참여 가능 사용자",
      ru: "Верифицированные участники с пройденным KYC"
    },
    launchpad_success_sub: {
      en: "Historical round completion rate",
      ar: "معدل اكتمال الجولات",
      fr: "Taux historique d'achèvement des tours",
      es: "Tasa histórica de finalización de rondas",
      de: "Historische Abschlussquote der Runden",
      tr: "Geçmiş tur tamamlama oranı",
      zh: "历史轮次完成率",
      ja: "過去のラウンド完了率",
      ko: "역대 라운드 완료율",
      ru: "Исторический процент завершения раундов"
    },
    latest_blocks: {
      en: "Latest Blocks",
      ar: "أحدث الكتل",
      fr: "Derniers blocs",
      es: "Últimos bloques",
      de: "Neueste Blöcke",
      tr: "Son Bloklar",
      zh: "最新区块",
      ja: "最新ブロック",
      ko: "최신 블록",
      ru: "Последние блоки"
    },
    latest_txs: {
      en: "Latest Transactions",
      ar: "أحدث المعاملات",
      fr: "Dernières transactions",
      es: "Últimas transacciones",
      de: "Neueste Transaktionen",
      tr: "Son İşlemler",
      zh: "最新交易",
      ja: "最新トランザクション",
      ko: "최신 트랜잭션",
      ru: "Последние транзакции"
    },
    view_all_blocks: {
      en: "View all blocks",
      ar: "عرض جميع الكتل",
      fr: "Voir tous les blocs",
      es: "Ver todos los bloques",
      de: "Alle Blöcke anzeigen",
      tr: "Tüm blokları gör",
      zh: "查看所有区块",
      ja: "すべてのブロックを表示",
      ko: "모든 블록 보기",
      ru: "Показать все блоки"
    },
    view_all_txs: {
      en: "View all transactions",
      ar: "عرض جميع المعاملات",
      fr: "Voir toutes les transactions",
      es: "Ver todas las transacciones",
      de: "Alle Transaktionen anzeigen",
      tr: "Tüm işlemleri gör",
      zh: "查看所有交易",
      ja: "すべてのトランザクションを表示",
      ko: "모든 트랜잭션 보기",
      ru: "Показать все транзакции"
    },
    overview: {
      en: "Overview",
      ar: "نظرة عامة",
      fr: "Aperçu",
      es: "Resumen",
      de: "Übersicht",
      tr: "Genel Bakış",
      zh: "概览",
      ja: "概要",
      ko: "개요",
      ru: "Обзор"
    },
    standby: {
      en: "Telemetry Standby",
      ar: "وضع الاستعداد للقياس",
      fr: "Télémétrie en veille",
      es: "Telemetría en espera",
      de: "Telemetrie im Standby",
      tr: "Telemetri Beklemede",
      zh: "遥测待机",
      ja: "テレメトリ待機中",
      ko: "텔레메트리 대기",
      ru: "Телеметрия в ожидании"
    },
    back_validator: {
      en: "Back to Validator",
      ar: "العودة إلى المدقق",
      fr: "Retour au validateur",
      es: "Volver al validador",
      de: "Zurück zum Validator",
      tr: "Doğrulayıcıya dön",
      zh: "返回验证节点",
      ja: "バリデーターへ戻る",
      ko: "검증인으로 돌아가기",
      ru: "Назад к валидатору"
    },
    open_wallet: {
      en: "Open Wallet",
      ar: "فتح المحفظة",
      fr: "Ouvrir le portefeuille",
      es: "Abrir billetera",
      de: "Wallet öffnen",
      tr: "Cüzdanı aç",
      zh: "打开钱包",
      ja: "ウォレットを開く",
      ko: "지갑 열기",
      ru: "Открыть кошелёк"
    },
    validator_sub: {
      en: "Manage validator nodes, staking, and rewards on BX Chain",
      ar: "إدارة عُقد التحقق والمراهنة والمكافآت على BX Chain",
      fr: "Gérer les validateurs, le staking et les récompenses sur BX Chain",
      es: "Gestiona validadores, staking y recompensas en BX Chain",
      de: "Validatoren, Staking und Belohnungen auf BX Chain verwalten",
      tr: "BX Chain üzerinde doğrulayıcıları, staking ve ödülleri yönetin",
      zh: "在 BX Chain 上管理验证节点、质押与奖励",
      ja: "BX Chain 上のバリデーター・ステーキング・報酬を管理",
      ko: "BX Chain에서 검증인, 스테이킹 및 보상 관리",
      ru: "Управление валидаторами, стейкингом и наградами в BX Chain"
    }
  };

  const PHRASE_TO_KEY = new Map();
  for (const [key, variants] of Object.entries(CATALOG)) {
    for (const text of Object.values(variants)) {
      if (text) PHRASE_TO_KEY.set(text.trim(), key);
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

  function translateValue(raw, lang) {
    const trimmed = (raw || "").trim();
    if (!trimmed) return raw;
    const key = PHRASE_TO_KEY.get(trimmed);
    if (!key) return raw;
    const next = CATALOG[key]?.[lang] ?? CATALOG[key]?.[BASE_LANG];
    if (!next || next === trimmed) return raw;
    return raw.replace(trimmed, next);
  }

  let applying = false;
  function applyAllPages() {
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
        const nextVal = translateValue(node.nodeValue, lang);
        if (nextVal !== node.nodeValue) node.nodeValue = nextVal;
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        const ph = el.getAttribute("placeholder") || "";
        const nextPh = translateValue(ph, lang);
        if (nextPh !== ph) el.setAttribute("placeholder", nextPh);
        el.style.textAlign = isRtl ? "right" : "left";
        el.dir = isRtl ? "rtl" : "ltr";
      });

      document.querySelectorAll("[title], [aria-label]").forEach((el) => {
        for (const attr of ["title", "aria-label"]) {
          const val = el.getAttribute(attr);
          if (!val) continue;
          const nextVal = translateValue(val, lang);
          if (nextVal !== val) el.setAttribute(attr, nextVal);
        }
      });
    } finally {
      applying = false;
    }
  }

  function boot() {
    applyAllPages();
    const obs = new MutationObserver(() => applyAllPages());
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
      setTimeout(applyAllPages, 100);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
