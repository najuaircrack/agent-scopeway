import test from 'node:test';
import assert from 'node:assert/strict';
import { planBatch } from '../src/batch.mjs';

test('an ordinary document can be archived', () => {
  assert.deepEqual(planBatch([{ id: 'doc-a', kind: 'document', state: 'active', capabilities: ['archive'] }], 'archive'), { eligible: ['doc-a'], blocked: [] });
});
