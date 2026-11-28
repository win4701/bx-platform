/* Market catalogue adapter: prefers the platform's existing pair registry. */
(function (root) {
  "use strict";
  const fallback = [
    ["BX","USDT","core","Bloxio"], ["EUBX","USDT","core","Bloxio Euro"],
    ["BTC","USDT","crypto","Bitcoin"], ["ETH","USDT","crypto","Ethereum"],
    ["BNB","USDT","crypto","BNB"], ["XRP","USDT","crypto","XRP"],
    ["ADA","USDT","crypto","Cardano"], ["SOL","USDT","crypto","Solana"],
    ["DOGE","USDT","crypto","Dogecoin"], ["XBC","USDT","fan-tokens","XBC"],
    ["PSG","USDT","fan-tokens","Paris Saint-Germain"], ["BAR","USDT","fan-tokens","Barcelona"],
    ["AAPL","EUBX","companies","Apple"], ["MSFT","EUBX","companies","Microsoft"],
    ["XAU","EUBX","commodities","Gold"], ["XAG","EUBX","commodities","Silver"],
    ["OIL","EUBX","commodities","Crude Oil"], ["EUR","USDT","fx","Euro"]
  ];
  function iconFor(base, group) {
    const aliases = { XAU:"gold", XAG:"silver", XPT:"platinum", XPD:"palladium" };
    const folder = group === "commodities" ? "commodities" : group === "companies" ? "companies" : group === "fan-tokens" ? "fan-tokens" : "coins";
    const file = aliases[base] || String(base).toLowerCase();
    const ext = group === "fan-tokens" && ["ACM","INTER","ASR","GAL","TRA"].includes(base) ? "jpg" : "png";
    return `/assets/images/${folder}/${file}.${ext}`;
  }
  function fromPlatform() {
    if (!Array.isArray(root.BLOXIO_MARKET_PAIRS)) return null;
    return root.BLOXIO_MARKET_PAIRS.map(function (item) {
      return {
        id: `${item.base}_${item.quote}`,
        base: item.base,
        quote: item.quote,
        group: item.group || "crypto",
        name: item.name || item.base,
        icon: item.icon || iconFor(item.base, item.group)
      };
    });
  }
  root.BLOXIOTradeMarketData = (fromPlatform() || fallback.map(function (row) {
    return { id: `${row[0]}_${row[1]}`, base:row[0], quote:row[1], group:row[2], name:row[3], icon:iconFor(row[0],row[2]) };
  })).filter(function (item, index, all) {
    return item.base && item.quote && item.base !== item.quote &&
      all.findIndex(other => other.id === item.id) === index;
  });
  root.addEventListener("bloxio:market-registry-ready", function () {
    const next = fromPlatform();
    if (next && next.length) {
      root.BLOXIOTradeMarketData = next;
      root.BLOXIOTrade?.refresh?.();
    }
  });
})(window);
