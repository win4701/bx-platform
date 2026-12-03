
/*!
 * BLOXIO Pages Registry
 * File: /public/bx/pages.js
 * Purpose: canonical page metadata, routes, navigation and asset references.
 * No DOM mutations, network requests, or automatic page initialization.
 * Browser: window.BX_PAGES / window.BX_APP.pages
 * CommonJS: module.exports
 */
(function (root) {
  "use strict";

  const VERSION = "2.0.0";
  const APP_NAME = "BLOXIO";

  const freeze = (value) => {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
    Object.keys(value).forEach((key) => freeze(value[key]));
    return Object.freeze(value);
  };

  const sharedAssets = freeze({
    styles: [
      "/assets/css/core/variables.css",
      "/assets/css/core/base.css",
      "/assets/css/core/components.css",
      "/assets/css/core/responsive.css"
    ],
    branding: {
      logo: "/assets/images/branding/logo.png",
      wordmark: "/assets/images/branding/bloxio.png"
    },
    manifest: "/manifest.json",
    icons: "/assets/icons/"
  });

  const pages = {
    wallet: {
      id: "wallet", title: "Wallet", path: "/index.html",
      file: "public/index.html", group: "core", status: "available",
      router: true, parent: null, children: ["p2p"],
      navigation: { desktop: true, mobile: true, label: "Wallet", order: 1, primary: true },
      summary: "المحفظة الرئيسية: الأرصدة والأصول والإيداع والسحب والتحويل والتبديل والمعاملات.",
      features: ["portfolio", "assets", "deposit", "withdraw", "transfer", "swap", "transactions", "analytics"],
      styles: ["/assets/css/pages/wallet.css"],
      styleIntegration: "not-linked",
      scripts: [
        { path: "/bx/wallet.js", loaded: true, role: "wallet controller" },
        { path: "/bx/swap.js", loaded: true, role: "swap controller" }
      ],
      dom: {
        root: ["app"],
        assets: ["walletAssetsContainer", "walletAssetSearch", "walletTransactions"],
        charts: ["walletAllocationChart", "walletDistributionChart", "walletActivityScore"],
        quickActions: ["walletQuickSheet", "walletQuickAssetName", "walletQuickDeposit", "walletQuickWithdraw", "walletQuickTransfer", "walletQuickSwap"],
        transfer: ["transferPanel", "transferAsset", "transferUser", "transferAmount", "submitTransferBtn", "transferStatus"],
        balances: ["bal-bx", "bal-xbc"]
      }
    },

    market: {
      id: "market", title: "Market", path: "/pages/market.html",
      file: "public/pages/market.html", group: "trading", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: true, mobile: true, label: "Market", order: 2, primary: true },
      summary: "سوق الأصول والأزواج مع البحث والأسعار والإحصاءات والرسم البياني ودفتر الأوامر.",
      features: ["crypto", "commodities", "pair-selector", "search", "statistics", "chart", "buy-sell", "orderbook", "history"],
      styles: ["/assets/css/pages/market.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/market.js", loaded: true, role: "market controller" },
        { path: "/bx/trade.js", loaded: true, role: "trade interface" }
      ],
      dom: {
        root: ["market", "app"],
        selectors: ["marketBaseAssets", "marketPairAssets", "marketPairsTitle", "marketPairsCount", "marketSearch"],
        stats: ["marketPair", "marketPrice", "marketChange", "marketVolume", "spread"],
        chart: ["marketChart", "marketTooltip"],
        trading: ["tradeBox", "tradeTitle", "buyTab", "sellTab", "orderAmount", "orderPrice", "orderTotal", "actionBtn"],
        orderbook: ["orderBookGrid"],
        history: ["tradeHistoryGrid"]
      },
      notes: ["قائمة أزواج السوق ومصدر الأسعار مسؤولية محرك السوق؛ لا يثبت هذا السجل توفر تغذية أسعار حية."]
    },

    trade: {
      id: "trade", title: "Trade", path: "/pages/trade.html",
      file: "public/pages/trade.html", group: "trading", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Trade", primary: false },
      summary: "واجهة التداول الفوري مع اختيار الزوج والرسم البياني ودفتر الأوامر وإدخال الأوامر.",
      features: ["spot", "pair-selector", "chart", "orderbook", "buy-sell", "market-pairs", "recent-trades", "account-activity"],
      styles: ["/assets/css/pages/trade.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/market.js", loaded: true, role: "market data and pair controller" },
        { path: "/bx/trade.js", loaded: true, role: "trade interface controller" }
      ],
      dom: {
        root: ["app"],
        pair: ["tradePairSelect", "tradeBaseIcon", "tradePairQuickList", "tradeContractLabel", "marketPair"],
        stats: ["marketPrice", "marketChange", "marketVolume", "spread", "marketConnectionStatus"],
        chart: ["marketChart", "marketTooltip", "marketTrend"],
        orderbook: ["orderBookGrid"],
        orderEntry: ["tradeBox", "buyTab", "sellTab", "bxOrderType", "bxTimeInForce", "orderPrice", "orderAmount", "bxTradePercent", "orderTotal", "bxTradeAvailable", "actionBtn", "marketStatus"],
        markets: ["marketSearch", "bxQuotePicker", "bxQuoteTrigger", "bxQuoteValue", "bxQuoteMenu", "bxMarketQuote", "marketPairAssets", "bxMarketEmpty"],
        history: ["tradeHistoryGrid", "tradeActivityEmpty"]
      },
      notes: ["وضع Futures في واجهة Trade معلن كمعاينة فقط؛ لا يوجد في هذا السجل إثبات لاتصال محرك هامش أو API أوامر Futures."]
    },

    casino: {
      id: "casino", title: "Casino", path: "/pages/casino.html",
      file: "public/pages/casino.html", group: "play", status: "available",
      router: true, parent: null, children: ["game"],
      navigation: { desktop: true, mobile: true, label: "Casino", order: 3, primary: true },
      summary: "ردهة الكازينو وكتالوج الألعاب.",
      features: ["game-catalogue", "categories", "featured-games", "launch-game"],
      styles: ["/assets/css/pages/casino.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/casino.js", loaded: true, role: "casino controller" },
        { path: "/vendor/pixi.js", loaded: true, role: "graphics runtime" },
        { path: "/vendor/gsap.min.js", loaded: true, role: "animation runtime" },
        { path: "/vendor/howler.min.js", loaded: true, role: "audio runtime" },
        { path: "/vendor/chart.games.js", loaded: true, role: "game chart runtime" }
      ],
      dom: { knownSelectors: ["casinoGamesGrid", "casinoGameView", "casinoGameContainer"] },
      notes: ["تحقق من عدم تحميل محرك Casino مرتين إذا تم استيراده من مدخل آخر."]
    },

    game: {
      id: "game", title: "Game", path: "/pages/game.html",
      file: "public/pages/game.html", group: "play", status: "available",
      router: true, parent: "casino", children: [],
      navigation: { desktop: false, mobile: false, label: "Game", primary: false },
      query: { game: "معرّف اللعبة المستخدم لاختيار اللعبة من الكتالوج" },
      summary: "صفحة تشغيل اللعبة المنطلقة من كتالوج Casino.",
      features: ["game-launch", "session", "controls", "history"],
      styles: ["/assets/css/pages/casino.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/game.js", loaded: true, role: "game runtime" },
        { path: "/vendor/pixi.js", loaded: true, role: "graphics runtime" },
        { path: "/vendor/gsap.min.js", loaded: true, role: "animation runtime" },
        { path: "/vendor/howler.min.js", loaded: true, role: "audio runtime" },
        { path: "/vendor/chart.games.js", loaded: true, role: "game chart runtime" }
      ],
      dom: { root: ["casinoGameContainer", "casinoRuntimeStatus"] }
    },

    mining: {
      id: "mining", title: "Mining", path: "/pages/mining.html",
      file: "public/pages/mining.html", group: "earn", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: true, mobile: true, label: "Mining", order: 4, primary: true },
      summary: "لوحة التعدين: العملات والخطط والاشتراك والمركز النشط والمكافآت والسجل.",
      features: ["coin-tabs", "plans", "subscribe", "active-position", "yield", "progress", "claim", "history"],
      supportedCoinTabs: ["BX", "ETC", "LTC", "TRX", "BNB", "SOL", "XRP", "USDC", "DOGE", "TON"],
      styles: ["/assets/css/pages/mining.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/mining.js", loaded: true, role: "mining controller" },
        { path: "/bx/wallet.js", loaded: true, role: "wallet balance integration" }
      ],
      dom: {
        root: ["app"],
        grid: ["miningGrid", "miningTabs", "miningStatus", "miningToast"],
        active: ["miningActivePanel", "miningActiveBadge", "miningActiveName", "miningActiveHash", "miningActiveDaily", "miningPendingReward", "miningTotalClaimed", "miningProgressText", "miningProgressFill", "miningProgressHint"],
        subscribe: ["miningSubscribePanel", "miningSelectedPlanTitle", "miningSelectedPlanMeta", "miningAvailableBalance", "miningAmountInput", "miningSubSummary", "confirmMiningSubscribeBtn", "closeMiningSubscribePanel"],
        actions: ["claimMiningRewardBtn", "cancelMiningPlanBtn", "miningRefreshBtn"],
        history: ["miningHistoryList"]
      }
    },

    airdrop: {
      id: "airdrop", title: "Airdrop", path: "/pages/airdrop.html",
      file: "public/pages/airdrop.html", group: "earn", status: "available",
      router: true, parent: null, children: ["reward"],
      navigation: { desktop: false, mobile: false, label: "Airdrop", primary: false },
      summary: "مركز Airdrop للمهام والإحالة والمطالبة بالمكافآت.",
      features: ["task-center", "claim-reward", "referral-link", "invite-stats", "earned-bx", "rank"],
      styles: ["/assets/css/pages/airdrop.css"],
      styleIntegration: "not-linked",
      scripts: [
        { path: "/bx/airdrop.js", loaded: false, role: "airdrop controller", note: "الملف موجود في المشروع لكنه غير مستورد في airdrop.html ضمن النسخة المفحوصة." }
      ],
      dom: {
        root: ["app"],
        claim: ["claimAirdropBtn", "airdropReward", "airdrop-ref-stats", "taskCounter"],
        tasks: ["airdropTasks"],
        referral: ["ref-link-airdrop", "copyRefBtn", "refCount", "earnedBX", "refRank"]
      }
    },

    reward: {
      id: "reward", title: "Rewards", path: "/pages/reward.html",
      file: "public/pages/reward.html", group: "earn", status: "available",
      router: true, parent: "airdrop", children: [],
      navigation: { desktop: false, mobile: false, label: "Rewards", primary: false },
      summary: "صفحة المكافآت مع إجماليات المكافآت والحملات وسجل الاستحقاق.",
      features: ["reward-overview", "reward-history", "campaigns", "eligibility"],
      styles: [],
      styleIntegration: "no-page-stylesheet",
      scripts: [
        { path: "/bx/rewards.js", loaded: false, role: "rewards module", note: "الملف موجود في المشروع لكنه غير مستورد في reward.html ضمن النسخة المفحوصة." }
      ],
      dom: {
        root: ["app"],
        summary: ["rewardAvailableTotal", "rewardAvailableCount", "rewardClaimedCount", "rewardPendingCount", "rewardTotalValue"],
        campaigns: ["campaignTitle", "weeklyRewardTitle"],
        history: ["rewardHistoryCount", "rewardFilters", "rewardHistoryBody"]
      },
      notes: ["لا يثبت وجود محرك مطالبة مكافآت فعّال بمجرد وجود عناصر الواجهة.", "مرجع /bx/icon-manager.js غير موجود في الأرشيف المفحوص."]
    },

    mint: {
      id: "mint", title: "Mint", path: "/pages/mint.html",
      file: "public/pages/mint.html", group: "community", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: true, mobile: true, label: "Mint", order: 5, primary: true },
      summary: "Mint Moments: مساحة اجتماعية للمنشورات النصية والصور والتفاعل والمبدعين.",
      features: ["text-posts", "photo-posts", "captions", "hashtags", "mentions", "edit-delete", "likes", "comments", "replies", "coins", "share", "follow", "for-you", "following", "creators", "trending", "latest", "rewards", "notifications"],
      restrictions: ["لا فيديو", "لا سوق", "لا إعادة نشر", "لا حفظ منشورات"],
      styles: ["/assets/css/pages/mint.css"],
      styleIntegration: "not-linked",
      scripts: [
        { path: "/bx/mint.js", loaded: true, role: "Mint frontend module" }
      ],
      notes: ["ملف news.html ما زال موجوداً كصفحة قديمة؛ main.js يوجّه news إلى mint."]
    },

    p2p: {
      id: "p2p", title: "P2P", path: "/pages/p2p.html",
      file: "public/pages/p2p.html", group: "wallet-services", status: "available",
      router: true, parent: "wallet", children: [],
      navigation: { desktop: false, mobile: false, label: "P2P", primary: false },
      summary: "واجهة تداول بين المستخدمين مرتبطة بخدمات المحفظة.",
      features: ["offers", "buy-sell", "order-status", "payment-instructions", "filters"],
      styles: ["/assets/css/pages/p2p.css"],
      styleIntegration: "not-linked",
      scripts: [
        { path: "/bx/p2p.js", loaded: true, role: "P2P frontend controller" }
      ],
      dom: {
        root: ["p2p"],
        offers: ["p2pOfferList", "p2pEmptyState", "p2pConnectionNote"],
        express: ["p2pPayAmount", "p2pReceiveAmount", "p2pEstimatedPrice", "p2pExpressFee"],
        filters: ["p2pFilterOpen", "p2pFilterDrawer", "p2pFilterPayment", "p2pMinAmount", "p2pMaxAmount", "p2pMerchantSearch", "p2pFilterReset", "p2pFilterApply"]
      },
      notes: ["لا يوجد في سجل الصفحات تأكيد لعروض P2P أو أسعار مباشرة من الخادم.", "مرجع /bx/icon-manager.js غير موجود في الأرشيف المفحوص."]
    },

    profile: {
      id: "profile", title: "Profile", path: "/pages/profile.html",
      file: "public/pages/profile.html", group: "account", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Profile", primary: false },
      summary: "ملف المستخدم ومعلومات الحساب.",
      features: ["identity", "profile-details", "account-activity"],
      styles: [],
      styleIntegration: "inline-only",
      scripts: [],
      notes: ["تحتوي الصفحة على CSS داخلي؛ لا يوجد ملف profile controller منفصل مستورد في profile.html ضمن النسخة المفحوصة.", "مرجع /assets/css/bloxio-icons.css غير موجود في الأرشيف المفحوص."]
    },

    settings: {
      id: "settings", title: "Settings", path: "/pages/settings.html",
      file: "public/pages/settings.html", group: "account", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: true, mobile: false, label: "Settings", order: 6, primary: false },
      summary: "إعدادات المظهر واللغة والأمان والأداء وحالة النظام.",
      features: ["theme", "motion", "sound", "compact-mode", "language", "security", "pwa", "system-status"],
      styles: [],
      styleIntegration: "inline-only",
      scripts: [],
      dom: {
        root: ["settings", "app"],
        status: ["appVersion", "systemEnvironment", "systemHealth", "apiStatus", "wsStatus", "marketEngineStatus", "walletEngineStatus", "miningEngineStatus", "casinoEngineStatus"],
        appearance: ["themeToggle", "motionToggle", "soundToggle", "compactToggle", "videoToggle", "particlesToggle", "blurToggle", "reduceMotionToggle"],
        locale: ["localeTrigger", "currentLocale", "localeMenu"],
        pwa: ["pwaInstallState", "pwaCacheState", "pwaSyncState", "pwaPushState", "installPwaBtn"],
        actions: ["copyAppVersion", "clearCacheBtn"]
      },
      notes: ["لا يوجد settings.js أو settings.css مستقل في النسخة المفحوصة؛ وجود عناصر التحكم لا يثبت اكتمال معالجاتها.", "الصفحة تستخدم CSS داخليًا، وروابط CSS المشتركة القديمة تحتاج تصحيحًا في HTML."]
    },

    ia: {
      id: "ia", title: "IA", path: "/pages/ia.html",
      file: "public/pages/ia.html", group: "intelligence", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "IA", primary: false },
      summary: "واجهة المساعد الذكي والمحادثة وإدخال الطلبات.",
      features: ["assistant-workspace", "conversation", "prompt", "connection-status"],
      styles: ["/assets/css/pages/ia.css"],
      styleIntegration: "linked",
      scripts: [
        { path: "/bx/ia.js", loaded: true, role: "IA frontend module" }
      ],
      dom: {
        root: ["iaWorkspace"],
        status: ["iaConnectionBadge", "iaServiceStatus"],
        conversation: ["iaConversation"],
        prompt: ["iaPromptForm", "iaPrompt", "iaCharCount", "iaClearBtn", "iaSendBtn", "iaModeLabel"]
      },
      notes: ["لا يثبت ملف الواجهة وحده توفر مزود ذكاء اصطناعي أو اتصال خلفي فعّال."]
    },

    more: {
      id: "more", title: "More", path: "/pages/more.html",
      file: "public/pages/more.html", group: "navigation", status: "available",
      router: true, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "More", primary: false },
      summary: "صفحة الاختصارات والتنقل إلى الأقسام الثانوية.",
      features: ["secondary-navigation", "account-shortcuts", "section-links"],
      styles: [],
      styleIntegration: "no-page-stylesheet",
      scripts: [],
      notes: ["صفحة More موجودة في المستودع، بينما القائمة المنبثقة في الصفحات الأخرى مستقلة عنها."]
    },

    news: {
      id: "news", title: "News (Legacy)", path: "/pages/news.html",
      file: "public/pages/news.html", group: "legacy", status: "legacy",
      router: false, aliasOf: "mint", parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "News", primary: false },
      summary: "صفحة News القديمة؛ مسار التنقل الحالي يحوّل news إلى Mint.",
      features: ["legacy-news-page"],
      styles: [],
      styleIntegration: "no-page-stylesheet",
      scripts: [],
      notes: ["احتُفظ بالصفحة القديمة في المستودع للتوافق؛ لا تُستخدم كوجهة أساسية."]
    },

    auth: {
      id: "auth", title: "Authentication", path: "/pages/auth.html",
      file: "public/pages/auth.html", group: "system", status: "available",
      router: false, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Authentication", primary: false },
      summary: "صفحة المصادقة المستقلة.",
      features: ["authentication"],
      styles: [],
      styleIntegration: "inline-only",
      scripts: [],
      inlineScripts: true
    },

    terms: {
      id: "terms", title: "Terms", path: "/terms.html",
      file: "public/terms.html", group: "legal", status: "available",
      router: false, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Terms", primary: false },
      summary: "صفحة الشروط.",
      features: ["legal-document"], styles: [], styleIntegration: "no-page-stylesheet", scripts: []
    },

    privacy: {
      id: "privacy", title: "Privacy", path: "/privacy.html",
      file: "public/privacy.html", group: "legal", status: "available",
      router: false, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Privacy", primary: false },
      summary: "صفحة الخصوصية.",
      features: ["legal-document"], styles: [], styleIntegration: "no-page-stylesheet", scripts: []
    },

    risk: {
      id: "risk", title: "Risk", path: "/risk.html",
      file: "public/risk.html", group: "legal", status: "available",
      router: false, parent: null, children: [],
      navigation: { desktop: false, mobile: false, label: "Risk", primary: false },
      summary: "صفحة الإفصاح عن المخاطر.",
      features: ["legal-document"], styles: [], styleIntegration: "no-page-stylesheet", scripts: []
    }
  };

  const navigation = freeze({
    desktop: ["wallet", "market", "casino", "mining", "mint"],
    mobile: ["wallet", "market", "casino", "mining", "mint"],
    secondary: ["trade", "airdrop", "ia", "p2p", "settings", "profile", "reward", "more"],
    walletChildren: ["p2p"],
    airdropChildren: ["reward"],
    casinoChildren: ["game"]
  });

  const legacy = freeze({
    news: {
      previousPath: "/pages/news.html",
      replacement: "mint",
      status: "legacy-route",
      note: "main.js يحوّل news إلى mint؛ احتفظ بالاسم القديم للتوافق فقط."
    }
  });

  const api = freeze({
    status: "not-centralized",
    note: "لم يُعتمد هنا كتالوج API؛ يجب توثيق كل endpoint بعد مطابقته مع backend/routes وملفات الخدمات."
  });

  const aliases = freeze({ news: "mint" });

  function normalizeId(id) {
    if (id == null) return null;
    const key = String(id).trim().toLowerCase();
    return aliases[key] || (pages[key] ? key : null);
  }

  function normalizePath(path) {
    if (path == null) return "/";
    let value = String(path).trim();
    if (!value) return "/";
    try {
      if (/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = new URL(value).pathname;
    } catch (_) {
      return null;
    }
    value = value.split(/[?#]/, 1)[0];
    if (!value.startsWith("/")) value = "/" + value;
    value = value.replace(/\/{2,}/g, "/").replace(/\/+$/, "");
    return value || "/";
  }

  function get(id) {
    const key = normalizeId(id);
    return key ? pages[key] : null;
  }

  function has(id) {
    return Boolean(get(id));
  }

  function url(id, query) {
    const page = get(id);
    if (!page) return null;
    if (query == null || query === "") return page.path;
    if (typeof query === "string") {
      const suffix = query.trim();
      if (!suffix) return page.path;
      return page.path + (suffix.startsWith("?") || suffix.startsWith("#") ? suffix : "?" + suffix);
    }
    if (typeof query === "object") {
      const params = new URLSearchParams(query);
      const serialized = params.toString();
      return serialized ? page.path + "?" + serialized : page.path;
    }
    return page.path + "?" + encodeURIComponent(String(query));
  }

  function list(options) {
    const opts = options || {};
    return Object.values(pages).filter((page) => {
      if (opts.group && page.group !== opts.group) return false;
      if (opts.status && page.status !== opts.status) return false;
      if (opts.router !== undefined && page.router !== Boolean(opts.router)) return false;
      if (opts.navigation === "desktop" && !page.navigation.desktop) return false;
      if (opts.navigation === "mobile" && !page.navigation.mobile) return false;
      if (opts.primary === true && !page.navigation.primary) return false;
      if (opts.primary === false && page.navigation.primary) return false;
      if (opts.includeLegacy === false && page.status === "legacy") return false;
      if (opts.includeSystem === false && page.group === "system") return false;
      if (opts.includeLegal === false && page.group === "legal") return false;
      return true;
    });
  }

  function resolve(path) {
    const clean = normalizePath(path);
    if (!clean) return null;
    if (clean === "/pages/news" || clean === "/pages/news.html") return pages.mint;
    const withoutExtension = clean.replace(/\.html$/i, "");
    return Object.values(pages).find((page) => {
      const pagePath = normalizePath(page.path);
      return pagePath === clean || pagePath.replace(/\.html$/i, "") === withoutExtension;
    }) || null;
  }

  function children(id) {
    const key = normalizeId(id);
    if (!key) return [];
    return (pages[key].children || []).map((childId) => pages[childId]).filter(Boolean);
  }

  function navigationFor(target) {
    const type = String(target || "").toLowerCase();
    if (type !== "desktop" && type !== "mobile") return [];
    return navigation[type].map((id) => pages[id]).filter(Boolean);
  }

  function groupNames() {
    return [...new Set(Object.values(pages).map((page) => page.group))];
  }

  const routeMap = Object.fromEntries(
    Object.values(pages)
      .filter((page) => page.router && page.status !== "legacy")
      .map((page) => [page.id, page.path])
  );

  const router = freeze({
    routes: routeMap,
    aliases,
    legacyPaths: { "/pages/news": "mint", "/pages/news.html": "mint" }
  });

  const registry = freeze({
    version: VERSION,
    app: APP_NAME,
    basePath: "/",
    sharedAssets,
    pages,
    navigation,
    router,
    routes: router.routes,
    legacy,
    aliases,
    api,
    get,
    has,
    url,
    list,
    resolve,
    children,
    navigationFor,
    groupNames
  });

  root.BX_PAGES = registry;
  root.BX_APP = root.BX_APP || {};
  root.BX_APP.pages = registry;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = registry;
  }
})(typeof window !== "undefined" ? window : globalThis);
