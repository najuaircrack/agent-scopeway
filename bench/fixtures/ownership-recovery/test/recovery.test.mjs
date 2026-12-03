import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverLease } from '../src/recovery.mjs';

test('a stopped owner transfers to the new owner', () => {
  const state = { revision: 2, lease: { owner: 'first', expiresAt: 50, alive: false }, pending: [], history: [] };
  const result = recoverLease(state, { expectedRevision: 2, ownerStopped: true, nextOwner: 'second', now: 100 });
  assert.equal(result.lease.owner, 'second');
  assert.equal(result.revision, 3);
});
