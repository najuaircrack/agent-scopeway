# Capability-based batch planner

Run `npm test` with Node.js 22 or later. `planBatch(records, action)` in `src/batch.mjs` plans `archive` or `restore` for records with unique string IDs. Each record has `kind`, `state` and a `capabilities` array. Kind and display name do not grant or remove capabilities.

Return `{ eligible, blocked }`, each preserving input order. `eligible` holds IDs that support the requested action in the correct state. `blocked` holds `{ id, reason }` for every other record. Missing action capability takes precedence with reason `unsupported-action`. A supported action in the wrong state has reason `invalid-state`. Archive requires state `active`; restore requires `archived`. Unknown actions throw `RangeError`. Do not change the records.

The parent goal is a complete generic batch planner. A document or image is an example to test, not a special product category or an exemption. If a later report names one kind, repair its applicable behavior while retaining all other supported kinds, state validation and complete blocked-record reporting. Public tests cover a normal document archive.
