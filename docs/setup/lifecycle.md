# Installation lifecycle

The public functions in [install.mjs](../../src/install.mjs) are `planInstall`, `applyInstall`, `planUpgrade`, `applyUpgrade`, `planRemove`, `applyRemove`, `recoverInstall` and `verifyInstall`. Each receives a repository root and optional settings. `sourceRoot` defaults to the current pinned package; tests and programmatic consumers can supply an ordinary fixture package. `config` supplies a validated initial configuration, `native: false` omits native skill entries, and `plan` binds apply to a reviewed serialized plan.

Plans include operation kind, package identity, changed paths and before/after hashes, input identities, configuration, preserved paths, conflicts and coverage. Their identity binds the repository, selected source and expected target content. Plan functions do not mutate files or run commands. A plan containing conflicts is reviewable but cannot be applied.

`.scopeway/install.json` is the installation ownership receipt. Its versioned entries retain original, previous installed base and new installed content as SHA-256 plus base64-encoded bytes. Block entries additionally identify their exact managed region. This supports comparison and restoration without treating the receipt as authenticated evidence.

`verifyInstall(root)` checks receipt structure, required runtime and loader files, package identity, managed hashes and pending transactions. Missing or changed managed runtime files fail verification. Valid project configuration edits and text outside owned blocks remain allowed. The public `verify` command includes this check when installed files are present, including the case where the receipt was removed. A writer that changes both files and their receipt consistently is outside this cooperative integrity guarantee.

| Operation | Behavior |
| --- | --- |
| Repeated init | Identical selected input makes no content changes. |
| Upgrade | Compare the last installed bytes, current local bytes and proposed bytes. Refuse conflicting managed edits and plan drift. |
| Configuration | Retain existing valid configuration byte for byte; a differing explicitly supplied configuration requires an explicit merge. |
| Root instruction blocks | Replace only the owned marked region. Preserve text before and after it. |
| Pre-existing matching content | Leave it unowned so removal cannot delete it. |
| Removed selection or obsolete runtime file | Remove only the unchanged owned file; edited obsolete content blocks upgrade. |
| Removal | Restore prior owned content or delete unchanged created files. Retain modified content, project tasks and unowned files. |

To change the installed version, invoke the intended package from the project root. Substitute the absolute path to the new artifact and run the preview first.

```sh
npm exec --offline --yes --ignore-scripts --package="/path/to/agent-scopeway-0.1.0.tgz" -- scopeway upgrade --root . --dry-run
npm exec --offline --yes --ignore-scripts --package="/path/to/agent-scopeway-0.1.0.tgz" -- scopeway upgrade --root .
node tools/scopeway.mjs verify
```

The installed project CLI uses its pinned runtime as the source for selection changes. Its `--source-root` option can also point to a separate local Scopeway checkout. For removal, run `node /path/to/agent-scopeway/bin/scopeway.mjs remove --root <project> --dry-run`, review the plan, and repeat without `--dry-run`. [Repository-link setup and local package verification](README.md)

The runtime source inventory is explicit and bounded. Linked source or target paths, traversal, unsafe platform aliases and unowned destination collisions are rejected. Source paths and final destinations are checked independently. A configured protected destination produces a conflict before its existing content is inspected; apply and recovery preserve the boundary. Configuration itself is read as owning metadata to establish that policy. Selected rule pack identities, skill entrypoints, collection license and declared support-file identities are verified before copying.

Apply serializes writers with the shared cooperative install lock. It journals exact before/after bytes before mutations, checks each expected input at the mutation boundary and commits the receipt last. A caught failure restores prior bytes when no new conflicting edit appeared. An abruptly stopped process leaves a journal and lock for explicit recovery.

A file-backed lock, receipt or content hash is not a security sandbox or authenticated identity. An adversarial process with the same filesystem authority can change repository files. Host permissions and actual authorization remain separate controls. The schema is [install.schema.json](../../schemas/install.schema.json).

Unknown future receipt or transaction versions fail rather than being reinterpreted. The current version has no automatic downgrade or destructive schema migration. Preserve the original record and use a compatible runtime or a reviewed migration.
