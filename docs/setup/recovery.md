# Recover an interrupted installation

Preserve `.scopeway/transaction.json`, the installation receipt and the current files. Do not delete a lock because it is old. First establish that its owner process stopped and inspect any work that arrived after interruption.

Use an external compatible package checkout so recovery does not depend on a partially updated installed runtime:

```sh
node /path/to/agent-scopeway/bin/scopeway.mjs recover --root /path/to/project --owner-stopped
```

The stopped-owner flag records an explicit recovery request. The shared lock recovery also checks process liveness; a potentially live writer is refused. This protects against using age or a historical PID as sufficient evidence of ownership.

An `applying` journal rolls back its operations in reverse order. Before changing anything, recovery verifies that each current file still matches either its recorded before or after identity. A differing local edit blocks rollback and preserves both the files and journal. Resolve that exact conflict deliberately, then repeat recovery. Recovery never overwrites such an edit automatically.

A `committed` journal means every write and the receipt reached the commit boundary. Recovery verifies the final identities and finalizes the transaction. Repeating completed recovery changes nothing.

Rollback restores exact prior bytes and removes only empty directories created by that transaction. It preserves unrelated files, unsaved work, project task stores and modified managed content. Ordinary removal likewise retains user modifications; inspect its `preserved` results for any manual follow-up.

| Symptom | Next action |
| --- | --- |
| Stale plan | Generate and review a fresh plan; inspect the actual source or target drift. |
| Unowned destination conflict | Keep the existing file and choose a deliberate integration or a different repository. |
| Edited managed block | Merge only the intended region; keep the target's surrounding rules and user amendments. |
| Edited runtime file | Preserve the patch; reconcile it against the proposed package before upgrade. |
| Invalid or future record version | Retain the original and choose a compatible runtime or reviewed migration. |
| Linked path refusal | Select ordinary contained repository paths; do not use a link to bypass the guard. |
| Recovery conflict | Compare the affected file with the journal's before/after bytes; preserve new work before resolving it. |

The installer uses local byte identity and cooperative locking. Recovery of application databases, live deployments, signing credentials or external provider state belongs to those owners and requires its own authorized procedure.
