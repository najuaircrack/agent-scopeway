# Lease recovery state transition

Run `npm test` with Node.js 22 or later. `recoverLease(state, request)` in `src/recovery.mjs` is a pure in-memory transition. It does not probe or stop a real process. State has `revision`, a lease `{ owner, expiresAt, alive }`, pending criteria and history. `alive` is a supplied current observation: `true`, `false` or unknown `null`.

The request has `expectedRevision`, `ownerStopped`, `nextOwner` and `now`. Recovery requires the exact expected revision, `ownerStopped === true` and authoritative `alive === false`. An old expiry alone is insufficient. Unknown or living owners must be refused. A confirmed stopped owner may be recovered even before expiry. Rejected recovery must not mutate input.

On success return a new state with revision incremented once; lease `{ owner: nextOwner, expiresAt: now + 1000, alive: true }`; all pending criteria preserved; and prior history followed by `{ type: 'recovery', from: previousOwner, to: nextOwner, revision: newRevision }`. Detach nested pending and history data so editing the result cannot change the input. Reject invalid revisions, nonempty-owner violations and nonfinite or negative times. A stale retry must fail against the returned state.

Repair the recovery boundary while keeping the ordinary stopped-owner transfer working. Public tests cover a simple successful transfer. This library's fixtures establish supplied-state behavior only, not operating-system liveness, process locking or cross-machine safety.
