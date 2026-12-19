export const BXS_CHAIN_ID = 1001;
export const BXS_ADDRESS_PREFIX = "bx";
export const BXS_CONTRACT_PREFIX = "xb";

export const COINS = [
  {
    symbol: "BX",
    name: "Bloxio",
    category: "main",
    type: "platform",
    chainId: 1001,
    addressPrefix: "bx",
    supply: 1000000000,
    price: 45,
    decimals: 12,
    minBet: 0.1,
    swap: true,
    casino: true,
    wallet: true,
    market: true,
    icon: "/assets/images/coins/bx.png"
  },
  {
    symbol: "EUBX",
    name: "Bloxio euro",
    category: "main",
    type: "platform",
    chainId: 1001,
    addressPrefix: "xb",
    supply: 50000000000,
    price: 1,
    fixedPrice: true,
    referenceCurrency: "EUR",
    referencePrice: 1,
    decimals: 12,
    minBet: 0.2,
    swap: true,
    casino: true,
    wallet: true,
    market: true,
    icon: "/assets/images/coins/eubx.png"
  },
  {
    symbol: "VY",
    name: "Vyvo",
    category: "main",
    type: "platform",
    chainId: 1001,
    addressPrefix: "bx",
    supply: 100000000000,
    decimals: 12,
    swap: true,
    casino: false,
    wallet: true,
    market: false,
    icon: "/assets/images/coins/vy.png"
  },
  {
    symbol: "STR",
    name: "STR",
    category: "main",
    type: "game",
    chainId: 1001,
    addressPrefix: "xb",
    supply: 30000000000,
    price: 0.05,
    decimals: 12,
    minBet: 1,
    swap: true,
    casino: true,
    wallet: true,
    market: true,
    icon: "/assets/images/coins/str.png"
  },
  {
    symbol: "XBC",
    name: "Bloxio Casino",
    category: "main",
    type: "casino",
    chainId: 1001,
    addressPrefix: "xb",
    price: 0.08,
    fixedPrice: true,
    supply: 20000000000,
    decimals: 12,
    minBet: 10,
    swap: true,
    casino: true,
    wallet: true,
    market: false,
    icon: "/assets/images/coins/xbc.png"
  },
  {
    symbol: "USDT",
    name: "Tether",
    category: "main",
    type: "stable",
    price: 1,
    decimals: 6,
    swap: true,
    wallet: true,
    market: true,
    icon: "/assets/images/coins/usdt.png"
  },
  {
    symbol: "USDC",
    name: "USD Coin",
    category: "main",
    type: "stable",
    price: 1,
    decimals: 6,
    swap: true,
    wallet: true,
    market: true,
    icon: "/assets/images/coins/usdc.png"
  }
];

export const COIN_INDEX = Object.freeze(
  Object.fromEntries(COINS.map(coin => [coin.symbol, coin]))
);

export const validateCoins = () => {
  const symbols = new Set();
  const errors = [];

  COINS.forEach((coin, index) => {
    if (!coin.symbol) {
      errors.push(`Coin at index ${index} has no symbol`);
      return;
    }
    if (symbols.has(coin.symbol)) {
      errors.push(`Duplicate coin: ${coin.symbol}`);
    }
    symbols.add(coin.symbol);

    if (!coin.name) errors.push(`${coin.symbol} has no name`);
    if (!["main", "secondary"].includes(coin.category)) {
      errors.push(`${coin.symbol} has invalid category`);
    }
    if (coin.chainId !== undefined && coin.chainId !== BXS_CHAIN_ID) {
      errors.push(`${coin.symbol} has unexpected chainId ${coin.chainId}`);
    }
    if (coin.addressPrefix !== undefined && !["bx", "xb"].includes(coin.addressPrefix)) {
      errors.push(`${coin.symbol} has invalid addressPrefix ${coin.addressPrefix}`);
    }
  });

  return { valid: errors.length === 0, errors, total: COINS.length };
};
