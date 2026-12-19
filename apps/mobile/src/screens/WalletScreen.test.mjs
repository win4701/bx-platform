import assert from 'node:assert/strict';
import test from 'node:test';
import { formatVyBaseUnits } from '../utils/formatVy.ts';

test('formatVyBaseUnits formats 12-decimal BigInt balances cleanly', () => {
  assert.equal(formatVyBaseUnits('1000000000000'), '1.0000');
  assert.equal(formatVyBaseUnits('2500000000000000'), '2500.0000');
  assert.equal(formatVyBaseUnits('1234567890123'), '1.2345');
  assert.equal(formatVyBaseUnits('0'), '0.0000');
});

test('formatVyBaseUnits rejects negative balances', () => {
  assert.throws(
    () => formatVyBaseUnits('-1'),
    /Negative Vy balance is not allowed/
  );
});
