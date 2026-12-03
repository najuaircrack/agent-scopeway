# Agent Scopeway

Agent Scopeway is a general-purpose development toolkit for coding agents working in existing repositories. Its core helps agents retain requirements, find the right code, coordinate changes, resume unfinished work and verify outcomes. It bundles 24 focused skills, loaded only when relevant to the project. Core tools run locally using Node.js built-ins; optional specialist tools retain their own runtime requirements. The toolkit does not replace your application runtime, account configuration, or agent permissions.

**Status:** local release candidate, version 0.1.0. The package has not been published to npm. Use a local checkout or the generated package tarball. Efficiency findings belong in the [benchmark report](docs/benchmarks/pilot.md); proposed targets are not measured gains.

The [general-purpose evaluation](docs/benchmarks/general-purpose.md) keeps that product scope separate from individual examples and records the programming comparison protocol and execution status. General usefulness remains a hypothesis to test across different tasks and projects. Apple guidance, continuous corners and particular chart types are optional design context, not requirements for every repository.

Two exploratory Codex comparisons passed the same required correctness checks in both arms. On the latest small fix, Scopeway used 68% more reported tokens and 76% more task time with preparation and installation excluded. These observations do not establish an efficiency or quality advantage; the report includes the patches, regression review and measurement limits.

A subsequent [current-toolkit cross-module trial](docs/benchmarks/general-purpose.md#observed-agentrouter-result) through `agentrouter` passed all three acceptance groups in both arms. Scopeway used 31.33% fewer reported input-plus-output tokens but 52.29% more agent-plus-grading time. Uncached input and output tokens increased; the lower total does not establish lower billing or an overall performance win. This is one matched `gpt-6.1-sol`/`max` pair, with retained patches and failures from earlier attempts.

The [quality-first benchmark](docs/benchmarks/quality.md) evaluates delivered behavior and regression-test sensitivity separately from tokens and speed. Its post-hoc audit of that pair finds both implementations correct on the selected behavior checks, while baseline's tests detect 15/15 selected semantic faults and Scopeway's detect 10/15. The resulting guidance improvement and fresh Python study retain this unfavorable result; more skills or green smoke tests are not quality evidence.

A separate [landing-page review](docs/benchmarks/landing-review.md) retains both independently generated designs with a local comparison viewer. Both pages pass ten independent browser checks. Both GPT-6.1 Sol ultra sessions reached their shared ten-minute limit, so token usage is unknown and no speed or token advantage is established.

The [instruction-conformance method](docs/benchmarks/conformance.md) addresses a different gap: a passing claim is not evidence that an explicit requirement was implemented. New proof-bound tasks preserve exact instructions and require current registered execution receipts before completion. The Apple-informed reading-room example verifies actual geometry and data, rejects deliberately faulty states, and keeps unavailable evidence unfinished. This is an enforceable declared-contract check, not a guarantee that every external agent or arbitrary test understands intent.

## Install into a repository

Requires Node.js 22 or later. From this checkout, point the CLI at your project:

```powershell
node bin/scopeway.mjs init --root "path/to/project" --dry-run
node bin/scopeway.mjs init --root "path/to/project"
```

From a release tarball, install the local package and use `scopeway init --root "path/to/project"`. After installation the project has a pinned local entry point:

```powershell
node tools/scopeway.mjs doctor
node tools/scopeway.mjs status
node tools/scopeway.mjs route --file src/example.js
node tools/scopeway.mjs run test
```

Use paths and command IDs discovered in your project. `init --dry-run` shows the proposed changes. Applying nonconflicting setup is part of an authorized installation; actual conflicts remain visible. Existing instructions, application lockfiles and unrelated edits are preserved.

Ask your coding agent: **"Use the repository setup skill to finish configuring this project with Agent Scopeway. Inspect the generated module map and commands, reconcile applicable existing rules, run an affected local check, and leave the next action."** File installation establishes the tools; the setup skill completes the project-specific verification.

The [setup guide](docs/setup/README.md) covers reviewable plans, interruptions, upgrades and removal. A published release will support `npx agent-scopeway@<version> init`; that command is not presented as available before publication.

## How agents work

Before editing, an agent inspects the current diff, owning instructions, entry point, callers and tests. Routing finds applicable rules and skills without loading their entire library. Small changes use ordinary code and verification; substantial work records every acceptance criterion, amendments, owner, evidence and next action in one task record.

Four independent research scopes produced **254 actionable rules** covering engineering, workflow, security and design. [Research and coverage](docs/research/coverage-map.md) explains how local assumptions were generalized, contradictions resolved and original guidance retained. Rules are conditional on their applicability, not a checklist imposed on every edit.

Working, readable code comes first. Comments must not substitute for implementation, tests or evidence, narrate obvious statements, or describe unfinished work as progress. Retain directives, attribution and brief explanations of necessary non-obvious constraints. Substantial rationale belongs in the owning docs. Comment count is never a quality score.

The [task workflow](docs/workflows/tasks.md), [verification workflow](docs/workflows/verification.md), [context architecture](docs/architecture/context.md), [design principles](docs/design/interaction-principles.md), and [skills guide](docs/workflows/skills.md) explain the workflow and its limits. Host and current user authority prevail.

## Preinstalled skills

New installations receive the [24-skill toolkit](docs/skills/toolkit.md): repository setup, planning, debugging, feature delivery, test design, verification, review, refactoring, performance profiling, dependencies, CI, documentation, data, migrations, backend, browser, native boundaries, design, continuation, coordination and skill maintenance. A pinned adaptation of NVIDIA's Skill Inspector adds source and scanner review guidance with its Apache-2.0 license and notices retained. The separate SkillSpector Python scanner is not installed or executed automatically.

Codex discovery uses one compact toolkit entry. Relevant bodies load on demand:

```powershell
node tools/scopeway.mjs skills match --query "make it faster"
node tools/scopeway.mjs skills show performance-profiling
```

Existing explicit selections and legacy individual discovery remain intact on upgrade. Known small changes can use the ordinary diff, nearby instructions and affected checks directly. The installed footprint check measured 202 bytes of native discovery frontmatter versus 1,928 for a nine-entry individual control; these are metadata bytes, not measured agent tokens or a baseline-performance win.

## Included capabilities

| Capability | What it supplies |
| --- | --- |
| Durable tasks | Stable acceptance IDs, parent goals, milestones, scoped amendments, revision checks, evidence and precise resume. |
| Executed acceptance | Proof-bound requirements, read-only gap inspection and current source/test/data/config receipts; missing or stale proof blocks completion. |
| Cooperative ownership | Literal file/directory claims, shared resource identities, stopped-owner recovery and integration review. |
| Project discovery | Manifest-based modules and registered commands, including first-party `packages/` code and independent runtimes. |
| Context and graphs | Bounded source search, instruction routing and an optional static relative-import graph with freshness and fallback. |
| Quality guidance | Four researched packs, focused original skills, and contract-derived boundary plans that expose missing test-evidence mappings. |
| Bundled skills | 24 locally installed entries, bounded matching, integrity-checked loading, compact discovery and a pinned Skill Inspector adaptation. |
| Design workflow | A compact task-specific brief, all 21 portable interaction principles, scoped preferences and rendered review cases. |
| Safe adoption | Managed integration, pinned local runtime, idempotent setup, drift detection, updates and recoverable removal. |
| Evidence and resources | Structured command execution, local receipts, bounded output, heavyweight-job limits and retained failed evidence. |
| Measurement | Eight synthetic scenario families and a controlled Codex comparison runner; acceptance and telemetry are separate. |
| Optional adapters | Compact or individual native Codex discovery, repository-local host guidance and pinned public specialist roles. |

Local records and claims are cooperative coordination, not a sandbox, authenticated telemetry, or a distributed lock. The graph approximates supported relative imports; missing and stale indexes fall back to current source. Browser, device and production checks require their own observed evidence.

## Develop and verify

```powershell
npm.cmd test
node bin/scopeway.mjs verify --full
npm.cmd pack --dry-run
```

Tests cover state races, interrupted installation, recovery, conflicting ownership, stale evidence, source exclusions, skill integrity, literal command arguments and benchmark evaluation. Heavy jobs run serially by default. See [contributing](CONTRIBUTING.md), [security](SECURITY.md), and the [implementation plan](docs/implementation-plan.md).

Original code and guidance are MIT-licensed. The bundled Skill Inspector adaptation retains its Apache-2.0 license and attribution; other imported material retains its own pinned source license and notices. There is no toolkit telemetry or required hosted service. Public distribution and model execution remain explicit actions.
