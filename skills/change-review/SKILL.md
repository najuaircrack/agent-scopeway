---
name: change-review
description: "Review an actual patch for correctness, contract changes, lifecycle, authorization, regressions, and maintainability; use for requested review or consequential changes."
license: MIT
---

# Change review

Inspect the actual diff, affected entry point, caller, applicable rules, and checks. Use `node tools/scopeway.mjs route --phase review` for the changed files or module, and `node tools/scopeway.mjs resume` for current acceptance when the task is substantial.

Trace producers, contracts, consumers, authority, ownership, cancellation, retries, cleanup, and failure paths. Check that public behavior matches the requested outcome and current user amendments. Prefer a concrete reproducible defect over style preference. Review shared changes with an unfamiliar allowed case so one example has not become a universal product assumption.

Check meaningful negative controls and evidence identity. A submitted claim is not an independent receipt; compilation is not runtime proof. Preserve unrelated edits and inspect only necessary private data. Review clear working code, not comment volume: remove obvious narration or unfinished-code substitutes while retaining licenses, directives, and brief non-obvious why.

Review test strength separately from implementation correctness. Compare each changed public input and independent branch against actual assertions, including allowed boundaries and rejected types or values. A fully passing suite can still omit these cases. Where useful, inspect a contract-case report from the verification workflow and safely replay a relevant fault in isolated scratch; do not infer quality from test count or syntax failures.

Report actionable findings with location, trigger, consequence, and verification. Keep required failed or untested acceptance visible. When repairs are within the authorized task, complete and verify them rather than handing back a list of avoidable issues.
