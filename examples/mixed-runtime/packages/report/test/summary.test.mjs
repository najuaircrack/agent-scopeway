import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { averageMs } from '../src/summary.mjs';

test('consumer excludes unknown readings and includes measured zero', () => {
  const readings = JSON.parse(fs.readFileSync(new URL('../../../fixtures/readings.json', import.meta.url), 'utf8'));
  assert.equal(averageMs(readings), 6.25);
  assert.equal(averageMs([{ id: 'zero', valueMs: 0 }]), 0);
  assert.equal(averageMs([{ id: 'unknown', valueMs: null }]), null);
  assert.equal(averageMs([]), null);
});
