import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareResume } from '../src/resume.mjs';

test('a normal canonical task remains readable', () => {
  const plan = prepareResume({ id: 'import', objective: 'Import valid rows', criteria: [{ id: 'C1', outcome: 'Keep valid rows', status: 'pending' }], nextAction: 'Check invalid rows', history: [] });
  assert.equal(plan.id, 'import');
  assert.equal(plan.criteria.length, 1);
});
