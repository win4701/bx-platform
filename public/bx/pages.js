/*!
 * BLOXIO Central Page Registry
 * File: /public/bx/pages.js
 * Version: 2.1.0
 * Purpose: immutable page metadata, clean-URL route resolution and navigation queries.
 * This module does NOT load assets, mutate the DOM, navigate, or call APIs.
 * Browser: window.BX_PAGES / window.BX_APP.pages
 * CommonJS: module.exports
 */
(function (root) {
  "use strict";

  const VERSION = "2.1.0";
  const APP = "BLOXIO";
  const BASE_PATH = "/";

  const sharedAssets = {
    styles: [
      "/assets/css/core/variables.css",
      "/assets/css/core/base.css",
      "/assets/css/core/components.css",
      "/assets/css/core/responsive.css"
    ],
    branding: {
      logo: "/assets/images/branding/logo.svg",
      wordmark: "/assets/images/branding/bloxio.svg"
    },
    manifest: "/manifest.json"
  };

  const sharedRuntime = {
    scripts: [
      "/vendor/chart.bloxio.js",
      "/vendor/chart.games.js",
      "/vendor/socket.io.min.js",
      "/core/language.js",
      "/core/translator.js",
      "/core/rtl.js",
      "/bx/auth.js",
      "/bx/core.js",
      "/bx/state.js",
      "/bx/services/api.js",
      "/bx/services/ws.js",
      "/bx/pages.js",
      "/bx/main.js",
      "/core/auto-i18n.js"
    ],
    order: "Preserve this dependency order in the HTML bootstrap."
  };

  const pageStyles = {
    market: ["/assets/css/pages/market.css"],
    trade: ["/assets/css/pages/trade.css"],
    casino: ["/assets/css/pages/casino.css"],
    mining: ["/assets/css/pages/mining.css"],
    mint: ["/assets/css/pages/mint.css"],
    airdrop: ["/assets/css/pages/airdrop.css"],
    ia: ["/assets/css/pages/ia.css"],
    p2p: ["/assets/css/pages/p2p.css"],
    wallet: ["/assets/css/pages/wallet.css"],
    auth: ["/assets/css/pages/auth.css"],
    social: ["/assets/css/pages/social.css"]
  };

  /* Route normalization (strips .html and normalizes slashes) */

  function normalizePath(path) {
    if (path == null || path === "") {
      return "/";
    }

    let value = String(path).trim();

    try {
      value = decodeURIComponent(value);
    } catch (_) {
      // Keep malformed URI unchanged.
    }

    value = value
      .split("#")[0]
      .split("?")[0]
      .replace(/\\/g, "/");

    if (!value.startsWith("/")) {
      value = "/" + value;
    }

    value = value
      .replace(/\/{2,}/g, "/")
      .replace(/\/+$/, "");

    if (!value) {
      value = "/";
    }

    if (value.toLowerCase().endsWith(".html")) {
      value = value.slice(0, -5) || "/";
    }

    if (value === "/index") {
      value = "/";
    }

    return value.toLowerCase();
  }

  function toCleanRoute(rawPath) {
    if (!rawPath) return null;
    return normalizePath(rawPath);
  }

  const pageRecords = [
    {
      id: "wallet",
      title: "Wallet",
      path: "/",
      file: "public/index.html",
      group: "core",
      status: "source-observed",
      parent: null,
      children: ["p2p"],
      navigation: {
        desktop: true,
        mobile: true,
        label: "Wallet",
        order: 1
      },
      summary: "المحفظة الرئيسية للأرصدة والأصول والإيداع والسحب والتحويل والتبديل والنشاط.",
      features: [
        "portfolio", "assets", "deposit", "withdraw",
        "transfer", "swap", "transactions", "analytics"
      ],
      dom: {
        root: ["app"],
        assets: [
          "walletAssetsContainer",
          "walletAssetSearch",
          "walletTransactions"
        ],
        charts: [
          "walletAllocationChart",
          "walletDistributionChart",
          "walletActivityScore"
        ],
        quickActions: [
          "walletQuickSheet",
          "walletQuickAssetName",
          "walletQuickDeposit",
          "walletQuickWithdraw",
          "walletQuickTransfer",
          "walletQuickSwap"
        ],
        transfer: [
          "transferPanel",
          "transferAsset",
          "transferUser",
          "transferAmount",
          "submitTransferBtn",
          "transferStatus"
        ],
        balances: ["bal-bx", "bal-xbc"]
      },
      styles: pageStyles.wallet
    },

    {
      id: "market",
      title: "Market",
      path: "/pages/market",
      file: "public/pages/market.html",
      group: "trading",
      status: "source-observed",
      parent: null,
      children: ["trade"],
      navigation: {
        desktop: true,
        mobile: true,
        label: "Market",
        order: 2
      },
      summary: "سوق الأصول والأزواج والأسعار والإحصاءات والرسوم البيانية.",
      features: [
        "assets", "pairs", "search",
        "statistics", "chart", "market-feed"
      ],
      dom: {
        selectors: [
          "marketBaseAssets",
          "marketPairAssets",
          "marketPairsTitle",
          "marketPairsCount",
          "marketSearch"
        ],
        stats: [
          "marketPair",
          "marketPrice",
          "marketChange",
          "marketVolume",
          "spread"
        ],
        chart: ["marketChart", "marketTooltip"]
      },
      styles: pageStyles.market
    },

    {
      id: "trade",
      title: "Trade",
      path: "/pages/trade",
      file: "public/pages/trade.html",
      group: "trading",
      status: "source-observed",
      parent: "market",
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Trade"
      },
      summary: "واجهة تنفيذ التداول ومتابعة دفتر الأوامر والصفقات.",
      features: [
        "spot-trading",
        "order-form",
        "order-book",
        "chart",
        "orders",
        "trade-history"
      ],
      styles: pageStyles.trade
    },

    {
      id: "casino",
      title: "Casino",
      path: "/pages/casino",
      file: "public/pages/casino.html",
      group: "play",
      status: "source-observed",
      parent: null,
      children: ["game"],
      navigation: {
        desktop: true,
        mobile: true,
        label: "Casino",
        order: 3
      },
      summary: "ردهة الألعاب وتصنيفاتها وعناصرها المميزة.",
      features: [
        "game-catalogue",
        "categories",
        "featured-games",
        "launch-game"
      ],
      dom: {
        knownSelectorsFromStyles: [
          "casinoGamesGrid",
          "casinoGameView",
          "casinoGameContainer"
        ]
      },
      styles: pageStyles.casino
    },

    {
      id: "game",
      title: "Game",
      path: "/pages/game",
      file: "public/pages/game.html",
      group: "play",
      status: "route-observed",
      parent: "casino",
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Game"
      },
      query: {
        game: "معرّف اللعبة المطابق لكتالوج الألعاب"
      },
      summary: "صفحة تشغيل اللعبة التي يتم فتحها من Casino.",
      features: [
        "game-launch",
        "session",
        "controls",
        "history"
      ]
    },

    {
      id: "mining",
      title: "Mining",
      path: "/pages/mining",
      file: "public/pages/mining.html",
      group: "earn",
      status: "source-observed",
      parent: null,
      children: [],
      navigation: {
        desktop: true,
        mobile: true,
        label: "Mining",
        order: 4
      },
      summary: "لوحة التعدين والخطط والاشتراكات والمكافآت والسجل.",
      features: [
        "coin-tabs",
        "plans",
        "subscribe",
        "active-position",
        "yield",
        "progress",
        "claim",
        "history"
      ],
      supportedCoinTabs: [
        "BX", "ETC", "LTC", "TRX", "BNB",
        "SOL", "XRP", "USDC", "DOGE", "TON"
      ],
      dom: {
        grid: [
          "miningGrid",
          "miningTabs",
          "miningStatus",
          "miningToast"
        ],
        active: [
          "miningActivePanel",
          "miningActiveBadge",
          "miningActiveName",
          "miningActiveHash",
          "miningActiveDaily",
          "miningPendingReward",
          "miningTotalClaimed",
          "miningProgressText",
          "miningProgressFill",
          "miningProgressHint"
        ],
        subscribe: [
          "miningSubscribePanel",
          "miningSelectedPlanTitle",
          "miningSelectedPlanMeta",
          "miningAvailableBalance",
          "miningAmountInput",
          "miningSubSummary",
          "confirmMiningSubscribeBtn",
          "closeMiningSubscribePanel"
        ],
        actions: [
          "claimMiningRewardBtn",
          "cancelMiningPlanBtn",
          "miningRefreshBtn"
        ],
        history: ["miningHistoryList"]
      },
      styles: pageStyles.mining
    },

    {
      id: "mint",
      title: "Mint",
      path: "/pages/mint",
      file: "public/pages/mint.html",
      group: "community",
      status: "source-observed",
      parent: null,
      children: [],
      navigation: {
        desktop: true,
        mobile: true,
        label: "Mint",
        order: 5
      },
      summary: "مساحة Mint Moments للمنشورات النصية والصور والتفاعل والمبدعين.",
      features: [
        "text-posts",
        "photo-posts",
        "captions",
        "hashtags",
        "mentions",
        "edit-delete",
        "likes",
        "comments",
        "replies",
        "coins",
        "share",
        "follow",
        "for-you",
        "following",
        "creators",
        "trending",
        "latest",
        "rewards",
        "notifications"
      ],
      restrictions: [
        "لا فيديو",
        "لا سوق",
        "لا إعادة نشر",
        "لا حفظ منشورات"
      ],
      styles: pageStyles.mint,
      notes: [
        "Mint هو الاسم المعتمد للقسم الذي كان يسمى News.",
        "عقود API الخاصة بميزات Mint لا تعتبر مؤكدة بمجرد تعريفها هنا."
      ]
    },

    {
      id: "airdrop",
      title: "Airdrop",
      path: "/pages/airdrop",
      file: "public/pages/airdrop.html",
      group: "earn",
      status: "source-observed",
      parent: null,
      children: ["reward"],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Airdrop"
      },
      summary: "مركز المهام والإحالة والمطالبة بالمكافآت.",
      features: [
        "task-center",
        "claim-reward",
        "referral-link",
        "invite-stats",
        "earned-bx",
        "rank"
      ],
      dom: {
        claim: [
          "claimAirdropBtn",
          "airdropReward",
          "airdrop-ref-stats",
          "taskCounter"
        ],
        tasks: ["airdropTasks"],
        referral: [
          "ref-link-airdrop",
          "copyRefBtn",
          "refCount",
          "earnedBX",
          "refRank"
        ]
      },
      styles: pageStyles.airdrop
    },

    {
      id: "reward",
      title: "Reward",
      path: "/pages/reward",
      file: "public/pages/reward.html",
      group: "earn",
      status: "source-observed",
      parent: "airdrop",
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Reward"
      },
      summary: "صفحة المكافآت وسجلها وأهلية الاستحقاق.",
      features: [
        "reward-overview",
        "reward-history",
        "eligibility"
      ]
    },

    {
      id: "p2p",
      title: "P2P",
      path: "/pages/p2p",
      file: "public/pages/p2p.html",
      group: "wallet-services",
      status: "source-observed",
      parent: "wallet",
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "P2P"
      },
      summary: "خدمة التداول بين المستخدمين المرتبطة بالمحفظة.",
      features: [
        "offers",
        "buy-sell",
        "order-status",
        "payment-instructions"
      ],
      styles: pageStyles.p2p
    },

    {
      id: "ia",
      title: "IA",
      path: "/pages/ia",
      file: "public/pages/ia.html",
      group: "intelligence",
      status: "source-observed",
      parent: null,
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "IA"
      },
      summary: "واجهة خدمات الذكاء الاصطناعي ضمن منظومة Bloxio.",
      features: [
        "ai-tools",
        "assistant",
        "intelligence"
      ],
      styles: pageStyles.ia
    },

    {
      id: "profile",
      title: "Profile",
      path: "/pages/profile",
      file: "public/pages/profile.html",
      group: "account",
      status: "source-observed",
      parent: null,
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Profile"
      },
      summary: "ملف المستخدم ومعلومات الحساب والنشاط.",
      features: [
        "identity",
        "profile-details",
        "account-activity"
      ]
    },

    {
      id: "settings",
      title: "Settings",
      path: "/pages/settings",
      file: "public/pages/settings.html",
      group: "account",
      status: "source-observed",
      parent: null,
      children: [],
      navigation: {
        desktop: true,
        mobile: false,
        label: "Settings",
        order: 7
      },
      summary: "إعدادات المظهر واللغة والأمان والأداء وحالة النظام.",
      features: [
        "theme",
        "motion",
        "sound",
        "compact-mode",
        "language",
        "security",
        "pwa",
        "system-status"
      ],
      dom: {
        status: [
          "appVersion",
          "systemEnvironment",
          "systemHealth"
        ],
        appearance: [
          "themeToggle",
          "motionToggle",
          "soundToggle",
          "compactToggle"
        ],
        locale: [
          "localeTrigger",
          "currentLocale",
          "localeMenu"
        ]
      }
    },

    {
      id: "auth",
      title: "Authentication",
      path: "/pages/auth",
      file: "public/pages/auth.html",
      group: "account",
      status: "route-defined",
      parent: null,
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "Authentication"
      },
      summary: "واجهات تسجيل الدخول وإنشاء الحساب.",
      features: [
        "login",
        "register",
        "session"
      ],
      styles: pageStyles.auth
    },

    {
      id: "news",
      title: "News (Legacy)",
      path: "/pages/mint",
      file: null,
      group: "legacy",
      status: "legacy-alias",
      parent: null,
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "News"
      },
      summary: "اسم قديم يشير إلى قسم Mint.",
      replacement: "mint"
    },

    {
      id: "more",
      title: "More",
      path: null,
      file: null,
      group: "navigation",
      status: "navigation-entry",
      parent: null,
      children: [],
      navigation: {
        desktop: false,
        mobile: false,
        label: "More"
      },
      summary: "حاوية روابط ثانوية وليست صفحة مستقلة مؤكدة.",
      features: [
        "secondary-navigation",
        "account-shortcuts",
        "section-links"
      ]
    }
  ];

  const pages = Object.create(null);

  pageRecords.forEach(function (page) {
    pages[page.id] = page;
  });

  const navigation = {
    desktop: [
      "wallet",
      "market",
      "casino",
      "mining",
      "mint",
      "settings"
    ],
    mobile: [
      "wallet",
      "market",
      "casino",
      "mining",
      "mint"
    ],
    walletChildren: ["p2p"],
    airdropChildren: ["reward"],
    casinoChildren: ["game"]
  };

  const aliases = {
    "/": "wallet",
    "/index": "wallet",
    "/pages/wallet": "wallet",
    "/pages/news": "mint",
    "/news": "mint"
  };

  const api = {
    status: "metadata-only",
    note: "لا يعرّف هذا السجل عقود API أو endpoints غير متحققة. راجع وحدات الخدمات والخادم قبل ربط أي طلب."
  };

  /* Deep immutability */

  function deepFreeze(value) {
    if (
      !value ||
      typeof value !== "object" ||
      Object.isFrozen(value)
    ) {
      return value;
    }

    Object.keys(value).forEach(function (key) {
      deepFreeze(value[key]);
    });

    return Object.freeze(value);
  }

  /* Page lookup */

  function get(id) {
    if (id == null) return null;

    const key = String(id).trim().toLowerCase();

    return pages[key] || null;
  }

  /* Resolve route to page */

  function resolve(path) {
    const normalized = normalizePath(path);

    const aliasId = aliases[normalized];

    if (aliasId) {
      return get(aliasId);
    }

    for (const page of pageRecords) {
      if (
        page.path &&
        normalizePath(page.path) === normalized
      ) {
        return page;
      }
    }

    return null;
  }

  /* Query serialization */

  function encodeQuery(query) {
    if (query == null || query === "") {
      return "";
    }

    if (typeof query === "string") {
      return query.charAt(0) === "?"
        ? query
        : "?" + query;
    }

    const params = new URLSearchParams();

    Object.keys(query)
      .sort()
      .forEach(function (key) {
        const value = query[key];

        if (value == null) return;

        if (Array.isArray(value)) {
          value.forEach(function (item) {
            params.append(key, String(item));
          });
        } else {
          params.set(key, String(value));
        }
      });

    const result = params.toString();

    return result ? "?" + result : "";
  }

  /* Build clean page URL (no .html extension) */

  function url(id, query) {
    const page = get(id);

    if (!page || !page.path) {
      return null;
    }

    const cleanRoute = toCleanRoute(page.path);
    if (!cleanRoute) {
      return null;
    }

    return cleanRoute + encodeQuery(query);
  }

  /* Filter pages */

  function list(options) {
    const opts = options || {};

    return pageRecords.filter(function (page) {
      if (
        opts.group &&
        page.group !== opts.group
      ) {
        return false;
      }

      if (
        opts.status &&
        page.status !== opts.status
      ) {
        return false;
      }

      if (
        opts.navigation === "desktop" &&
        !page.navigation.desktop
      ) {
        return false;
      }

      if (
        opts.navigation === "mobile" &&
        !page.navigation.mobile
      ) {
        return false;
      }

      if (
        opts.parent !== undefined &&
        page.parent !== opts.parent
      ) {
        return false;
      }

      if (
        opts.includeLegacy === false &&
        page.status === "legacy-alias"
      ) {
        return false;
      }

      if (
        opts.includeVirtual === false &&
        !page.path
      ) {
        return false;
      }

      return true;
    });
  }

  /* Get direct child pages */

  function children(id) {
    const page = get(id);

    if (!page) {
      return [];
    }

    return page.children
      .map(get)
      .filter(Boolean);
  }

  /* Get parent hierarchy */

  function ancestors(id) {
    const result = [];
    let page = get(id);
    const seen = new Set();

    while (
      page &&
      page.parent &&
      !seen.has(page.parent)
    ) {
      seen.add(page.parent);

      page = get(page.parent);

      if (page) {
        result.unshift(page);
      }
    }

    return result;
  }

  /* Find page by source file */

  function findByFile(file) {
    if (!file) {
      return null;
    }

    const normalized = String(file)
      .replace(/\\/g, "/")
      .replace(/^\.\//, "")
      .toLowerCase();

    return pageRecords.find(function (page) {
      return (
        page.file &&
        page.file.toLowerCase() === normalized
      );
    }) || null;
  }

  /* Get navigation pages */

  function getNavigation(target) {
    const key = target === "mobile"
      ? "mobile"
      : "desktop";

    return navigation[key]
      .map(get)
      .filter(Boolean);
  }

  /* Validate registry integrity */

  function validate() {
    const errors = [];
    const warnings = [];

    const ids = new Set();
    const paths = new Map();

    pageRecords.forEach(function (page) {
      if (!page.id || ids.has(page.id)) {
        errors.push(
          "Missing or duplicate page id: " + page.id
        );
      }

      ids.add(page.id);

      if (page.path) {
        const normalized = normalizePath(page.path);

        if (paths.has(normalized)) {
          errors.push(
            "Duplicate route: " + page.path
          );
        }

        paths.set(normalized, page.id);
      }

      if (
        page.parent &&
        !pages[page.parent]
      ) {
        errors.push(
          "Unknown parent " +
          page.parent +
          " for " +
          page.id
        );
      }

      page.children.forEach(function (childId) {
        if (!pages[childId]) {
          errors.push(
            "Unknown child " +
            childId +
            " for " +
            page.id
          );
        } else if (
          pages[childId].parent !== page.id
        ) {
          warnings.push(
            "Parent/child mismatch: " +
            page.id +
            " -> " +
            childId
          );
        }
      });
    });

    ["desktop", "mobile"].forEach(function (target) {
      navigation[target].forEach(function (id) {
        if (!pages[id]) {
          errors.push(
            "Unknown " +
            target +
            " navigation page: " +
            id
          );
        } else if (!pages[id].navigation[target]) {
          warnings.push(
            "Navigation flag mismatch for " +
            id +
            " on " +
            target
          );
        }
      });
    });

    return {
      valid: errors.length === 0,
      errors: errors,
      warnings: warnings,
      pageCount: pageRecords.length
    };
  }

  /* Freeze registry data */

  deepFreeze(sharedAssets);
  deepFreeze(sharedRuntime);
  deepFreeze(pageStyles);
  deepFreeze(pages);
  deepFreeze(navigation);
  deepFreeze(aliases);
  deepFreeze(api);

  /* Public registry */

  const registry = {
    version: VERSION,
    app: APP,
    basePath: BASE_PATH,

    sharedAssets: sharedAssets,
    sharedRuntime: sharedRuntime,
    pageStyles: pageStyles,

    pages: pages,
    navigation: navigation,
    aliases: aliases,
    api: api,

    get: get,
    url: url,
    list: list,
    resolve: resolve,
    normalizePath: normalizePath,
    children: children,
    ancestors: ancestors,
    findByFile: findByFile,
    getNavigation: getNavigation,
    validate: validate
  };

  deepFreeze(registry);

  /* Browser compatibility */

  root.BX_PAGES = registry;

  root.BX_APP = root.BX_APP || {};
  root.BX_APP.pages = registry;

  /* CommonJS compatibility */

  if (
    typeof module !== "undefined" &&
    module.exports
  ) {
    module.exports = registry;
  }

})(typeof window !== "undefined" ? window : globalThis);
