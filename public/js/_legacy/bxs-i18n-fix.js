(() => {
  const I18N = {
    en: {
      nav: { home: "Home", blocks: "Blocks", tx: "Transactions", bridge: "Bridge", gov: "Governance", docs: "Docs", explorer: "Explorer", wallet: "Wallet", validator: "Validator" },
      kpi: {
        marketCap: "BX Market Cap",
        circulating: "{val} BX Circulating",
        tx: "Transactions",
        lastUpdate: "Last updated just now · {tps} TPS",
        gas: "Med Gas Price",
        blockTime: "Avg block time: {sec}s",
        eco: "Ecosystem Activity Overview"
      }
    },
    ar: {
      nav: { home: "الرئيسية", blocks: "الكتل", tx: "المعاملات", bridge: "الجسر", gov: "الحوكمة", docs: "التوثيق", explorer: "المستكشف", wallet: "المحفظة", validator: "المدقق" },
      kpi: {
        marketCap: "القيمة السوقية لـ BX",
        circulating: "{val} من BX متداولة",
        tx: "المعاملات",
        lastUpdate: "آخر تحديث الآن · {tps} معاملة/ث",
        gas: "متوسط سعر الغاز",
        blockTime: "متوسط زمن الكتلة: {sec} ثوانٍ",
        eco: "نظرة عامة على نشاط المنظومة"
      }
    },
    fr: {
      nav: { home: "Accueil", blocks: "Blocs", tx: "Transactions", bridge: "Pont", gov: "Gouvernance", docs: "Docs", explorer: "Explorateur", wallet: "Portefeuille", validator: "Validateur" },
      kpi: {
        marketCap: "Capitalisation BX",
        circulating: "{val} BX en circulation",
        tx: "Transactions",
        lastUpdate: "Mis à jour à l’instant · {tps} TPS",
        gas: "Prix moyen du gaz",
        blockTime: "Temps moyen de bloc : {sec} s",
        eco: "Aperçu de l’activité de l’écosystème"
      }
    },
    es: {
      nav: { home: "Inicio", blocks: "Bloques", tx: "Transacciones", bridge: "Puente", gov: "Gobernanza", docs: "Docs", explorer: "Explorador", wallet: "Billetera", validator: "Validador" },
      kpi: {
        marketCap: "Cap. de mercado BX",
        circulating: "{val} BX en circulación",
        tx: "Transacciones",
        lastUpdate: "Actualizado ahora · {tps} TPS",
        gas: "Precio medio de gas",
        blockTime: "Tiempo medio de bloque: {sec} s",
        eco: "Resumen de actividad del ecosistema"
      }
    },
    de: {
      nav: { home: "Start", blocks: "Blöcke", tx: "Transaktionen", bridge: "Bridge", gov: "Governance", docs: "Docs", explorer: "Explorer", wallet: "Wallet", validator: "Validator" },
      kpi: {
        marketCap: "BX-Marktkapitalisierung",
        circulating: "{val} BX im Umlauf",
        tx: "Transaktionen",
        lastUpdate: "Gerade aktualisiert · {tps} TPS",
        gas: "Mittlerer Gaspreis",
        blockTime: "Ø Blockzeit: {sec} s",
        eco: "Übersicht der Ökosystem-Aktivität"
      }
    },
    "zh-CN": {
      nav: { home: "首页", blocks: "区块", tx: "交易", bridge: "跨链桥", gov: "治理", docs: "文档", explorer: "浏览器", wallet: "钱包", validator: "验证节点" },
      kpi: {
        marketCap: "BX 市值",
        circulating: "{val} BX 流通量",
        tx: "交易数",
        lastUpdate: "刚刚更新 · {tps} TPS",
        gas: "平均 Gas 费",
        blockTime: "平均出块时间：{sec} 秒",
        eco: "生态活跃度总览"
      }
    },
    ru: {
      nav: { home: "Главная", blocks: "Блоки", tx: "Транзакции", bridge: "Мост", gov: "Управление", docs: "Docs", explorer: "Обозреватель", wallet: "Кошелёк", validator: "Валидатор" },
      kpi: {
        marketCap: "Капитализация BX",
        circulating: "{val} BX в обращении",
        tx: "Транзакции",
        lastUpdate: "Обновлено только что · {tps} TPS",
        gas: "Средняя цена газа",
        blockTime: "Среднее время блока: {sec} с",
        eco: "Обзор активности экосистемы"
      }
    },
    ja: {
      nav: { home: "ホーム", blocks: "ブロック", tx: "取引", bridge: "ブリッジ", gov: "ガバナンス", docs: "ドキュメント", explorer: "エクスプローラー", wallet: "ウォレット", validator: "バリデーター" },
      kpi: {
        marketCap: "BX 時価総額",
        circulating: "循環供給量 {val} BX",
        tx: "トランザクション",
        lastUpdate: "たった今更新 · {tps} TPS",
        gas: "平均ガス代",
        blockTime: "平均ブロック時間: {sec}秒",
        eco: "エコシステム活動概要"
      }
    },
    hi: {
      nav: { home: "होम", blocks: "ब्लॉक", tx: "लेनदेन", bridge: "ब्रिज", gov: "गवर्नेंस", docs: "दस्तावेज़", explorer: "एक्सप्लोरर", wallet: "वॉलेट", validator: "वैलिडेटर" },
      kpi: {
        marketCap: "BX मार्केट कैप",
        circulating: "{val} BX प्रचलन में",
        tx: "लेनदेन",
        lastUpdate: "अभी अपडेट हुआ · {tps} TPS",
        gas: "औसत गैस शुल्क",
        blockTime: "औसत ब्लॉक समय: {sec} सेकंड",
        eco: "इकोसिस्टम गतिविधि अवलोकन"
      }
    }
  };

  function normalizeLang() {
    const raw = (document.documentElement.lang || localStorage.getItem("bxs_lang") || "en").toLowerCase();
    if (raw.startsWith("ar")) return "ar";
    if (raw.startsWith("fr")) return "fr";
    if (raw.startsWith("es")) return "es";
    if (raw.startsWith("de")) return "de";
    if (raw.startsWith("zh")) return "zh-CN";
    if (raw.startsWith("ru")) return "ru";
    if (raw.startsWith("ja")) return "ja";
    if (raw.startsWith("hi")) return "hi";
    return "en";
  }

  function applySectionTranslations() {
    const lang = normalizeLang();
    const pack = I18N[lang] || I18N.en;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

    // 1) روابط القائمة الجانبية / العلوية
    document.querySelectorAll("#navLinks a, .nav-links a").forEach((a) => {
      const href = (a.getAttribute("href") || "").toLowerCase();
      if (href.includes("index")) a.textContent = pack.nav.home;
      else if (href.includes("block")) a.textContent = pack.nav.blocks;
      else if (href.includes("tx") || href.includes("explorer")) a.textContent = pack.nav.tx;
      else if (href.includes("bridge")) a.textContent = pack.nav.bridge;
      else if (href.includes("governance")) a.textContent = pack.nav.gov;
      else if (href.includes("docs")) a.textContent = pack.nav.docs;
      else if (href.includes("wallet")) a.textContent = pack.nav.wallet;
      else if (href.includes("validator")) a.textContent = pack.nav.validator;
    });

    // 2) بطاقات المؤشرات (KPI) + قوالب الأرقام الفرعية
    document.querySelectorAll(".primary-card, .card").forEach((card) => {
      const label = card.querySelector(".primary-label");
      const sub = card.querySelector(".primary-sub");
      if (!label) return;
      const key = (label.dataset.i18nKey || label.textContent || "").trim().toUpperCase();

      if (key.includes("MARKET CAP") || key.includes("القيمة السوقية")) {
        label.dataset.i18nKey = "MARKET CAP";
        label.textContent = pack.kpi.marketCap;
        if (sub) {
          const m = (sub.dataset.raw || sub.textContent || "").match(/([\d.,]+[KMB]?)/i);
          if (m) {
            sub.dataset.raw = sub.dataset.raw || sub.textContent;
            sub.textContent = pack.kpi.circulating.replace("{val}", m[1]);
          }
        }
      } else if (key.includes("TRANSACTIONS") || key.includes("المعاملات")) {
        label.dataset.i18nKey = "TRANSACTIONS";
        label.textContent = pack.kpi.tx;
        if (sub) {
          const m = (sub.dataset.raw || sub.textContent || "").match(/([\d.]+)\s*TPS/i);
          if (m) {
            sub.dataset.raw = sub.dataset.raw || sub.textContent;
            sub.textContent = pack.kpi.lastUpdate.replace("{tps}", m[1]);
          }
        }
      } else if (key.includes("GAS") || key.includes("الغاز")) {
        label.dataset.i18nKey = "GAS";
        label.textContent = pack.kpi.gas;
        if (sub) {
          const m = (sub.dataset.raw || sub.textContent || "").match(/([\d.]+)/);
          if (m) {
            sub.dataset.raw = sub.dataset.raw || sub.textContent;
            sub.textContent = pack.kpi.blockTime.replace("{sec}", m[1]);
          }
        }
      }
    });

    // 3) عنوان Ecosystem Activity Overview (إلغاء uppercase القسري في العربية)
    const ecoTitle = document.querySelector(".secondary-card:not(.ad-card) .card-title-sm");
    if (ecoTitle) {
      ecoTitle.textContent = pack.kpi.eco;
      ecoTitle.style.textTransform = lang === "ar" ? "none" : "uppercase";
    }
  }

  const obs = new MutationObserver(() => applySectionTranslations());
  function boot() {
    applySectionTranslations();
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    document.addEventListener("click", (e) => {
      if (e.target.closest(".bxs-lang-item")) {
        setTimeout(applySectionTranslations, 30);
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
