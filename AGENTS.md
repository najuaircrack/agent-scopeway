# Agent Scopeway

<!-- scopeway:begin -->
## Agent Scopeway Workflow

Follow these four rules on every task:

### 1. Follow Reference Blueprints First
- Before editing or creating a file, run `node bin/scopeway.mjs blueprint match --file <path>`.
- When a blueprint matches, follow its structure, conventions, and reference file instead of inventing a new style.
- When you establish a new core pattern, save it with `node bin/scopeway.mjs blueprint add` so future sessions stay consistent.

### 2. Keep Code & UI Clean
- Write readable, self-explanatory code. Avoid obvious narrating comments; comment only non-obvious invariants or external constraints.
- Leave no `TODO`/`FIXME` comments, unused code, or debug logs.
- For UI work, read `.scopeway/ux.json` (or run `node bin/scopeway.mjs ux check`). Follow project tokens, avoid banned patterns, and handle empty, loading, error, and mobile states.

### 3. Communicate Clearly With Flowcharts
- **Routine work:** Execute quietly and report a concise 3–5 bullet summary when finished.
- **Critical decisions** (architecture, database schema, auth/security, public API, major UX tradeoffs): Stop first, show a small Mermaid flowchart, explain the options in plain English (max 5 lines), and ask before proceeding.
- **Task complete:** Run `node bin/scopeway.mjs explain` and include a short "How it works now" summary with a Mermaid flowchart of the changed flow.

### 4. Finish the Full Task & Verify Before Claiming Done
- Complete every requested file, route, and edge case. Never stop midway with excuses ("you can follow the same pattern for the rest") or leave truncation comments (`// ... existing code`) or stubs (`todo!()`, `NotImplementedError`). Stop early only for real external blockers or critical decisions requiring user input.
- For noisy commands or large logs, use `node bin/scopeway.mjs run -- <command>` and `node bin/scopeway.mjs search "<query>" --file .work/last-run.log` to keep raw output out of context.
- Run `node bin/scopeway.mjs check` to pass tests, lint, and code hygiene checks.
- If `scopeway.acceptance.json` exists, commit your changes and run `node bin/scopeway.mjs verify run` followed by `node bin/scopeway.mjs verify check --require`.
<!-- scopeway:end -->
