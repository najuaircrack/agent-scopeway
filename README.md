<div align="center">
  <img src="assets/poster.svg" width="100%" alt="Agent Scopeway — Ship Clean Agent Code. Every Model. Every Commit." />

  <p>
    <a href="https://github.com/najuaircrack/agent-scopeway/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/najuaircrack/agent-scopeway/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D22-339933?style=flat-square" alt="Node.js 22+" />
    <img src="https://img.shields.io/badge/dependencies-0-0969da?style=flat-square" alt="Zero Dependencies" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=flat-square" alt="MIT License" /></a>
  </p>
</div>

---

## Install With Your AI Agent

Paste this into **Claude Code, Codex, Cursor, Copilot, or Antigravity**:

```text
Install and set up https://github.com/najuaircrack/agent-scopeway in this repository.
```

Your agent will install Scopeway, detect your test and lint scripts, add starter reference blueprints, and verify the setup automatically.

---

## Live Codex A/B Comparison

Measured using Codex's default profile (`npm run bench:ab`, no custom `--profile`) on the exact same Invoice API + React UI task:

<p align="center">
  <img src="assets/comparison.svg" width="100%" alt="Live Codex A/B comparison: Baseline 9/10 (139.8s, UX Gate FAIL) vs Agent Scopeway 10/10 (129.9s, 7.1% faster, UX Gate PASS)" />
</p>

Reproduce it locally anytime with `npm run bench:ab` ([bench/live-ab.mjs](bench/live-ab.mjs)).

---

## What It Does

| Problem | Scopeway Solution |
| --- | --- |
| **Inconsistent code across models** when faster or smaller models edit the repo. | **Reference Blueprints (`blueprint`)** map file globs to real, research-backed implementations and explicit rules. |
| **Noisy diffs** with unfinished `TODO` comments, narrating comments, or debug logs. | **Hygiene & Test Check (`check`)** runs project tests/linters and scans changed files automatically. |
| **Generic, incomplete UI** with mismatched radii, placeholder text, or missing edge states. | **UX Contract (`ux`) & UI Primitives** enforce OKLCH 60-30-10 tokens, concentric squircle geometry, 44px WCAG targets, pills, icons, and `empty`/`loading`/`error`/`mobile` states. |
| **Unverified test claims** from stale runs, skipped tests, or edited requirements. | **Commit-Bound Verification (`verify`)** ties named tests to the current Git commit SHA (Node, JUnit XML, or TAP). |
| **Context pollution** from huge terminal logs and raw tool dumps. | **Compact Runner & BM25 Search (`run` / `search`)** strips noise, saves full logs to disk, and retrieves only top-K matching snippets. |
| **Hard-to-follow diffs** after long agent sessions. | **Visual Handoffs (`explain`)** summarize changed files, line counts, and import connections as a Mermaid flowchart. |

```mermaid
flowchart LR
    A["1. Blueprints<br/>15 research-backed packs"] --> B["2. Check & UX<br/>Tests, hygiene & UI states"]
    B --> C["3. Verify<br/>Commit-bound test proof"]
    C --> D["4. Explain<br/>Diff summary & flowchart"]
```

---

## For AI Agents: Auto-Setup Protocol

When asked to install **Agent Scopeway** in a repository (requires Node.js `>=22` and Git):

1. **Install the CLI:**
   - In a Node.js repository:
     ```sh
     npm install -D github:najuaircrack/agent-scopeway
     ```
   - In a non-Node repository (Python, Go, Rust, etc.), run via `npx --yes github:najuaircrack/agent-scopeway <command>` or install globally with `npm install -g github:najuaircrack/agent-scopeway`.

2. **Initialize configuration and instructions** (add `--claude`, `--cursor`, or `--copilot` to match the active harness):
   ```sh
   npx scopeway init
   ```

3. **Install 1–2 starter reference blueprints:**
   - Browse all 15 research-backed packs with `npx scopeway blueprint presets`:
     `web-ui`, `ui-primitives` *(squircles, pills, icons + shadcn/ui registry)*, `content-hierarchy` *(concise, scannable web copy & progressive disclosure)*, `backend-api`, `cli-tool`, `typescript-domain`, `python-service`, `rust-service`, `go-service`, `java-service`, `csharp-service`, `systems-native`, `reverse-engineering`, `database-migrations`, and `language-porting` *(Strangler Fig + differential parity)*.
   - Install only the pack(s) matching the repository's stack:
     ```sh
     npx scopeway blueprint use <preset-id>
     ```
   - Or record an existing reference file from the repository with `npx scopeway blueprint add`.

4. **Initialize UX checks (UI repositories only):**
   - If the repository contains `.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, or `.css` files, run:
     ```sh
     npx scopeway ux init
     ```

5. **Verify and summarize:**
   - Run `npx scopeway check`.
   - Report a 3–5 bullet summary of what was configured plus a short Mermaid diagram of the workflow.

---

<details>
<summary><strong>CLI Reference &amp; CI Example</strong></summary>

### Commands

| Command | Description |
| --- | --- |
| `npx scopeway init [--dry-run] [--claude] [--cursor] [--copilot]` | Create `.scopeway/config.json`, `blueprints/`, and the `AGENTS.md` block. |
| `npx scopeway blueprint presets \| use <preset-id>` | List or install opt-in, research-backed starter blueprints (15 packs). |
| `npx scopeway blueprint list \| show <id> \| match --file <path>` | List, inspect, or match reference blueprints for target files. |
| `npx scopeway blueprint add <spec.json \| flags>` | Save or update a reference blueprint. |
| `npx scopeway check [--only <cmd>] [--file <path>] [--no-hygiene] [--strict]` | Run configured checks and scan changed files for hygiene issues. |
| `npx scopeway ux init \| check [--file <path>] [--strict]` | Create or check `.scopeway/ux.json` against changed UI files. |
| `npx scopeway verify run [contract] [--junit <xml> \| --tap <tap>]` | Run or import tests and record commit-bound evidence. |
| `npx scopeway verify check [contract] [evidence] [--base <sha>] [--format markdown] [--require]` | Validate evidence against `HEAD` and print a PR Markdown table. |
| `npx scopeway explain [--base <ref>] [--json]` | Generate a Markdown + Mermaid summary of changed files and imports. |
| `npx scopeway run [--max-lines <n>] -- <command...>` | Run a noisy command, return only errors/summary, and save full output to `.work/last-run.log`. |
| `npx scopeway search <query> [--file <path>] [--limit <n>]` | Zero-dependency BM25 snippet search over saved logs or large files. |

### GitHub Actions CI Example

```yaml
name: CI
on: [push, pull_request]

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 2
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm test
      - run: npx scopeway check
      - run: npx scopeway verify run
      - run: npx scopeway verify check --format markdown --require
```

</details>

---

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), and [SECURITY.md](SECURITY.md).
Released under the [MIT License](LICENSE). See [NOTICE](NOTICE).
