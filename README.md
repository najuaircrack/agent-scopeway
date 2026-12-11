<p align="center">
  <img src="assets/scopeway.svg" width="84" height="84" alt="">
</p>

<h1 align="center">Agent Scopeway</h1>

<p align="center"><strong>Golden blueprints, anti-slop hygiene, UX gates, visual flowcharts, and commit-bound test verification for AI coding agents.</strong></p>

<p align="center">
  <a href="https://github.com/najuaircrack/agent-scopeway/actions/workflows/ci.yml"><img src="https://github.com/najuaircrack/agent-scopeway/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-brightgreen" alt="Node 22+">
  <img src="https://img.shields.io/badge/dependencies-0-blue" alt="Zero Dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT License"></a>
</p>

Agent Scopeway is a lightweight, zero-dependency CLI for AI coding agents (**Codex**, **Claude Code**, **Cursor**, **Copilot**, **Antigravity**). It keeps agents clean, consistent across model sizes, verified on real tests, and easy for humans to understand—without heavy ceremony.

```mermaid
flowchart LR
    A["1. Blueprints<br/>Big model saves golden examples<br/>& concrete rules"] --> B["2. Work + Hygiene<br/>Small model copies blueprints;<br/>auto-blocks slop & placeholders"]
    B --> C["3. Verify<br/>Tests bound to current Git commit<br/>(Node, JUnit XML, TAP)"]
    C --> D["4. Explain<br/>Plain-English + Mermaid flowchart<br/>so you understand your code"]
```

## Quickstart

Requires **Node.js 22+** and **Git**. Zero runtime dependencies.

```sh
# Preview and initialize .scopeway/config.json, blueprints/, and AGENTS.md
npx agent-scopeway init --dry-run
npx agent-scopeway init
```

Optional editor/agent adapters:

```sh
npx agent-scopeway init --claude --cursor --copilot
```

## Commands at a Glance

| Command | What it does |
| --- | --- |
| `scopeway init` | Sets up `.scopeway/config.json`, `blueprints/`, and the `AGENTS.md` workflow block. |
| `scopeway blueprint add \| match \| show` | Saves golden reference files & rules so smaller models match strong-model quality. |
| `scopeway check` | Runs project tests/linters + scans changed files for TODOs, narrating comments, and debug logs. |
| `scopeway ux init \| check` | Enforces one project UX contract (banned AI-slop patterns + empty/loading/error/mobile states). |
| `scopeway verify run \| check` | Binds plain-English acceptance criteria to named tests on the current Git commit. |
| `scopeway explain` | Generates a concise plain-English + Mermaid flowchart summary of current changes. |

## Core Workflow

### 1. Big-Model → Small-Model Quality Transfer (`blueprint`)

Smaller models struggle with dozens of abstract rules, but they excel at copying a concrete reference file right in front of them. Save your best patterns as **Golden Blueprints**:

```sh
scopeway blueprint add \
  --id api-route \
  --title "REST API Route" \
  --files "src/routes/**" \
  --example src/routes/users.ts \
  --why "Keep validation, auth, and error shapes identical across all endpoints." \
  --rules "Validate input at the boundary;Return { data, error }" \
  --avoid "Raw SQL strings;Silent empty catch blocks"
```

Before editing a file, any agent runs:

```sh
scopeway blueprint match --file src/routes/orders.ts
scopeway blueprint show api-route
```

### 2. Clean Code & Anti-Slop (`check`)

Run your project's configured checks (`test`, `lint`, `typecheck`) plus an automated code-hygiene scan on changed files (catches `TODO`/`FIXME` placeholders, obvious narrating AI comments, debug logs, and excessive comment ratios):

```sh
scopeway check
scopeway check --strict
```

### 3. Opinionated UI/UX Gate (`ux`)

Replace dozens of generic design prompts with **one concrete project UX contract** (`.scopeway/ux.json`) grounded in UX psychology (Hick's Law, Fitts's Law, Jakob's Law, Peak-End recovery):

```sh
scopeway ux init
scopeway ux check
```

Catches banned AI-slop patterns (generic purple/indigo gradients, `Lorem ipsum`, `window.alert`, placeholders) and flags UI components missing **empty**, **loading**, **error**, or **mobile** states.

### 4. Commit-Bound Acceptance Verification (`verify`)

Bind plain-English acceptance criteria in `scopeway.acceptance.json` to named tests on the **current Git commit**—works with Node's built-in test runner, **JUnit XML** (Vitest, Jest, Pytest, Go, Cargo), and **TAP**:

```sh
# Built-in node:test runner
scopeway verify run

# Or import results from Pytest / Vitest / Jest / Go / Cargo
scopeway verify run --junit reports/junit.xml
scopeway verify run --tap reports/results.tap

# Check current commit & print PR-ready Markdown table
scopeway verify check --base <base-sha> --format markdown --require
```

### 5. 3-Mode Communication & Visual Handoffs (`explain`)

The `AGENTS.md` block installed by `scopeway init` enforces a simple human-first communication rule:

- **Routine work:** Execute quietly without essays; report 3–5 concise bullets.
- **Critical decisions** (architecture, schema, auth, public API, major UX): Stop first, show a small Mermaid flowchart, explain the 2 options in plain English, and ask before proceeding.
- **Task complete:** Run `scopeway explain` and include a short **"How it works now"** plain-English + Mermaid flowchart summary so you understand your own codebase.

```sh
scopeway explain
scopeway explain --base HEAD~1
```

## Develop

```sh
npm test
npm run check
```

## License

MIT — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
