# Contributing to Agent Scopeway

Start with a reproducible bug, a walkthrough that a new user cannot finish, or an improvement tied to an existing workflow. The roadmap describes proposed work and what would demonstrate its value. [Roadmap](docs/workflows/improvements.md)

## Set up a local checkout

Use Git and Node.js 22 or later with npm. Clone your fork to prepare a pull request, or clone upstream to develop locally. The commands below use the upstream URL.

```sh
git clone https://github.com/najuaircrack/agent-scopeway.git
cd agent-scopeway
npm ci --ignore-scripts
node bin/scopeway.mjs --help
```

In Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. For installer or adapter changes, exercise the CLI against a disposable project such as a copy of `examples/javascript-tool/` under `.work/`. [Installation lifecycle](docs/setup/lifecycle.md)

## Find the owning code

Agents start with `AGENTS.md` in the source checkout. For a change that spans several files or public entry points, use `node bin/scopeway.mjs route --file <path> --phase inspect`. Read the returned repository instructions, affected implementation, caller, and nearest tests before editing. [Architecture](docs/architecture/README.md)

| Area | Start here | Focused tests in the source checkout |
| --- | --- | --- |
| Command-line interface | [CLI entry point](bin/scopeway.mjs) and [command dispatch](src/cli.mjs) | Use the test file for the affected command and exercise the CLI. |
| Install, upgrade, remove, and recover | [Installer](src/install.mjs) | `tests/install.test.mjs`, `tests/verify.test.mjs` |
| Repository discovery and routing | [Discovery](src/discovery.mjs) and [context router](src/context.mjs) | `tests/discovery.test.mjs`, `tests/context.test.mjs` |
| Task handoff and run evidence | [Task engine](src/tasks.mjs) and [command runner](src/commands.mjs) | `tests/tasks.test.mjs`, `tests/commands.test.mjs` |
| Rules, skills, and design guidance | `rules/`, `skills/catalog.json`, and [design brief](src/design.mjs) | `tests/toolkit.test.mjs`, `tests/skills.test.mjs`, `tests/design.test.mjs` |
| Benchmark execution and scoring | [Benchmark runner](src/bench.mjs) and `bench/evaluators.mjs` | `tests/bench.test.mjs`, `tests/quality-benchmark.test.mjs` |

Configuration and record formats live in the schemas. Reuse the current configuration, task engine, and skill catalog. Identify compatibility and migration consequences before changing an existing format. [Schemas](schemas/)

## Run the checks

During development, run the test for the affected area. For example, a routing change can start with `node --test tests/context.test.mjs`. Exercise the intended behavior and the failure or boundary that motivated the change.

| Change | Verification |
| --- | --- |
| Documentation | Run `npm run check` to validate local links and structural metadata. Try commands you added or changed. |
| Runtime, rules, or skills | Run `npm test` and `npm run check`. |
| Installer, package contents, or release workflow | Also run `npm run package:check`. It installs and exercises the actual npm tarball. |
| Task handoff or evidence handling | Run `npm run bench:handoff` to reproduce the missing, unrelated, and stale receipt controls. |

The source suite runs serially. Record any platform-specific skip or required environment in the pull request. [Release workflow](docs/setup/release.md)

## Open an issue or pull request

1. Check for an existing issue. If you file one, include the Scopeway version or commit, OS, Node version, a minimal reproduction, and the expected and observed results. Report vulnerabilities through the private process described in the security policy. [Issue tracker](https://github.com/najuaircrack/agent-scopeway/issues) / [Security policy](SECURITY.md)
2. Create a branch with `git switch -c fix/route-regression`, using a name that describes your change. Keep the diff focused and preserve unrelated work.
3. In the pull request, explain the user-visible change, link the related issue if available, and list the verification commands and results. Include any remaining limitation that affects review. Follow the project's `CODE_OF_CONDUCT.md`.

## Keep public contributions reviewable

Original contributions use the project's MIT license. For imported code or guidance, include a compatible license, an immutable upstream reference, and attribution. Use synthetic or redacted reproductions. Keep credentials, private source, transcripts, customer data, and local task records out of public artifacts. [License](LICENSE) / [Third-party notices](NOTICE)

For a rule or skill change, describe when the guidance applies and how a contributor can verify its effect. Reserve code comments for requirements and constraints that readers cannot infer from the code. [Skill workflow](docs/workflows/skills.md)

For a benchmark change, freeze acceptance before running the comparison and preserve earlier results and unfavorable valid outcomes. Identify which evidence comes from deterministic fixtures and which comes from live agent sessions. Report efficiency only for comparisons with matched outcomes and complete measurements. [Benchmark methodology](docs/benchmarks/methodology.md)
