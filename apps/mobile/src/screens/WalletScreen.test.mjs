import assert from 'node:assert/strict';
import test from 'node:test';

function formatVyBaseUnits(rawBalance, decimals = 12) {
  const base = BigInt(rawBalance);
  const scale = 10n ** BigInt(decimals);
  const whole = base / scale;
  const fraction = (base % scale).toString().padStart(decimals, '0').slice(0, 4);
  return `${whole.toString()}.${fraction}`;
}

test('formatVyBaseUnits formats 12-decimal BigInt balances cleanly', () => {
  assert.equal(formatVyBaseUnits('1000000000000'), '1.0000');
  assert.equal(formatVyBaseUnits('2500000000000000'), '2500.0000');
  assert.equal(formatVyBaseUnits('1234567890123'), '1.2345');
  assert.equal(formatVyBaseUnits('0'), '0.0000');
});
