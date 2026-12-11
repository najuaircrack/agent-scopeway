<div align="center">
  <img src="assets/scopeway.svg" width="80" height="80" alt="Agent Scopeway logo" />
  <h1>Agent Scopeway</h1>
  <p><strong>CLI workflow for AI coding agents: reference patterns, code &amp; UX checks, visual change maps, and commit-bound test verification.</strong></p>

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

Your agent will install Scopeway, detect existing test and lint scripts, record starter reference blueprints from your codebase, and verify the setup.

---

## What It Does

| Problem | Scopeway Solution |
| --- | --- |
| **Inconsistent code across models** when faster or smaller models edit the repo. | **Reference Blueprints (`blueprint`)** map file globs to real reference implementations and explicit conventions. |
| **Noisy diffs** with unfinished `TODO` comments, obvious narrating comments, or debug logs. | **Hygiene & Test Check (`check`)** runs project tests/linters and scans changed files automatically. |
| **Incomplete UI views** with placeholder copy or missing edge states. | **UX Contract (`ux`)** checks `.scopeway/ux.json` rules and flags interactive views missing `empty`, `loading`, `error`, or `mobile` states. |
| **Unverified test claims** from stale runs, skipped tests, or edited requirements. | **Commit-Bound Verification (`verify`)** ties named tests to the current Git commit SHA (Node, JUnit XML, or TAP). |
| **Hard-to-follow diffs** after long agent sessions. | **Visual Handoffs (`explain`)** summarize changed files, line counts, and import connections as a Mermaid flowchart. |

```mermaid
flowchart LR
    A["1. Blueprints<br/>Reference code & rules"] --> B["2. Check & UX<br/>Tests, hygiene & UI states"]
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

3. **Record or install 1–2 starter reference blueprints:**
   - Install research-backed starter packs matching the repository's stack (run `npx scopeway blueprint presets` to browse all 12 packs: `web-ui`, `backend-api`, `cli-tool`, `typescript-domain`, `python-service`, `rust-service`, `go-service`, `java-service`, `csharp-service`, `systems-native`, `reverse-engineering`, and `language-porting` for migrating an app between languages):
     ```sh
     npx scopeway blueprint use <preset-id>
     ```
   - Or pick 1–2 clean existing files in the repository and save them directly:
     ```sh
     npx scopeway blueprint add \
       --id <pattern-id> \
       --title "<Pattern Name>" \
       --files "<glob>" \
       --example <path-to-reference-file> \
       --why "<1-sentence rationale>" \
       --rules "<rule 1>;<rule 2>" \
       --avoid "<anti-pattern 1>;<anti-pattern 2>"
     ```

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
| `npx scopeway blueprint presets \| use <preset-id>` | List or install opt-in, research-backed starter blueprints (12 packs across Web UI, APIs, CLI, TypeScript, Python, Rust, Go, Java, C#, C++, Reverse Engineering, and App Language Porting). |
| `npx scopeway blueprint list \| show <id> \| match --file <path>` | List, inspect, or match reference blueprints for target files. |
| `npx scopeway blueprint add <spec.json \| flags>` | Save or update a reference blueprint. |
| `npx scopeway check [--only <cmd>] [--file <path>] [--no-hygiene] [--strict]` | Run configured checks and scan changed files for hygiene issues. |
| `npx scopeway ux init \| check [--file <path>] [--strict]` | Create or check `.scopeway/ux.json` against changed UI files. |
| `npx scopeway verify run [contract] [--junit <xml> \| --tap <tap>]` | Run or import tests and record commit-bound evidence. |
| `npx scopeway verify check [contract] [evidence] [--base <sha>] [--format markdown] [--require]` | Validate evidence against `HEAD` and print a PR Markdown table. |
| `npx scopeway explain [--base <ref>] [--json]` | Generate a Markdown + Mermaid summary of changed files and imports. |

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
