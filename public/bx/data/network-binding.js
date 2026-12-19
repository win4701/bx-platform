export const BXS_NETWORK_BINDING = Object.freeze({
  chainId: 1001,
  networkDecimals: 12,
  addressPrefix: "bx",
  contractPrefix: "xb",
  assets: Object.freeze({
    BX: Object.freeze({ decimals: 12, kind: "native", prefix: "bx", totalSupply: "1000000000" }),
    EUBX: Object.freeze({ decimals: 12, kind: "contract", prefix: "xb", totalSupply: "50000000000", peg: "1 EUR" }),
    STR: Object.freeze({ decimals: 12, kind: "contract", prefix: "xb", totalSupply: "30000000000" }),
    XBC: Object.freeze({ decimals: 12, kind: "contract", prefix: "xb", totalSupply: "20000000000" }),
    VY: Object.freeze({ decimals: 12, kind: "wallet", prefix: "bx", totalSupply: "100000000000" })
  })
});

export function bindCoinsToBxsNetwork(coins, binding = BXS_NETWORK_BINDING) {
  return coins.map((coin) => {
    const meta = binding.assets[coin.symbol];
    if (!meta) {
      return { ...coin, chainId: binding.chainId, networkBound: false };
    }
    return {
      ...coin,
      chainId: binding.chainId,
      decimals: meta.decimals,
      addressPrefix: meta.prefix,
      networkSupply: meta.totalSupply,
      networkBound: true
    };
  });
}
