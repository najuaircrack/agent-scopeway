import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateReading } from '../src/reading.mjs';

test('producer fixture satisfies the shared boundary without coercing unknown to zero', () => {
  const values = JSON.parse(fs.readFileSync(new URL('../../../fixtures/readings.json', import.meta.url), 'utf8'));
  assert.deepEqual(values.map(validateReading), values);
  assert.equal(validateReading(values[0]).valueMs, 0);
  assert.equal(validateReading(values[2]).valueMs, null);
});

test('malformed values are rejected', () => {
  for (const value of [{ id: '', valueMs: 1 }, { id: 'x' }, { id: 'x', valueMs: -1 }, { id: 'x', valueMs: NaN }, { id: 'x', valueMs: '2' }]) assert.throws(() => validateReading(value));
});
