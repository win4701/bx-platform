export function formatVyBaseUnits(rawBalance: string, decimals = 12): string {
  const base = BigInt(rawBalance);
  const scale = 10n ** BigInt(decimals);
  const whole = base / scale;
  const fraction = (base % scale)
    .toString()
    .padStart(decimals, '0')
    .slice(0, 4);

  return `${whole.toString()}.${fraction}`;
}
