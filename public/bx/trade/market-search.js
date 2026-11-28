(function (root) {
  "use strict";
  root.BLOXIOTradeSearch = {
    bind(input, onChange) {
      if (!input || input.dataset.bxSearchBound === "1") return;
      input.dataset.bxSearchBound = "1";
      let frame = 0;
      input.addEventListener("input", function () {
        if (frame) cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () {
          onChange(input.value);
          frame = 0;
        });
      });
      input.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          input.value = "";
          onChange("");
        }
      });
    }
  };
})(window);
