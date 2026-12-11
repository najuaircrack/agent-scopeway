<div align="center">
  <img src="assets/scopeway.svg" width="80" height="80" alt="Agent Scopeway logo" />
  <h1>Agent Scopeway</h1>
  <p><strong>Golden blueprints, code &amp; UX quality gates, visual handoffs, and commit-bound test verification for AI coding agents.</strong></p>

  <p>
    <a href="https://github.com/najuaircrack/agent-scopeway/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/najuaircrack/agent-scopeway/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D22-339933?style=flat-square" alt="Node.js 22+" />
    <img src="https://img.shields.io/badge/dependencies-0-0969da?style=flat-square" alt="Zero Dependencies" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=flat-square" alt="MIT License" /></a>
  </p>
</div>

---

## Install (Just Tell Your AI Agent)

You don't need to configure anything manually. Paste this into **Claude Code, Codex, Cursor, Copilot, or Antigravity**:

```text
Install and set up https://github.com/najuaircrack/agent-scopeway in this repository.
```

Your agent will install Scopeway, detect your test/lint commands, create starter Golden Blueprints from your best existing code, and verify the setup automatically.

---

## Why Agent Scopeway?

| What goes wrong with AI agents | How Scopeway prevents it |
| --- | --- |
| **Smaller models produce lower-quality code** than frontier models. | **Golden Blueprints (`blueprint`)** link file globs to real reference implementations so weaker models imitate your exact bar. |
| **Noisy diffs & placeholders** (`TODO`s, narrating comments, debug logs). | **Hygiene & Test Gate (`check`)** runs project tests/linters and scans changed files automatically. |
| **Generic, incomplete UI** (happy path only, placeholder copy). | **UX Contract Gate (`ux`)** enforces one `.scopeway/ux.json` contract and checks `empty`, `loading`, `error`, and `mobile` states. |
| **Unverified "all tests pass" claims** on stale or skipped runs. | **Commit-Bound Verification (`verify`)** ties named tests to the current Git commit SHA (Node, JUnit XML, or TAP). |
| **Walls of text** that leave developers confused about their own repo. | **3-Mode Communication & `explain`** keeps routine work quiet, pauses with Mermaid flowcharts on critical decisions, and visualizes finished changes. |

```mermaid
flowchart LR
    A["1. Blueprints<br/>Reference code & rules"] --> B["2. Check & UX Gate<br/>Tests, hygiene & UX states"]
    B --> C["3. Verify<br/>Commit-bound test proof"]
    C --> D["4. Explain<br/>Plain-English + Mermaid diff"]
```

---

## For AI Agents: Auto-Setup Protocol

When a user asks you to install **Agent Scopeway** in their repository, follow these exact steps (requires Node.js `>=22` and Git):

1. **Install the CLI** (no npm registry publish required):
   - In a Node.js repository:
     ```sh
     npm install -D github:najuaircrack/agent-scopeway
     ```
   - In a non-Node repository (Python, Go, Rust, etc.), invoke directly via `npx --yes github:najuaircrack/agent-scopeway <command>` or install globally with `npm install -g github:najuaircrack/agent-scopeway`.

2. **Initialize Scopeway** (add `--claude`, `--cursor`, or `--copilot` if the user uses that harness):
   ```sh
   npx scopeway init
   ```

3. **Seed 1–2 Golden Blueprints automatically:**
   - Inspect the repository and pick 1–2 of its cleanest existing core files (e.g., an API route, service module, or UI component).
   - Record them so future sessions and smaller models copy the exact conventions:
     ```sh
     npx scopeway blueprint add \
       --id <pattern-id> \
       --title "<Pattern Name>" \
       --files "<glob>" \
       --example <path-to-best-existing-file> \
       --why "<1-sentence rationale>" \
       --rules "<rule 1>;<rule 2>" \
       --avoid "<anti-pattern 1>;<anti-pattern 2>"
     ```

4. **Initialize UX gate (UI repositories only):**
   - If the repository has frontend/UI files (`.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`), run:
     ```sh
     npx scopeway ux init
     ```

5. **Verify & report simply:**
   - Run `npx scopeway check`.
   - Reply to the user with **3–5 concise bullets** listing what was set up + a small Mermaid diagram showing their new workflow. Do not dump long essays.

---

<details>
<summary><strong>Manual CLI Reference &amp; CI Integration</strong></summary>

### CLI Commands

| Command | Description |
| --- | --- |
| `npx scopeway init [--dry-run] [--claude] [--cursor] [--copilot]` | Initialize `.scopeway/config.json`, `blueprints/`, and `AGENTS.md`. |
| `npx scopeway blueprint list \| show <id> \| match --file <path>` | Inspect or match golden blueprints for target files. |
| `npx scopeway blueprint add <spec.json \| flags>` | Save a golden blueprint. |
| `npx scopeway check [--only <cmd>] [--file <path>] [--no-hygiene] [--strict]` | Run project checks + code hygiene scan on changed files. |
| `npx scopeway ux init \| check [--file <path>] [--strict]` | Enforce `.scopeway/ux.json` banned patterns and UX states. |
| `npx scopeway verify run [contract] [--junit <xml> \| --tap <tap>]` | Run or import tests and record commit-bound evidence. |
| `npx scopeway verify check [contract] [evidence] [--base <sha>] [--format markdown] [--require]` | Validate evidence against `HEAD` and print a PR Markdown table. |
| `npx scopeway explain [--base <ref>] [--json]` | Generate a plain-English + Mermaid flowchart summary of changes. |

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
Released under the [MIT License](LICENSE) — see [NOTICE](NOTICE).
