/* =========================================================
   BLOXIO MARKET PAIRS
   public/bx/market/market-pairs.js

   مصدر تعريف الأزواج: محرك Market الأصلي V10.1.
   يُحمّل هذا الملف قبل market.js.
========================================================= */

(function (root) {
  "use strict";

  const pairs = [];

  const add = (base, quote, group, name, icon, extra = {}) => {
    if (!base || !quote || base === quote) return;
    pairs.push({ base, quote, group, name, icon, ...extra });
  };

  const coinIcon = symbol => `/assets/images/coins/${symbol.toLowerCase()}.png`;
  const companyIcon = symbol => `/assets/images/companies/${symbol.toLowerCase()}.png`;
  const metalIcon = symbol => `/assets/images/commodities/${({
    XAU: "gold",
    XAG: "silver",
    XPT: "platinum",
    XPD: "palladium"
  })[symbol] || symbol.toLowerCase()}.png`;

  // Core ecosystem pairs.
  add("BX", "USDT", "core", "Bloxio", coinIcon("BX"));
  add("EUBX", "USDT", "core", "Bloxio Euro", coinIcon("EUBX"));
  add("USDC", "EUBX", "core", "USD Coin", coinIcon("USDC"));

  // Main crypto assets and their primary quote currencies.
  const crypto = [
    ["BTC", "Bitcoin"], ["ETH", "Ethereum"], ["BNB", "BNB"], ["XRP", "XRP"],
    ["ADA", "Cardano"], ["AVAX", "Avalanche"], ["DOT", "Polkadot"], ["LINK", "Chainlink"],
    ["LTC", "Litecoin"], ["BCH", "Bitcoin Cash"], ["TON", "Toncoin"], ["DOGE", "Dogecoin"],
    ["UNI", "Uniswap"], ["AAVE", "Aave"], ["MKR", "Maker"], ["TRX", "TRON"]
  ];

  for (const [symbol, name] of crypto) {
    const icon = coinIcon(symbol);
    const quotes = symbol === "BNB"
      ? ["BX", "EUBX"]
      : ["USDT", "USDC", "SOL", "BX", "EUBX"];
    for (const quote of quotes) add(symbol, quote, "crypto", name, icon);
  }

  // Additional platform assets quoted in BX and EUBX.
  const platformAssets = [
    ...crypto.map(([symbol]) => symbol),
    "STR", "USDT", "USDC", "TUSD", "DAI", "SOL", "PI", "ZEC", "DASH", "XMR",
    "ATOM", "ARB", "APT", "FIL", "HBAR", "ICP", "NEAR", "NEO", "OP", "POL", "SUI",
    "VET", "ETC", "XLM", "ALGO", "XTZ", "FLOW", "WAVES", "KCS", "CAKE", "SNX",
    "1INCH", "YFI", "KSM", "CHZ", "APE", "PEPE", "SHIB", "BONK", "BAT", "ENJ",
    "INJ", "MASK", "GMX", "ICX", "QTUM", "HT", "BGB"
  ];

  for (const symbol of [...new Set(platformAssets)].filter(x => !["BX", "EUBX", "XBC"].includes(x))) {
    const icon = coinIcon(symbol);
    add(symbol, "BX", "crypto", symbol, icon);
    add(symbol, "EUBX", "crypto", symbol, icon);
  }

  // Company markets.
  const companies = [
    ["AMZN", "Amazon"], ["AAPL", "Apple"], ["BABA", "Alibaba"], ["COIN", "Coinbase"],
    ["GOOGL", "Google"], ["INTC", "Intel"], ["META", "Meta"], ["MSFT", "Microsoft"],
    ["NFLX", "Netflix"], ["NVDA", "Nvidia"], ["PLTR", "Palantir"], ["TSLA", "Tesla"]
  ];

  for (const [symbol, name] of companies) {
    const icon = companyIcon(symbol);
    add(symbol, "BX", "companies", name, icon);
    add(symbol, "EUBX", "companies", name, icon);
  }

  // Commodity contracts.
  const commodities = [
    ["XAU", "Gold"], ["XAG", "Silver"], ["XPT", "Platinum"], ["XPD", "Palladium"],
    ["COPPER", "Copper"], ["OIL", "Crude Oil"], ["BRENT", "Brent Oil"], ["NG", "Natural Gas"],
    ["RHODIUM", "Rhodium"], ["IRIDIUM", "Iridium"]
  ];

  for (const [symbol, name] of commodities) {
    const icon = metalIcon(symbol);
    add(symbol, "BX", "commodities", name, icon);
    add(symbol, "EUBX", "commodities", name, icon);
  }

  // Fan-token markets.
  const fanTokens = [
    ["PSG", "Paris Saint-Germain", "psg.png"], ["BAR", "Barcelona", "bar.png"],
    ["JUV", "Juventus", "juv.png"], ["CITY", "Manchester City", "city.png"],
    ["AFC", "Arsenal", "afc.png"], ["ACM", "AC Milan", "acm.jpg"],
    ["INTER", "Inter Milan", "inter.jpg"], ["ATM", "Atletico Madrid", "atm.png"],
    ["ASR", "AS Roma", "asr.jpg"], ["GAL", "Galatasaray", "gal.jpg"],
    ["TRA", "Trabzonspor", "tra.jpg"], ["LAZIO", "Lazio", "lazio.png"]
  ];

  for (const [symbol, name, file] of fanTokens) {
    const icon = `/assets/images/fan-tokens/${file}`;
    for (const quote of ["BX", "EUBX", "USDT", "USDC"]) {
      add(symbol, quote, "fan-tokens", name, icon);
    }
  }

  // Keep one record per market key and expose an immutable array.
  const uniquePairs = [...new Map(
    pairs.map(pair => [`${pair.base}_${pair.quote}`, pair])
  ).values()];

  root.BLOXIO_MARKET_PAIRS = Object.freeze(uniquePairs);
})(window);
