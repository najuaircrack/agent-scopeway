<p align="center">
  <img src="assets/scopeway.svg" width="84" height="84" alt="">
</p>

<h1 align="center">Agent Scopeway</h1>

<p align="center"><strong>Carry a coding task from request to verified handoff.</strong></p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#how-it-works">Workflow</a> ·
  <a href="#benchmark-evidence">Benchmarks</a> ·
  <a href="docs/workflows/improvements.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Use Scopeway when a coding task crosses files, people, or sessions and you can name the checks that prove it is done. It gives the agent the applicable repository instructions, keeps your exact acceptance criteria through a handoff, and checks that the evidence still matches the source, tests and data.

A capacity rule is a concrete example. A second session can recover the original requirement and next action. If the published capacity changed after a passing run, task completion requires a current run of the bound check. Try the runnable demonstration with `npm run bench:handoff`. [Observed handoff controls](docs/benchmarks/proof-handoff.md)

## Quickstart

Use Node.js 22 or later. From the Scopeway checkout, preview and install into an existing project.

```sh
node bin/scopeway.mjs init --root "../your-project" --dry-run
node bin/scopeway.mjs init --root "../your-project"
```

From the target repository, route an affected file and run its registered check. Replace the example path and check ID with the ones from your project.

```sh
node tools/scopeway.mjs route --file src/example.js --phase verify
node tools/scopeway.mjs run test
```

To install from a tarball, build one with `npm run package:check` in the Scopeway checkout and use the npm executable shown in the setup guide. The installer adds a pinned local CLI and keeps application dependencies, lockfiles, and host permissions under the project's control. [Setup and upgrades](docs/setup/README.md) · [Release workflow](docs/setup/release.md)

## How it works

| When | What Scopeway provides |
| --- | --- |
| **Start a change** | `route` returns scoped instructions, relevant skills, ownership, and registered checks for the affected file or task. |
| **Pick up interrupted work** | `resume` restores the requested outcome, open criteria, amendments, and next action from the repository's task record. |
| **Verify a consequential change** | `run` records the actual check and exact inputs. `task verify` detects missing or stale evidence for bound criteria. |

For a small local change, inspect the nearest rules, callers, and tests, then run the ordinary check. Use the durable task workflow when work spans public entry points or sessions. [Task workflow](docs/workflows/tasks.md) · [Verification](docs/workflows/verification.md)

For new or substantially redesigned UI, the default workflow asks the agent to choose a real product object to organize the screen, compare two layouts, and inspect the actual first action and recovery state. The rendered design should have a structural reason to look the way it does. Established design systems guide scoped changes. [Design principles](docs/design/principles.md)

Fresh installations include 54 skills on demand, including 30 for design and pinned adaptations of the official BoardUI and shadcn/ui skills. One compact discovery entry serves the default Codex adapter. Repository guidance adapters are also available for Claude Code, Cursor, and GitHub Copilot. [Skill library](docs/skills/toolkit.md) · [Adapters](docs/adapters/README.md)

## Benchmark evidence

Start with the installed handoff experiment. The benchmark index also records matched coding and design results, including ties, incomplete runs and tradeoffs. [Benchmark evidence](docs/benchmarks/README.md)

## Contributing

From a source checkout:

```sh
npm ci --ignore-scripts
npm test
npm run check
npm run package:check
```

Propose improvements with an affected workflow, a reproducible case, and the result users should observe. The release tarball includes the runtime, documentation and benchmark fixtures. Development tests live in the source repository. [Contributing guide](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Roadmap](docs/workflows/improvements.md)

## License

Original code and guidance use the [MIT license](LICENSE). Bundled third-party material retains its own license and [attribution](NOTICE).
