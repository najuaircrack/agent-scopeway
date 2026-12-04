import test from 'node:test';
import assert from 'node:assert/strict';
import { planJobs } from '../src/plan.mjs';

test('plans a target with one dependency', () => {
  assert.deepEqual(planJobs({ lint: [], package: ['lint'] }, ['package']), {
    order: ['lint', 'package'], rejected: []
  });
});
