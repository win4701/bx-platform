
"use strict";

/**
 * BLOXIO CASINO ENGINE
 * CommonJS | PostgreSQL | Provably Fair | Transaction-safe Ledger
 * 18 Server-resolved games
 */

const crypto = require("crypto");

const db = require("../database");
const redis = require("../core/redis");
const ledger = require("../core/ledger");
const risk = require("../core/riskEngine");
const ws = require("../ws/wsHub");
const ai = require("../core/aiEngine");
const whale = require("../core/whaleTracker");
const config = require("../config");

// ============================================================
// CONFIGURATION
// ============================================================

const HOUSE_EDGE = 0.01;
const SCALE = 10n ** 18n;

const MAX_PAYOUT = String(
  config.casino?.maxPayout ?? 1000000
);

const MAX_BET = Number(
  config.casino?.maxBet ??
  config.trading?.maxBet ??
  500
);

const MAX_WIN = Number(
  config.casino?.maxWin ??
  config.trading?.maxWin ??
  5000
);

const DAILY_LIMIT = Number(
  config.casino?.maxDailyBet ??
  config.trading?.maxDailyBet ??
  10000
);

const DEFAULT_MAX_BETS = Object.freeze({
  BX: 1000,
  XBC: 500000
});

const MIN_BETS = Object.freeze({
  BX: 0.1,
  XBC: 10,
  STR: 1,
  EUBX: 0.2,
  SHIB: 0.1,
  PEPE: 0.1,
  BONK: 0.1
});

const ASSETS = Object.freeze(
  Object.keys(MIN_BETS)
);

const GAMES = Object.freeze([
  "crash",
  "dice",
  "limbo",
  "mines",
  "hilo",
  "coinflip",
  "plinko",
  "wheel",
  "keno",
  "blackjack",
  "baccarat",
  "roulette",
  "airboss",
  "birds-party",
  "tower-rush",
  "chicken-road",
  "bananafarm",
  "fruitparty"
]);

// ============================================================
// DECIMAL ARITHMETIC
// ============================================================

function toUnits(value, name = "amount") {

  if (
    (typeof value !== "string" &&
     typeof value !== "number") ||
    (typeof value === "number" &&
     !Number.isFinite(value))
  ) {
    throw new Error(`invalid_${name}`);
  }

  const s = String(value).trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(s)) {
    throw new Error(`invalid_${name}`);
  }

  const [whole, fraction = ""] = s.split(".");

  return (
    BigInt(whole) * SCALE +
    BigInt(fraction.padEnd(18, "0"))
  );
}

function fromUnits(value) {

  const negative = value < 0n;
  const absolute = negative ? -value : value;

  const whole = absolute / SCALE;

  const fraction = (absolute % SCALE)
    .toString()
    .padStart(18, "0")
    .replace(/0+$/, "");

  return (
    `${negative ? "-" : ""}${whole}` +
    (fraction ? `.${fraction}` : "")
  );
}

function multiplyUnits(amount, multiplier) {

  if (
    !Number.isFinite(multiplier) ||
    multiplier < 0 ||
    multiplier > 1e9
  ) {
    throw new Error("invalid_multiplier");
  }

  const multiplierUnits = toUnits(
    multiplier.toFixed(18),
    "multiplier"
  );

  return (
    amount * multiplierUnits
  ) / SCALE;
}

function finite(value, name) {

  const n = Number(value);

  if (!Number.isFinite(n)) {
    throw new Error(`invalid_${name}`);
  }

  return n;
}

function int(value, name, min, max) {

  const n = finite(value, name);

  if (
    !Number.isInteger(n) ||
    n < min ||
    n > max
  ) {
    throw new Error(`invalid_${name}`);
  }

  return n;
}

function validateUserId(value) {

  const id = String(value ?? "");

  if (!/^[1-9]\d*$/.test(id)) {
    throw new Error("authentication_required");
  }

  if (!Number.isSafeInteger(Number(id))) {
    throw new Error("invalid_user_id");
  }

  return id;
}

// ============================================================
// PROVABLY FAIR RNG
// ============================================================

function hmac(
  serverSeed,
  clientSeed,
  nonce,
  cursor = null
) {

  const message = cursor == null
    ? `${clientSeed}:${nonce}`
    : `${clientSeed}:${nonce}:${cursor}`;

  return crypto
    .createHmac("sha256", serverSeed)
    .update(message)
    .digest("hex");
}

function hashToUnit(hash) {

  const value = BigInt(
    `0x${hash.slice(0, 13)}`
  );

  const max = (1n << 52n) - 1n;

  return Number(value) / Number(max);
}

function validateFairness(state) {

  if (
    !state ||
    typeof state.serverSeed !== "string" ||
    !state.serverSeed ||
    typeof state.clientSeed !== "string" ||
    !state.clientSeed ||
    !Number.isSafeInteger(Number(state.nonce)) ||
    Number(state.nonce) < 0
  ) {
    throw new Error("invalid_fairness_state");
  }
}

function rng(state) {

  validateFairness(state);

  return hashToUnit(
    hmac(
      state.serverSeed,
      state.clientSeed,
      Number(state.nonce)
    )
  );
}

function randomSource(state) {

  validateFairness(state);

  let cursor = 0;

  return () => {

    const value = cursor === 0
      ? rng(state)
      : hashToUnit(
          hmac(
            state.serverSeed,
            state.clientSeed,
            Number(state.nonce),
            cursor
          )
        );

    cursor++;

    return Math.min(
      value,
      1 - Number.EPSILON
    );
  };
}

// ============================================================
// RANDOM HELPERS
// ============================================================

const pick = (r, list) => {

  return list[
    Math.min(
      list.length - 1,
      Math.floor(r() * list.length)
    )
  ];
};

function shuffle(r, list) {

  const a = list.slice();

  for (let i = a.length - 1; i > 0; i--) {

    const j = Math.floor(
      r() * (i + 1)
    );

    [a[i], a[j]] = [a[j], a[i]];
  }

  return a;
}

function result(
  outcome,
  win,
  multiplier,
  extra = {}
) {

  if (
    !Number.isFinite(multiplier) ||
    multiplier < 0
  ) {
    throw new Error("invalid_game_multiplier");
  }

  return {
    result: outcome,
    win: Boolean(win),
    multiplier,
    ...extra
  };
}

// ============================================================
// CARD HELPERS
// ============================================================

function drawCard(r) {

  const rank = 1 + Math.floor(r() * 13);

  return {
    rank,
    value: Math.min(rank, 10),
    suit: ["S", "H", "D", "C"][
      Math.floor(r() * 4)
    ]
  };
}

function blackjackTotal(cards) {

  let total = cards.reduce(
    (sum, card) => sum + card.value,
    0
  );

  let aces = cards.filter(
    card => card.rank === 1
  ).length;

  while (aces-- > 0 && total + 10 <= 21) {
    total += 10;
  }

  return total;
}

// ============================================================
// SLOT ENGINE
// ============================================================

function slotRound(r, lines, theme) {

  const symbols = theme === "banana"
    ? [
        "banana",
        "coconut",
        "monkey",
        "gold",
        "wild",
        "scatter"
      ]
    : [
        "grape",
        "lemon",
        "orange",
        "berry",
        "seven",
        "wild",
        "scatter"
      ];

  const grid = Array.from(
    { length: 3 },
    () => Array.from(
      { length: 5 },
      () => pick(r, symbols)
    )
  );

  const pay = {
    banana: 2,
    coconut: 2.5,
    monkey: 4,
    gold: 8,
    grape: 2,
    lemon: 2,
    orange: 3,
    berry: 4,
    seven: 12,
    wild: 10,
    scatter: 0
  };

  let winningLines = 0;
  let totalMultiplier = 0;

  for (let line = 0; line < Math.min(lines, 25); line++) {

    const pattern = Array.from(
      { length: 5 },
      (_, col) =>
        (line + col * (line % 2 ? 2 : 1)) % 3
    );

    const symbolsOnLine = pattern.map(
      (row, col) => grid[row][col]
    );

    const first = symbolsOnLine[0] === "wild"
      ? symbolsOnLine.find(s => s !== "wild") || "wild"
      : symbolsOnLine[0];

    let count = 0;

    for (const symbol of symbolsOnLine) {

      if (symbol === first || symbol === "wild") {
        count++;
      } else {
        break;
      }
    }

    if (count >= 3 && first !== "scatter") {

      winningLines++;

      totalMultiplier +=
        (pay[first] || 2) *
        (count === 3 ? 1 : count === 4 ? 2 : 5) /
        lines;
    }
  }

  return {
    grid,
    winningLines,
    activeLines: lines,
    theme,
    totalMultiplier
  };
}

// ============================================================
// GAME ENGINE — 18 GAMES
// ============================================================

function play({ game, r, data = {} }) {

  if (typeof r !== "function") {

    const value = finite(r, "random_value");

    if (value < 0 || value > 1) {
      throw new Error("invalid_random_value");
    }

    let used = false;

    r = () => {

      if (used) {
        throw new Error("random_source_required");
      }

      used = true;

      return Math.min(
        value,
        1 - Number.EPSILON
      );
    };
  }

  if (!GAMES.includes(game)) {
    throw new Error("unsupported_game");
  }

  switch (game) {

    // --------------------------------------------------------
    // COIN FLIP
    // --------------------------------------------------------

    case "coinflip": {

      if (!["heads", "tails"].includes(data.side)) {
        throw new Error("invalid_coinflip_side");
      }

      const side = r() < 0.5
        ? "heads"
        : "tails";

      return result(
        { side },
        side === data.side,
        2 * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // DICE
    // --------------------------------------------------------

    case "dice": {

      const target = data.target == null
        ? 50
        : finite(data.target, "target");

      if (target <= 0 || target >= 100) {
        throw new Error("invalid_dice_target");
      }

      const roll = r() * 100;

      return result(
        {
          roll: Number(roll.toFixed(2)),
          target,
          condition: "over"
        },
        roll > target,
        (100 / (100 - target)) * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // LIMBO
    // --------------------------------------------------------

    case "limbo": {

      const target = finite(
        data.targetMultiplier ?? 2,
        "target_multiplier"
      );

      if (target < 1.01 || target > 1000) {
        throw new Error("invalid_target_multiplier");
      }

      const roll = Math.min(
        1000,
        (1 - HOUSE_EDGE) /
        Math.max(Number.EPSILON, 1 - r())
      );

      return result(
        {
          multiplier: Number(roll.toFixed(2)),
          target
        },
        roll >= target,
        target * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // CRASH — SINGLE-ROUND AUTO-CASHOUT
    // Live crash lifecycle remains in crashEngine.
    // --------------------------------------------------------

    case "crash": {

      const target = finite(
        data.autoCashout ?? data.cashout ?? 2,
        "auto_cashout"
      );

      if (target < 1.01 || target > 1000) {
        throw new Error("invalid_cashout");
      }

      const point = Math.min(
        1000,
        (1 - HOUSE_EDGE) /
        Math.max(Number.EPSILON, 1 - r())
      );

      return result(
        {
          crashPoint: Number(point.toFixed(2)),
          autoCashout: target
        },
        point >= target,
        target * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // MINES
    // --------------------------------------------------------

    case "mines": {

      const mineCount = int(
        data.mines ?? 3,
        "mine_count",
        1,
        24
      );

      const boardSize = 25;

      const mineCells = shuffle(
        r,
        Array.from(
          { length: boardSize },
          (_, i) => i
        )
      )
        .slice(0, mineCount)
        .sort((a, b) => a - b);

      const selected = Array.isArray(data.selectedTiles)
        ? data.selectedTiles.map(
            v => int(v, "selected_tile", 0, 24)
          )
        : [Math.floor(r() * boardSize)];

      if (
        !selected.length ||
        new Set(selected).size !== selected.length ||
        selected.length > boardSize - mineCount
      ) {
        throw new Error("invalid_mines_selection");
      }

      const hit = selected.some(
        tile => mineCells.includes(tile)
      );

      let safeProbability = 1;

      for (let i = 0; i < selected.length; i++) {

        safeProbability *=
          (boardSize - mineCount - i) /
          (boardSize - i);
      }

      const multiplier = hit
        ? 0
        : (1 / safeProbability) * (1 - HOUSE_EDGE);

      const hitIndex = selected.findIndex(
        tile => mineCells.includes(tile)
      );

      return result(
        {
          mineCount,
          selectedTiles: selected,
          mineCells,
          hit,
          hitTile: hit ? selected[hitIndex] : null,
          safePicks: hit ? hitIndex : selected.length
        },
        !hit,
        multiplier
      );
    }

    // --------------------------------------------------------
    // PLINKO
    // --------------------------------------------------------

    case "plinko": {

      const rows = int(
        data.rows ?? 16,
        "rows",
        8,
        16
      );

      if (![8, 12, 16].includes(rows)) {
        throw new Error("invalid_plinko_rows");
      }

      const riskLevel = data.risk || "medium";

      if (!["low", "medium", "high"].includes(riskLevel)) {
        throw new Error("invalid_plinko_risk");
      }

      let slot = 0;

      for (let i = 0; i < rows; i++) {
        if (r() >= 0.5) slot++;
      }

      const distance = Math.abs(slot - rows / 2);

      const tables = {
        low: [0.5, 0.8, 1, 1.2, 1.5],
        medium: [0.5, 0.8, 1, 1.5, 3, 6],
        high: [0.2, 0.5, 1, 2, 5, 12]
      };

      const base = tables[riskLevel];

      const index = Math.min(
        base.length - 1,
        Math.round(
          distance / (rows / 2) *
          (base.length - 1)
        )
      );

      const multiplier = base[index] * (1 - HOUSE_EDGE);

      return result(
        {
          rows,
          risk: riskLevel,
          slot,
          path: "server-generated"
        },
        multiplier >= 1,
        multiplier
      );
    }

    // --------------------------------------------------------
    // WHEEL
    // --------------------------------------------------------

    case "wheel": {

      const level = data.risk || "medium";

      const tables = {
        low: [0, 1.2, 1.5, 2],
        medium: [0, 1.5, 2, 4, 8],
        high: [0, 2, 5, 10, 20]
      };

      if (!tables[level]) {
        throw new Error("invalid_wheel_risk");
      }

      const segments = tables[level];

      const segment = Math.floor(
        r() * segments.length
      );

      const multiplier =
        segments[segment] * (1 - HOUSE_EDGE);

      return result(
        {
          risk: level,
          segment,
          segments: segments.length
        },
        multiplier >= 1,
        multiplier
      );
    }

    // --------------------------------------------------------
    // KENO
    // --------------------------------------------------------

    case "keno": {

      const spots = int(
        data.spots ?? 5,
        "spots",
        1,
        10
      );

      const chosen = Array.isArray(data.numbers)
        ? data.numbers.map(
            v => int(v, "keno_number", 1, 40)
          )
        : shuffle(
            r,
            Array.from(
              { length: 40 },
              (_, i) => i + 1
            )
          ).slice(0, spots);

      if (
        chosen.length !== spots ||
        new Set(chosen).size !== chosen.length
      ) {
        throw new Error("invalid_keno_numbers");
      }

      const drawn = shuffle(
        r,
        Array.from(
          { length: 40 },
          (_, i) => i + 1
        )
      ).slice(0, 10);

      const hits = chosen.filter(
        number => drawn.includes(number)
      ).length;

      const table = {
        1: [0, 2],
        2: [0, 1, 3],
        3: [0, 0, 2, 5],
        4: [0, 0, 1.5, 4, 10],
        5: [0, 0, 1, 2, 8, 20],
        6: [0, 0, 0, 2, 5, 15, 35],
        7: [0, 0, 0, 1.5, 3, 10, 25, 60],
        8: [0, 0, 0, 1, 2, 6, 15, 40, 100],
        9: [0, 0, 0, 0, 2, 5, 12, 30, 75, 150],
        10: [0, 0, 0, 0, 1.5, 4, 10, 25, 60, 120, 250]
      };

      const multiplier =
        table[spots][hits] * (1 - HOUSE_EDGE);

      return result(
        {
          chosen,
          drawn,
          hits,
          spots
        },
        multiplier >= 1,
        multiplier
      );
    }

    // --------------------------------------------------------
    // HILO
    // --------------------------------------------------------

    case "hilo": {

      const guess = data.guess || "higher";

      if (!["higher", "lower"].includes(guess)) {
        throw new Error("invalid_hilo_guess");
      }

      const current = drawCard(r);
      const next = drawCard(r);

      const tie = next.rank === current.rank;

      const win = guess === "higher"
        ? next.rank > current.rank
        : next.rank < current.rank;

      const chance = guess === "higher"
        ? (13 - current.rank) / 13
        : (current.rank - 1) / 13;

      const multiplier = tie
        ? 1
        : (1 / Math.max(1 / 13, chance)) *
          (1 - HOUSE_EDGE);

      return result(
        {
          current,
          next,
          guess,
          tie
        },
        tie || win,
        tie ? 1 : multiplier
      );
    }

    // --------------------------------------------------------
    // BLACKJACK — AUTOMATIC DEALER / PLAYER STAND
    // --------------------------------------------------------

    case "blackjack": {

      if (
        data.action != null &&
        data.action !== "deal"
      ) {
        throw new Error(
          "blackjack_action_requires_round_api"
        );
      }

      const deck = shuffle(
        r,
        Array.from(
          { length: 52 },
          (_, i) => ({
            rank: i % 13 + 1,
            value: Math.min(i % 13 + 1, 10),
            suit: ["S", "H", "D", "C"][
              Math.floor(i / 13)
            ]
          })
        )
      );

      const player = [
        deck.pop(),
        deck.pop()
      ];

      const dealer = [
        deck.pop(),
        deck.pop()
      ];

      while (blackjackTotal(player) < 17) {
        player.push(deck.pop());
      }

      while (blackjackTotal(dealer) < 17) {
        dealer.push(deck.pop());
      }

      const pt = blackjackTotal(player);
      const dt = blackjackTotal(dealer);

      const natural =
        player.length === 2 && pt === 21;

      const dealerNatural =
        dealer.length === 2 && dt === 21;

      const win =
        pt <= 21 &&
        (dt > 21 || pt > dt);

      const tie =
        pt === dt && pt <= 21;

      const multiplier =
        natural && !dealerNatural
          ? 2.5
          : tie
            ? 1
            : 2;

      return result(
        {
          player,
          dealer,
          playerTotal: pt,
          dealerTotal: dt,
          outcome: win
            ? "win"
            : tie
              ? "push"
              : "loss"
        },
        win || tie,
        win ? multiplier : tie ? 1 : 0
      );
    }

    // --------------------------------------------------------
    // BACCARAT
    // --------------------------------------------------------

    case "baccarat": {

      const value = () => {

        const card = drawCard(r);

        return card.rank === 1
          ? 1
          : card.rank >= 10
            ? 0
            : card.rank;
      };

      const player = [value(), value()];
      const banker = [value(), value()];

      const sum = cards =>
        cards.reduce(
          (a, b) => a + b,
          0
        ) % 10;

      let ps = sum(player);
      let bs = sum(banker);

      if (ps < 8 && bs < 8) {

        let playerThird = null;

        if (ps <= 5) {
          playerThird = value();
          player.push(playerThird);
          ps = sum(player);
        }

        let bankerDraw = false;

        if (playerThird === null) {
          bankerDraw = bs <= 5;
        } else {
          bankerDraw =
            bs <= 2 ||
            (bs === 3 && playerThird !== 8) ||
            (bs === 4 && playerThird >= 2 && playerThird <= 7) ||
            (bs === 5 && playerThird >= 4 && playerThird <= 7) ||
            (bs === 6 && playerThird >= 6 && playerThird <= 7);
        }

        if (bankerDraw) {
          banker.push(value());
        }

        bs = sum(banker);
      }

      const winner =
        ps > bs
          ? "player"
          : bs > ps
            ? "banker"
            : "tie";

      const betOn = data.betOn || "player";

      if (!["player", "banker", "tie"].includes(betOn)) {
        throw new Error("invalid_baccarat_bet");
      }

      const push =
        winner === "tie" &&
        betOn !== "tie";

      const win =
        winner === betOn || push;

      const multiplier = push
        ? 1
        : betOn === "tie"
          ? 9
          : betOn === "banker"
            ? 1.95
            : 2;

      return result(
        {
          player,
          banker,
          playerTotal: ps,
          bankerTotal: bs,
          winner,
          betOn,
          push
        },
        win,
        multiplier
      );
    }

    // --------------------------------------------------------
    // ROULETTE
    // --------------------------------------------------------

    case "roulette": {

      const betOn = data.rouletteBet || "red";

      const allowed = [
        "red",
        "black",
        "green",
        "odd",
        "even",
        "low",
        "high"
      ];

      if (!allowed.includes(betOn)) {
        throw new Error("invalid_roulette_bet");
      }

      const number = Math.floor(r() * 37);

      const red = new Set([
        1,3,5,7,9,12,14,16,18,
        19,21,23,25,27,30,32,34,36
      ]);

      const color = number === 0
        ? "green"
        : red.has(number)
          ? "red"
          : "black";

      const win =
        betOn === "green"
          ? number === 0
          : betOn === "red" || betOn === "black"
            ? color === betOn
            : betOn === "odd"
              ? number > 0 && number % 2 === 1
              : betOn === "even"
                ? number > 0 && number % 2 === 0
                : betOn === "low"
                  ? number >= 1 && number <= 18
                  : number >= 19;

      const multiplier = betOn === "green"
        ? 36
        : 2;

      return result(
        {
          number,
          color,
          betOn
        },
        win,
        multiplier
      );
    }

    // --------------------------------------------------------
    // AIR BOSS
    // --------------------------------------------------------

    case "airboss": {

      const level = data.risk || "standard";

      const probabilities = {
        low: 0.72,
        standard: 0.52,
        high: 0.32
      };

      const p = probabilities[level];

      if (!p) {
        throw new Error("invalid_airboss_risk");
      }

      const win = r() < p;

      const altitude = Number(
        (
          win
            ? 1 + p * 8 + r() * 8 * (1 - p)
            : 1 + r() * p * 8
        ).toFixed(2)
      );

      return result(
        {
          altitude,
          risk: level
        },
        win,
        (1 / p) * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // BIRDS PARTY
    // --------------------------------------------------------

    case "birds-party": {

      const level = data.volatility || "medium";

      const probabilities = {
        low: 0.72,
        medium: 0.5,
        high: 0.28
      };

      const p = probabilities[level];

      if (!p) {
        throw new Error("invalid_birds_volatility");
      }

      const birds = 1 + Math.floor(r() * 12);
      const win = r() < p;

      return result(
        {
          birds,
          volatility: level
        },
        win,
        (1 / p) * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // TOWER RUSH
    // --------------------------------------------------------

    case "tower-rush": {

      const level = data.difficulty || "normal";

      const probabilities = {
        easy: 0.72,
        normal: 0.5,
        hard: 0.3
      };

      const p = probabilities[level];

      if (!p) {
        throw new Error("invalid_tower_difficulty");
      }

      const target = Math.max(
        2,
        Math.ceil(1 / p)
      );

      const win = r() < p;

      const floors = win
        ? target + Math.floor(
            r() * Math.max(1, 21 - target)
          )
        : 1 + Math.floor(
            r() * (target - 1)
          );

      return result(
        {
          floors,
          targetFloors: target,
          difficulty: level
        },
        win,
        (1 / p) * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // CHICKEN ROAD
    // --------------------------------------------------------

    case "chicken-road": {

      const steps = int(
        data.steps ?? 5,
        "steps",
        1,
        20
      );

      const survival = Math.pow(0.9, steps);

      const survived = r() < survival;

      return result(
        {
          steps,
          survived
        },
        survived,
        (1 / survival) * (1 - HOUSE_EDGE)
      );
    }

    // --------------------------------------------------------
    // BANANA FARM / FRUIT PARTY
    // --------------------------------------------------------

    case "bananafarm":
    case "fruitparty": {

      const lines = int(
        data.lines ?? 10,
        "lines",
        1,
        25
      );

      const spin = slotRound(
        r,
        lines,
        game === "bananafarm"
          ? "banana"
          : "fruit"
      );

      const win = spin.totalMultiplier > 0;

      return result(
        spin,
        win,
        spin.totalMultiplier * (1 - HOUSE_EDGE)
      );
    }

    default:
      throw new Error("unsupported_game");
  }
}

// ============================================================
// RISK VALIDATION
// ============================================================

async function checkRisk(
  userId,
  wager,
  asset,
  client
) {

  const amount = Number(
    fromUnits(wager)
  );

  const maxBet = Number(
    config.casino?.maxBets?.[asset] ??
    DEFAULT_MAX_BETS[asset] ??
    MAX_BET
  );

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(maxBet) ||
    maxBet <= 0 ||
    amount > maxBet
  ) {
    throw new Error("BET_LIMIT_EXCEEDED");
  }

  if (amount < MIN_BETS[asset]) {
    throw new Error("MINIMUM_BET_NOT_MET");
  }

  if (typeof risk.getUserRisk === "function") {

    const score = await risk.getUserRisk(userId);

    if (score > 5 && amount > maxBet / 2) {
      throw new Error("BET_LIMIT_EXCEEDED");
    }
  }

  if (
    !Number.isFinite(DAILY_LIMIT) ||
    DAILY_LIMIT <= 0
  ) {
    throw new Error("invalid_daily_limit_configuration");
  }

  const q = await client.query(
    `
      SELECT COALESCE(SUM(bet), 0) AS total
      FROM casino_sessions
      WHERE user_id = $1
        AND created_at >= NOW() - INTERVAL '1 day'
        AND COALESCE(result->>'currency', 'BX') = $2
    `,
    [userId, asset]
  );

  const dailyTotal = Number(
    q.rows[0]?.total || 0
  );

  if (dailyTotal + amount > DAILY_LIMIT) {
    throw new Error("DAILY_LIMIT_EXCEEDED");
  }
}

// ============================================================
// SAFE POST-COMMIT SIDE EFFECTS
// ============================================================

function safeSideEffect(label, callback) {

  return Promise.resolve()
    .then(callback)
    .catch(error => {

      console.error(
        `[CasinoEngine] ${label} failed after commit:`,
        error.message
      );

      return null;
    });
}

// ============================================================
// GAME PROCESSING
// ============================================================

async function processGame({
  userId,
  game,
  bet,
  data = {},
  currency
}) {

  userId = validateUserId(userId);

  if (
    typeof game !== "string" ||
    !GAMES.includes(game)
  ) {
    throw new Error("unsupported_game");
  }

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error("invalid_game_data");
  }

  const asset = String(
    currency || data.currency || "BX"
  )
    .trim()
    .toUpperCase();

  if (!ASSETS.includes(asset)) {
    throw new Error("unsupported_casino_currency");
  }

  const wager = toUnits(bet, "bet");

  if (wager <= 0n) {
    throw new Error("invalid_bet");
  }

  const cleanData = { ...data };
  delete cleanData.currency;

  const cacheKey = `casino:seed:${userId}`;

  const committed = await db.transaction(
    async client => {

      // Create the user's fairness record once.

      await client.query(
        `
          INSERT INTO casino_seeds
            (user_id, server_seed, client_seed, nonce)
          VALUES ($1, $2, $3, 0)
          ON CONFLICT (user_id) DO NOTHING
        `,
        [
          userId,
          crypto.randomBytes(32).toString("hex"),
          crypto.randomBytes(16).toString("hex")
        ]
      );

      // Lock the seed row.
      // This serializes concurrent rounds for one user.

      const seedResult = await client.query(
        `
          SELECT server_seed, client_seed, nonce
          FROM casino_seeds
          WHERE user_id = $1
          FOR UPDATE
        `,
        [userId]
      );

      if (!seedResult.rows.length) {
        throw new Error("casino_seed_unavailable");
      }

      const state = {
        serverSeed: seedResult.rows[0].server_seed,
        clientSeed: seedResult.rows[0].client_seed,
        nonce: Number(seedResult.rows[0].nonce)
      };

      validateFairness(state);

      // Daily risk check happens while the user's seed row is locked.

      await checkRisk(
        userId,
        wager,
        asset,
        client
      );

      // Server-side outcome only.

      const gameResult = play({
        game,
        r: randomSource(state),
        data: cleanData
      });

      let payout = gameResult.win
        ? multiplyUnits(
            wager,
            gameResult.multiplier
          )
        : 0n;

      const payoutLimit = toUnits(
        MAX_PAYOUT,
        "max_payout"
      );

      if (payout > payoutLimit) {
        payout = payoutLimit;
      }

      const payoutText = fromUnits(payout);
      const payoutNumber = Number(payoutText);
      const betText = fromUnits(wager);

      if (
        !Number.isFinite(payoutNumber) ||
        payout < 0n
      ) {
        throw new Error("invalid_payout");
      }

      if (typeof risk.checkWin === "function") {
        await risk.checkWin(payoutNumber);
      }

      if (
        !Number.isFinite(MAX_WIN) ||
        MAX_WIN <= 0 ||
        payoutNumber > MAX_WIN
      ) {
        throw new Error("WIN_LIMIT_EXCEEDED");
      }

      // Debit and credit use the same transaction.

      await ledger.debit({
        userId,
        asset,
        amount: betText,
        reason: "casino_bet",
        tx: client
      });

      if (payout > 0n) {

        await ledger.credit({
          userId,
          asset,
          amount: payoutText,
          reason: "casino_win",
          tx: client
        });
      }

      const serverSeedHash = crypto
        .createHash("sha256")
        .update(state.serverSeed)
        .digest("hex");

      // Store the commitment, not the unrevealed server seed.

      const storedResult = {
        result: gameResult.result,
        win: gameResult.win,
        currency: asset
      };

      await client.query(
        `
          INSERT INTO casino_sessions
          (
            user_id,
            game,
            bet,
            payout,
            multiplier,
            result,
            server_seed_hash,
            client_seed,
            nonce,
            created_at
          )
          VALUES
          ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, NOW())
        `,
        [
          userId,
          game,
          betText,
          payoutText,
          gameResult.multiplier.toFixed(18),
          JSON.stringify(storedResult),
          serverSeedHash,
          state.clientSeed,
          state.nonce
        ]
      );

      // Increment nonce in the same transaction.

      await client.query(
        `
          UPDATE casino_seeds
          SET nonce = nonce + 1
          WHERE user_id = $1
        `,
        [userId]
      );

      return {
        gameResult,
        payout: payoutText,
        nonce: state.nonce,
        serverSeedHash,
        clientSeed: state.clientSeed,
        bet: betText
      };
    }
  );

  // PostgreSQL remains authoritative.

  await safeSideEffect(
    "seed cache invalidation",
    () => redis.delCache(cacheKey)
  );

  const betNumber = Number(committed.bet);
  const payoutNumber = Number(committed.payout);

  // Non-critical integrations cannot reverse a committed wager.

  await Promise.all([

    typeof ai.recordGame === "function"
      ? safeSideEffect(
          "AI memory",
          () => ai.recordGame({
            userId,
            game,
            bet: betNumber,
            payout: payoutNumber,
            currency: asset
          })
        )
      : Promise.resolve(),

    typeof whale.track === "function"
      ? safeSideEffect(
          "whale tracking",
          () => whale.track({
            userId,
            game,
            bet: betNumber,
            payout: payoutNumber,
            currency: asset
          })
        )
      : Promise.resolve(),

    typeof ws.publish === "function"
      ? safeSideEffect(
          "casino realtime event",
          () => ws.publish("casino", {
            type: "game",
            user: userId,
            game,
            bet: betNumber,
            payout: payoutNumber,
            currency: asset
          })
        )
      : Promise.resolve(),

    payoutNumber >= betNumber * 10 &&
    typeof ws.publish === "function"
      ? safeSideEffect(
          "big win event",
          () => ws.publish("casino", {
            type: "big_win",
            user: userId,
            game,
            payout: payoutNumber,
            currency: asset
          })
        )
      : Promise.resolve()
  ]);

  return {
    game,
    result: committed.gameResult.result,
    win: committed.gameResult.win,
    bet: committed.bet,
    payout: committed.payout,
    multiplier: committed.gameResult.multiplier,
    currency: asset,
    nonce: committed.nonce,
    serverSeedHash: committed.serverSeedHash,
    clientSeed: committed.clientSeed
  };
}

// ============================================================
// SERVER SEED ROTATION
// ============================================================

async function rotateSeed(userId) {

  userId = validateUserId(userId);

  const newServerSeed = crypto
    .randomBytes(32)
    .toString("hex");

  const newClientSeed = crypto
    .randomBytes(16)
    .toString("hex");

  const previous = await db.transaction(
    async client => {

      await client.query(
        `
          INSERT INTO casino_seeds
            (user_id, server_seed, client_seed, nonce)
          VALUES ($1, $2, $3, 0)
          ON CONFLICT (user_id) DO NOTHING
        `,
        [
          userId,
          crypto.randomBytes(32).toString("hex"),
          crypto.randomBytes(16).toString("hex")
        ]
      );

      const q = await client.query(
        `
          SELECT server_seed, client_seed, nonce
          FROM casino_seeds
          WHERE user_id = $1
          FOR UPDATE
        `,
        [userId]
      );

      if (!q.rows.length) {
        throw new Error("casino_seed_unavailable");
      }

      await client.query(
        `
          UPDATE casino_seeds
          SET server_seed = $1,
              client_seed = $2,
              nonce = 0
          WHERE user_id = $3
        `,
        [
          newServerSeed,
          newClientSeed,
          userId
        ]
      );

      return q.rows[0];
    }
  );

  await safeSideEffect(
    "seed cache invalidation",
    () => redis.delCache(`casino:seed:${userId}`)
  );

  return {
    success: true,

    revealedServerSeed:
      previous.server_seed,

    previousClientSeed:
      previous.client_seed,

    previousNonce:
      Number(previous.nonce),

    newServerSeedHash: crypto
      .createHash("sha256")
      .update(newServerSeed)
      .digest("hex"),

    newClientSeed
  };
}

// ============================================================
// FAIRNESS VERIFICATION
// ============================================================

function verify({
  serverSeed,
  clientSeed,
  nonce
}) {

  const state = {
    serverSeed,
    clientSeed,
    nonce: Number(nonce)
  };

  validateFairness(state);

  return rng(state);
}

function verifyGame({
  serverSeed,
  clientSeed,
  nonce,
  game,
  data = {}
}) {

  const state = {
    serverSeed,
    clientSeed,
    nonce: Number(nonce)
  };

  validateFairness(state);

  return play({
    game,
    r: randomSource(state),
    data
  });
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  processGame,
  rotateSeed,
  verify,
  verifyGame,
  play,
  rng,

  getGames: () => GAMES.slice(),

  getCurrencies: () => ({
    ...MIN_BETS
  })
};
