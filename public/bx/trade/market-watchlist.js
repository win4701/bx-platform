(function (root) {
  "use strict";
  const KEY = "bloxio.market.watchlist.v2";
  function read() {
    try {
      const value = JSON.parse(root.localStorage.getItem(KEY) || "[]");
      return new Set(Array.isArray(value) ? value.filter(x => typeof x === "string") : []);
    } catch (_) { return new Set(); }
  }
  let favorites = read();
  root.BLOXIOTradeWatchlist = {
    has: id => favorites.has(id),
    all: () => Array.from(favorites),
    toggle: id => {
      if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
      try { root.localStorage.setItem(KEY, JSON.stringify(Array.from(favorites))); } catch (_) {}
      root.BLOXIOTrade?.refresh?.();
      return favorites.has(id);
    }
  };
})(window);
