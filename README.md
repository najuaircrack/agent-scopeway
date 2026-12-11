<div align="center">
  <img src="assets/scopeway.svg" width="80" height="80" alt="Agent Scopeway logo" />
  <h1>Agent Scopeway</h1>
  <p><strong>Consistency, quality gates, visual handoffs, and commit-bound verification for AI coding agents.</strong></p>

  <p>
    <a href="https://github.com/najuaircrack/agent-scopeway/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/najuaircrack/agent-scopeway/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D22-339933?style=flat-square" alt="Node.js 22+" />
    <img src="https://img.shields.io/badge/dependencies-0-0969da?style=flat-square" alt="Zero Dependencies" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    <a href="#quickstart">Quickstart</a> &middot;
    <a href="#workflow">Workflow</a> &middot;
    <a href="#cli-reference">CLI Reference</a> &middot;
    <a href="#ci-integration">CI Integration</a> &middot;
    <a href="#configuration">Configuration</a> &middot;
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>
</div>

---

**Agent Scopeway** is a zero-dependency CLI and repository workflow for AI coding agents (**Codex**, **Claude Code**, **Cursor**, **GitHub Copilot**, and **Antigravity**). It replaces sprawling prompt libraries with concrete repository artifacts and automated verification gates.

| Common Agent Failure | How Scopeway Solves It |
| --- | --- |
| **Quality drops across models** — smaller or faster models drift away from patterns set by frontier models. | **Golden Blueprints (`blueprint`)** link file globs to real reference implementations and explicit Do/Don't rules. |
| **Noisy diffs & placeholders** — obvious narrating comments, leftover `TODO`s, and debug logs slip into PRs. | **Hygiene & Test Gate (`check`)** runs project checks and scans changed files before work is marked done. |
| **Incomplete, generic UI** — happy-path-only screens with placeholder text or missing edge states. | **UX Contract Gate (`ux`)** enforces one project design contract, blocks banned patterns, and checks `empty`, `loading`, `error`, and `mobile` states. |
| **Unverified "all tests pass" claims** — stale runs, skipped tests, or silently edited requirements. | **Commit-Bound Verification (`verify`)** binds named tests to the current Git commit SHA (Node, JUnit XML, or TAP). |
| **Opaque changes & walls of text** — developers lose track of how agent-authored code fits together. | **Visual Handoffs (`explain`) & 3-Mode Rules** keep routine work quiet, pause with flowcharts on critical decisions, and summarize finished changes visually. |

---

## Architecture

```mermaid
flowchart LR
    A["1. Blueprints<br/>Golden examples & rules"] --> B["2. Check & UX Gate<br/>Tests, hygiene & UX states"]
    B --> C["3. Verify<br/>Commit-bound test evidence"]
    C --> D["4. Explain<br/>Plain-English + Mermaid summary"]
```

---

## Quickstart

**Requirements:** Node.js `>=22` and Git. No external runtime dependencies.

Preview and initialize Scopeway in any repository:

```sh
npx agent-scopeway init --dry-run
npx agent-scopeway init
```

Optionally generate thin pointer files for additional agent harnesses:

```sh
npx agent-scopeway init --claude --cursor --copilot
```

`init` creates only three lightweight artifacts (no vendored runtimes or lockfile edits):
- `.scopeway/config.json` — auto-detected project test/lint commands and hygiene thresholds.
- `.scopeway/blueprints/` — directory for golden reference patterns.
- `AGENTS.md` — a marked workflow block (existing repository instructions are preserved).

---

## Workflow

### 1. Golden Blueprints (Cross-Model Consistency)

Smaller models imitate concrete examples far more reliably than abstract rulebooks. Record a reference implementation once:

```sh
scopeway blueprint add \
  --id api-route \
  --title "REST API Route" \
  --files "src/routes/**" \
  --example src/routes/users.ts \
  --why "Keep validation, authentication, and error envelopes uniform across endpoints." \
  --rules "Validate inputs at the boundary;Return { data, error }" \
  --avoid "Raw SQL interpolation;Silent empty catch blocks"
```

Before editing a file, an agent resolves and inspects matching blueprints:

```sh
scopeway blueprint match --file src/routes/orders.ts
scopeway blueprint show api-route
```

### 2. Automated Checks & Code Hygiene

Run configured project commands alongside a fast hygiene scan on Git-changed files:

```sh
scopeway check
scopeway check --strict
```

The hygiene scanner flags unresolved `TODO`/`FIXME` placeholders, obvious narrating comments, debug `console.log` statements (configurable), excessive comment-to-code ratios, and oversized files.

### 3. Project UX Contract Gate

Initialize a single, opinionated UX contract at `.scopeway/ux.json` grounded in established interaction principles (Hick's Law, Fitts's Law, Jakob's Law, and recoverable error states):

```sh
scopeway ux init
scopeway ux check
```

`ux check` inspects changed UI files for banned patterns (placeholder copy, blocking browser alerts, off-palette gradients) and warns when interactive components omit **empty**, **loading**, **error**, or **mobile** states.

### 4. Commit-Bound Acceptance Verification

Define plain-English requirements and their exact test names in `scopeway.acceptance.json`:

```json
{
  "schemaVersion": 2,
  "source": "docs/spec.md",
  "requirements": [
    {
      "id": "auth-expiry",
      "requirement": "Expired session tokens are rejected with 401.",
      "test": {
        "file": "tests/auth.test.mjs",
        "name": "rejects expired session tokens"
      }
    }
  ]
}
```

Record and verify evidence against the current clean Git commit using Node's built-in test runner, **JUnit XML** (Vitest, Jest, Pytest, Go, Cargo), or **TAP**:

```sh
# Built-in node:test runner
scopeway verify run

# Import results from any JUnit XML or TAP runner
scopeway verify run --junit reports/junit.xml
scopeway verify run --tap reports/results.tap

# Enforce verification and output a PR-ready Markdown report
scopeway verify check --base <base-sha> --format markdown --require
```

### 5. Visual Handoffs & 3-Mode Communication

The `AGENTS.md` workflow enforces three clear communication modes:
1. **Routine work** — execute quietly and report a concise 3–5 bullet summary.
2. **Critical decisions** *(architecture, schema, auth, public API, major UX tradeoffs)* — pause, present a small Mermaid flowchart with 2 plain-English options, and wait for approval.
3. **Completion** — run `scopeway explain` to produce a plain-English summary and Mermaid flowchart of the changed areas:

```sh
scopeway explain
scopeway explain --base HEAD~1
```

---

## CLI Reference

| Command | Description |
| --- | --- |
| `scopeway init [--dry-run] [--claude] [--cursor] [--copilot]` | Initialize configuration, blueprints directory, and `AGENTS.md` block. |
| `scopeway blueprint list \| show <id> \| match --file <path>` | Discover and inspect golden blueprints and reference code. |
| `scopeway blueprint add <spec.json \| flags>` | Save or update a golden blueprint. |
| `scopeway blueprint remove <id>` | Delete a blueprint. |
| `scopeway check [--only <cmd>] [--file <path>] [--no-hygiene] [--strict]` | Run configured commands and code hygiene checks. |
| `scopeway ux init [--force]` | Create `.scopeway/ux.json` with project UX defaults. |
| `scopeway ux check [--file <path>] [--base <ref>] [--strict]` | Check changed UI files against the UX contract. |
| `scopeway verify run [contract] [--junit <xml> \| --tap <tap>]` | Execute or import tests and record commit-bound evidence. |
| `scopeway verify check [contract] [evidence] [--base <sha>] [--format markdown] [--require]` | Validate recorded evidence against `HEAD` and optional base diff. |
| `scopeway explain [--base <ref>] [--json]` | Generate a Markdown + Mermaid flowchart summary of changes. |

---

## CI Integration

Add Scopeway verification directly to an existing GitHub Actions workflow:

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
      - run: npx agent-scopeway check
      - run: npx agent-scopeway verify run
      - run: npx agent-scopeway verify check --format markdown --require
```

---

## Configuration

`.scopeway/config.json` is intentionally small and human-editable:

```json
{
  "schemaVersion": 2,
  "project": { "name": "my-app" },
  "commands": {
    "test": { "executable": "npm", "args": ["test"], "cwd": "." },
    "lint": { "executable": "npm", "args": ["run", "lint"], "cwd": "." }
  },
  "hygiene": {
    "enabled": true,
    "maxCommentRatio": 0.3,
    "maxFileLines": 600,
    "disallowConsoleLog": false,
    "disallowPlaceholders": true
  },
  "ux": {
    "contract": ".scopeway/ux.json",
    "uiExtensions": [".tsx", ".jsx", ".vue", ".svelte", ".html", ".css", ".scss"]
  }
}
```

---

## Development

```sh
git clone https://github.com/najuaircrack/agent-scopeway.git
cd agent-scopeway
npm test
npm run check
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md), and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

Released under the [MIT License](LICENSE). See [NOTICE](NOTICE) for attribution details.
