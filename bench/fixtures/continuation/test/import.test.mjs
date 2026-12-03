import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImport } from '../src/import.mjs';

test('one ordinary LF record imports', () => {
  assert.deepEqual(parseImport('id,name,quantity\na, Paper ,2'), { records: [{ id: 'a', name: 'Paper', quantity: 2 }], errors: [] });
});
