export function formatVyBaseUnits(rawBalance: string, decimals = 12): string {
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(`Invalid decimals value: ${decimals}`);
  }

  const base = BigInt(rawBalance);
  if (base < 0n) {
    throw new Error(`Negative Vy balance is not allowed: ${rawBalance}`);
  }

  const scale = 10n ** BigInt(decimals);
  const whole = base / scale;
  const fraction = (base % scale)
    .toString()
    .padStart(decimals, '0')
    .slice(0, 4);

  return `${whole.toString()}.${fraction}`;
}
