(function (root) {
  "use strict";
  const state = { category:"all", quote:"all", query:"", favoritesOnly:false };
  root.BLOXIOTradeFilters = {
    state,
    setCategory(value) { state.category = String(value || "all").toLowerCase(); },
    setQuote(value) { state.quote = String(value || "all").toUpperCase(); },
    setQuery(value) { state.query = String(value || "").trim().toLowerCase(); },
    setFavoritesOnly(value) { state.favoritesOnly = Boolean(value); },
    apply(rows) {
      const watchlist = root.BLOXIOTradeWatchlist;
      return rows.filter(function (row) {
        const category = state.category === "all" ||
          row.group === state.category ||
          (state.category === "crypto" && row.group === "core");
        const quote = state.quote === "ALL" || row.quote === state.quote;
        const query = !state.query ||
          `${row.base} ${row.quote} ${row.name}`.toLowerCase().includes(state.query);
        const favorite = !state.favoritesOnly || watchlist?.has(row.id);
        return category && quote && query && favorite;
      });
    }
  };
})(window);
