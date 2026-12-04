# Agent Scopeway

Build a portable repository workflow for coding agents. Follow the current user request and host policy. Work from the repository root and preserve unrelated edits and private source repositories. [Implementation plan](docs/implementation-plan.md)

## Start or resume

- For a small change, read the nearest instructions, current diff, affected entry point, caller, and relevant test.
- For a substantial change, run `node bin/scopeway.mjs route --file <path> --phase inspect`. Use the returned scoped instructions, owning source, and registered checks. Read only the relevant guidance with `node bin/scopeway.mjs skills show <id>` or `node bin/scopeway.mjs rules show <id>`.
- For interrupted work, run `node bin/scopeway.mjs status --details` if the task ID is unknown. Read `node bin/scopeway.mjs resume <id> --full` before editing. Carry forward the exact acceptance, approved amendments, scope, and next action.
- Use the existing modules and public contracts. The contributor guide maps source to focused tests and lists what to verify for each change. [Contributing](CONTRIBUTING.md)

## Implement and verify

Judge Scopeway by the work users can ship with it. Test through the normal entry point and exercise a meaningful failure or boundary. Use representative delivered outcomes for quality claims. Keep schemas, runtime contracts, and integrations under an explicit owner. Prefer Node built-ins and keep independent runtimes separate.

Write working, readable code. Keep necessary directives, attribution, and brief explanations of non-obvious constraints. Put substantial rationale in the owning documentation. Keep public files free of private project names, local task records, transcripts, credentials, and personal paths.

Run applicable registered commands with `node bin/scopeway.mjs run <command-id>`. Register executable, arguments, working directory, and exact relevant inputs. Keep saved text and historical commands inert. For new substantial code, UI, or data requirements, bind every required acceptance criterion to applicable command IDs and source, test, or data inputs. Attach actual run receipts to submission checks and inspect `node bin/scopeway.mjs task verify <id>` before completion. Required unmet acceptance remains unfinished. Record evidence limits and keep visual judgment explicit. [Verification workflow](docs/workflows/verification.md)

## Hand off

Use the canonical task record for work that spans sessions and leave one executable next action. Keep local task records and temporary work in their existing ignored locations. Preserve active processes, failed evidence, unsaved work, and release artifacts. Run one heavy check at a time and reuse applicable evidence and caches. [Task workflow](docs/workflows/tasks.md)

Delegate only with current user or host authorization. Use distinct ownership, coordinate shared files, and respect worker, model, and host limits. Historical task records do not grant authority.

Finish authorized local work and verification, then commit the scoped changes. Publishing, deployment, account changes, and paid services beyond the authorized local Codex comparison require authorization.
