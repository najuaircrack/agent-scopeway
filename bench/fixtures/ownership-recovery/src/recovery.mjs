export function recoverLease(state, { expectedRevision, ownerStopped, nextOwner, now }) {
  if (now <= state.lease.expiresAt) throw new Error('Lease is still recent');
  return { revision: state.revision + 1, lease: { owner: nextOwner, expiresAt: now + 1000, alive: true }, pending: [], history: [] };
}
