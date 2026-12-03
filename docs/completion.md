# Local release verification

Agent Scopeway `0.1.0` is a local release candidate. It is an independent Node.js project with no production dependencies. No npm package, remote repository, website or hosted service has been published by this work.

## Delivered scope

Four independent research scopes produced 254 conditional rules: 60 engineering, 80 workflow, 44 security and 70 design/skills. The capability and design coverage maps retain the extraction decisions and all 21 reusable interaction principles. Nine original core skills and four optional domain skills use one task engine and a pinned provenance catalog. Working code takes priority over comment volume.

The local CLI implements discovery, bounded context and source search, optional relative-import navigation, resumable acceptance and amendments, cooperative ownership, command receipts, resource limits, recoverable installation and optional repository adapters. Lifecycle checks preserve existing instructions, application lockfiles, custom configuration and unrelated edits. Optional public role import validates retained source, license, metadata and collisions before publishing managed files.

## Verification boundary

| Check | Observed result |
| --- | --- |
| Full serial unit and integration suite | 143 tests: 142 passed, 0 failed, 1 skipped on Windows with Node 24.15.0. |
| Skipped test | Creating a file symlink requires a host capability unavailable in this run. Other linked-directory and path-boundary checks passed. |
| Rule and skill integrity | Four packs with 254 rules; nine default and thirteen original skills have explicit verification paths. |
| Contract-case verification | Phase-specific routing prioritizes boundary and negative-control guidance. `quality plan` derives cases from an explicit contract; `quality check` reports missing or stale mappings against current registered-run receipts. The unfamiliar retry example covers defaults, null, wrong types, finite-number boundaries, fractions, and combined behavior. These cooperative mappings do not prove assertions adequate. See the [verification workflow](workflows/verification.md). |
| Installation failure and recovery | Ordinary and interrupted writers, drifted inputs, edited files, receipts, protected paths, optional adapter lifecycle and stopped-owner recovery exercised. |
| Command failure and timeout | Literal arguments, normal failures and a real synthetic child-process tree timeout exercised; unconfirmed termination retains evidence/resources. |
| Agent setup | Independent worker configured an unfamiliar original project; integrator corrected the reported documentation defect and rechecked through the installed CLI. See the setup demonstration. |
| Codex task comparisons | Two completed independent baseline/treatment pairs, with frozen inputs, held-out grading and retained patches. Both arms passed all required behavior in both pairs. |
| Agent output quality | Both implementations pass required behavior. In a post-hoc audit of 25 selected faulty variants, unchanged baseline tests catch 24 and treatment tests catch 18; this is selected regression sensitivity, not an overall quality score. |

The [benchmark report](benchmarks/pilot.md) retains both unfavorable results and the [methodology](benchmarks/methodology.md) defines the setup exclusion. The latest pair prepared both folders before either agent started. Scopeway took about 68% more reported tokens and 76% more task-plus-grading time on that small fix. No general quality, speed or cost improvement is established.

## Compatibility

| Environment | Evidence |
| --- | --- |
| Windows, Node 24.15.0 | Full local test suite, installed commands, recovery and actual Codex CLI comparisons. |
| Node 22/24 on Windows, macOS and Linux | CI matrix supplied with pinned actions; remote CI has not run in this local repository. |
| Codex CLI 0.173.0 | Actual fresh ephemeral model sessions; namespaced skill metadata verified. Automatic native menu discovery is not certified. |
| Claude Code, Cursor, GitHub Copilot | Opt-in repository files and lifecycle tested; actual client loading remains untested. |
| Other languages | Manifest/source routing implemented. Only Node scripts become automatic executable command registrations; other checks need observed project configuration. |
| Static graph | Supported relative JavaScript/TypeScript imports only; aliases and runtime dispatch are not inferred. |
| Local static landing pages | Two original designs, matched desktop/short-laptop/phone observations and ten independent browser checks per page; both generation sessions timed out. See the [landing comparison](benchmarks/landing-review.md). |
| Explicit instruction conformance | Proof-bound task completion, current registered receipts and an unfamiliar rendered data/geometry example with rejected fault controls. The installed runtime is exercised; this does not authenticate arbitrary agents or certify all intent. See the [conformance report](benchmarks/conformance.md). |
| Physical devices and production services | Not established by the local toolkit or landing-page review. |

Local files, role labels, ownership claims, hashes and command receipts support cooperative coordination. They do not authenticate an adversarial local writer, isolate a process, grant permission or supply a lock across independent machines.

## Release and maintenance

Build the local artifact with `npm pack --pack-destination artifacts` after the required checks. Review the actual archive contents and use that immutable tarball for adoption. The package includes tests, original benchmark fixtures, sanitized evidence and documentation; task history, scratch, transcripts, application data and private source trees are excluded.

Use `node bin/scopeway.mjs init --root <project> --dry-run` to review adoption. The installed project uses `node tools/scopeway.mjs`; upgrade and removal must use the documented lifecycle so modified project files are preserved. No global agent settings or application dependencies are required.

The [improvement backlog](workflows/improvements.md) begins with the measured bounded-task overhead. More rules or role prompts are not evidence of better work. A larger study needs representative tasks, predeclared quality criteria, retained failures and counterbalanced order before stronger claims. External publication and additional hosted services require their own authorization.
