# Agent Scopeway

<!-- scopeway:begin -->
## Agent Scopeway Workflow

Follow these 4 rules so every session produces clean, consistent, verified work:

### 1. Copy Golden Blueprints First (No Guessing)
- Before editing or creating a file, run `node bin/scopeway.mjs blueprint match --file <path>`.
- If a blueprint exists, **imitate its exact structure, conventions, and golden example file** instead of inventing a new style.
- When you establish a new core pattern or solve a hard architectural problem, save it with `node bin/scopeway.mjs blueprint add` so future sessions and smaller models stay at the same quality bar.

### 2. Clean Code & Anti-Slop
- Write clean, readable, self-explanatory code. **Do not add obvious narrating comments** (only explain non-obvious invariants or external constraints).
- Leave zero `TODO`/`FIXME` placeholders, unused code, or debug logs.
- For UI work, read `.scopeway/ux.json` (or run `node bin/scopeway.mjs ux check`). Follow the project's real tokens, avoid banned AI-slop patterns, and build **empty, loading, error/recovery, and mobile states**—never ship only the happy path.

### 3. Communicate Simply & Teach With Flowcharts
- **Routine work:** Execute quietly without long essays. Report a concise 3–5 bullet summary when done.
- **Critical decisions** (architecture, database schema, auth/security, public API, major UX tradeoffs): **Stop first.** Show a small Mermaid flowchart, explain the 2 options in plain English (max 5 lines), and ask the user before proceeding.
- **Task complete:** Run `node bin/scopeway.mjs explain` and include a short **"How it works now"** plain-English explanation + Mermaid flowchart of the changed flow so the user understands their own codebase.

### 4. Never Claim Done Without Proof
- Run `node bin/scopeway.mjs check` to pass tests, lint, and code hygiene checks.
- If `scopeway.acceptance.json` exists, run `node bin/scopeway.mjs verify run` and `node bin/scopeway.mjs verify check` on the current commit. Missing, failed, skipped, or stale tests mean the task is unfinished.
<!-- scopeway:end -->
