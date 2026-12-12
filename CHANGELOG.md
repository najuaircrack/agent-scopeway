# Changelog

## Unreleased

- Verify checkout cleanliness after execution, record runner and report digests and optionally pin the expected receipt. Regenerate old receipts.
- Add seeded paired benchmarks with 30 tasks, per-model comparisons, token counts and optional cost estimates.
- Preview local blueprints, expose read-only MCP tools and measure log compaction.
- Compare PNGs and Chromium screenshots and publish quality reports in GitHub Actions.

## 0.2.0

Redesigned Agent Scopeway into a zero-dependency CLI focused on four workflows:

- **Reference Blueprints (`scopeway blueprint`)**: Record reference files, rationale, and explicit conventions so every session and model size stays consistent.
- **Checks & Code Hygiene (`scopeway check`)**: Run configured tests/linters plus changed-file hygiene scanning for unfinished `TODO`/`FIXME` comments, obvious narrating comments, and debug logs.
- **UX Contract Gate (`scopeway ux`)**: Replaces bundled design skills with one `.scopeway/ux.json` contract covering banned UI patterns and `empty`/`loading`/`error`/`mobile` states.
- **Commit-Bound Verification (`scopeway verify`)**: Ties acceptance criteria to named tests on the current Git commit SHA using `node:test`, JUnit XML (Vitest, Jest, Pytest, Go, Cargo), or TAP.
- **Visual Handoffs (`scopeway explain`, `AGENTS.md`)**: Generates concise Markdown + Mermaid summaries with diff stats and inter-file import edges.
- **Lightweight Init (`scopeway init`)**: Removed vendored `.scopeway/runtime/` installs, base64 receipts, regex import graphs, literal search, and remote role imports.

## 0.1.0

Initial prototype with vendored installation, JSON task state machine, context routing, bundled skill catalog, and PR acceptance pilot. Archived locally on the `v0.1-archive` branch.
