# Local release verification

Agent Scopeway `0.1.0` is a local release candidate. It is an independent Node.js project with no production dependencies. No npm package, remote repository, website or hosted service has been published by this work.

## Delivered scope

The toolkit includes 254 conditional rules across engineering, workflow, security, and design. Its skill catalog records which entries Scopeway wrote and which are based on pinned upstream sources. [Skill toolkit](skills/toolkit.md)

The local CLI implements discovery, bounded context and source search, optional relative-import navigation, resumable acceptance and amendments, cooperative ownership, command receipts, resource limits, recoverable installation and optional repository adapters. Lifecycle checks preserve existing instructions, application lockfiles, custom configuration and unrelated edits. Optional public role import validates retained source, license, metadata and collisions before publishing managed files.

## Historical verification

The following observations describe the original release candidate and its early pilot studies. See the benchmark index for later cases. Current local checks use `npm test` and `npm run check`. [Early verification record](https://github.com/najuaircrack/agent-scopeway/blob/45fe539/docs/completion.md) · [Benchmark evidence](benchmarks/README.md)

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

The prepared pagination pilot started both sessions after setup. Scopeway used about 68% more reported tokens and 76% more task-plus-grading time on that fix. The report retains both unfavorable results. [Pilot report](benchmarks/pilot.md) · [Methodology](benchmarks/methodology.md)

## Compatibility

| Environment | Evidence |
| --- | --- |
| Windows, Node 24.15.0 | Full local test suite, installed commands, recovery and actual Codex CLI comparisons. |
| Node 22/24 on Windows, macOS and Linux | CI matrix supplied with pinned actions; remote CI has not run in this local repository. |
| Codex CLI 0.173.0 | Actual fresh ephemeral model sessions; namespaced skill metadata verified. Automatic native menu discovery is not certified. |
| Claude Code, Cursor, GitHub Copilot | Opt-in repository files and lifecycle tested; actual client loading remains untested. |
| Other languages | Manifest/source routing implemented. Only Node scripts become automatic executable command registrations; other checks need observed project configuration. |
| Static graph | Supported relative JavaScript/TypeScript imports only; aliases and runtime dispatch are not inferred. |
| Design comparison | A matched browser and blinded review protocol is ready for a future study. See the [design comparison protocol](benchmarks/design-comparison.md). |
| Explicit instruction conformance | Proof-bound task completion, current registered receipts and an unfamiliar rendered data/geometry example with rejected fault controls. The installed runtime is exercised; this does not authenticate arbitrary agents or certify all intent. See the [conformance report](benchmarks/conformance.md). |
| Physical devices and production services | Verification is limited to local environments. |

Local files, role labels, ownership claims, hashes and command receipts support cooperative coordination. They do not authenticate an adversarial local writer, isolate a process, grant permission or supply a lock across independent machines.

## Release and maintenance

Build and exercise the local artifact with `npm run package:check` from the source checkout. The tarball includes the runtime, original benchmark fixtures, text evidence, documentation and logo. Development tests, browser screenshots, generated indexes and task history live in the source repository or local workspace. [Release workflow](setup/release.md)

Use `node bin/scopeway.mjs init --root <project> --dry-run` to review adoption. The installed project uses `node tools/scopeway.mjs`; upgrade and removal must use the documented lifecycle so modified project files are preserved. No global agent settings or application dependencies are required.

The [improvement backlog](workflows/improvements.md) begins with the measured bounded-task overhead. More rules or role prompts are not evidence of better work. A larger study needs representative tasks, predeclared quality criteria, retained failures and counterbalanced order before stronger claims. External publication and additional hosted services require their own authorization.
