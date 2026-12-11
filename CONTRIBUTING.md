# Contributing to Agent Scopeway

Agent Scopeway is intentionally small, zero-dependency, and focused on four jobs: **Blueprints**, **Clean Code & UX Hygiene**, **Commit-Bound Verification**, and **Visual Explanations**.

## Local Setup

Requires **Node.js 22+** and **Git**. No `npm install` step is needed.

```sh
git clone https://github.com/najuaircrack/agent-scopeway.git
cd agent-scopeway
node bin/scopeway.mjs help
npm test
npm run check
```

## Codebase Map

| Area | Files |
| --- | --- |
| CLI entry & dispatch | [bin/scopeway.mjs](bin/scopeway.mjs), [src/cli.mjs](src/cli.mjs) |
| Shared utilities, globs, git, flags | [src/lib.mjs](src/lib.mjs), [src/config.mjs](src/config.mjs) |
| Lightweight repo init & templates | [src/init.mjs](src/init.mjs), [src/templates.mjs](src/templates.mjs) |
| Golden Blueprints | [src/blueprints.mjs](src/blueprints.mjs) |
| Automated Checks & Hygiene | [src/check.mjs](src/check.mjs) |
| Opinionated UI/UX Gate | [src/ux.mjs](src/ux.mjs) |
| Commit-Bound Verification | [src/verify.mjs](src/verify.mjs), [src/node-test-runner.mjs](src/node-test-runner.mjs) |
| Visual Flowchart Handoff | [src/explain.mjs](src/explain.mjs) |
| Test Suite | [tests/scopeway.test.mjs](tests/scopeway.test.mjs) |

## Before Opening a Pull Request

1. Check matching golden blueprints first: `node bin/scopeway.mjs blueprint match --file <path>`.
2. Keep code self-explanatory with zero runtime dependencies and no narrating comments or `TODO` placeholders.
3. Run all checks before committing:
   ```sh
   npm test
   npm run check
   node bin/scopeway.mjs verify run
   node bin/scopeway.mjs verify check --require
   ```
4. Include a short plain-English summary (and `node bin/scopeway.mjs explain` flowchart for multi-file changes) in your PR description.

## Policies

- Original code uses the [MIT License](LICENSE). See [NOTICE](NOTICE), [SECURITY.md](SECURITY.md), and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
