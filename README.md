<p align="center">
  <img src="assets/scopeway.svg" width="84" height="84" alt="">
</p>

<h1 align="center">Agent Scopeway</h1>

<p align="center"><strong>Keep coding agents clean, consistent, verified, and easy to understand.</strong></p>

Agent Scopeway is a lightweight, zero-dependency CLI for coding agents (Codex, Claude Code, Cursor, Copilot, Antigravity). It solves four real everyday problems without heavy ceremony:

```mermaid
flowchart LR
    A["1. Blueprints<br/>Big model saves golden examples<br/>& concrete rules"] --> B["2. Work + Hygiene<br/>Small model copies blueprints;<br/>auto-blocks slop & placeholders"]
    B --> C["3. Verify<br/>Tests bound to current Git commit<br/>(Node, JUnit XML, TAP)"]
    C --> D["4. Explain<br/>Plain-English + Mermaid flowchart<br/>so you understand your code"]
```

## Quickstart

Requires **Node.js 22+** and **Git**. Zero runtime dependencies.

```sh
# Set up .scopeway/config.json, blueprints/, and AGENTS.md
npx agent-scopeway init --dry-run
npx agent-scopeway init
```

Optional editor/agent adapters:

```sh
npx agent-scopeway init --claude --cursor --copilot
```

## Core Workflow

### 1. Big-Model → Small-Model Quality Transfer (`blueprint`)

Smaller models struggle with 50 abstract rules, but they excel at copying a concrete reference file right in front of them. Save your best patterns as **Golden Blueprints**:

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

Run your project's configured checks (`test`, `lint`, `typecheck`) plus an automated code-hygiene scan on changed files (catches `TODO`/`FIXME` placeholders, obvious narrating AI comments, and excessive comment ratios):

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

### 5. Human-Friendly Visual Handoffs (`explain`)

Generate a concise plain-English + Mermaid flowchart summary of what changed so you actually understand your codebase after an agent finishes:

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
