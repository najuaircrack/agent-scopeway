<p align="center">
  <img src="assets/scopeway.svg" width="84" height="84" alt="">
</p>

<h1 align="center">Agent Scopeway</h1>

<p align="center"><strong>Keep your coding agent on scope, across changes and sessions.</strong></p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#how-it-works">Workflow</a> ·
  <a href="#benchmark-evidence">Benchmarks</a> ·
  <a href="docs/workflows/improvements.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

Scopeway adds a versioned workflow to an existing repository. It helps agents find the applicable instructions and checks, carry the user's exact requirements through interruptions, and attach executed evidence before closing consequential work. The CLI runs locally on Node.js 22+ and installs 54 skills by default, including 30 for design. Instructions load on demand.

## Quickstart

From this checkout, preview and install Scopeway into an existing project.

```sh
node bin/scopeway.mjs init --root "../your-project" --dry-run
node bin/scopeway.mjs init --root "../your-project"
```

From the target repository, route an affected file and run its registered check. Replace the example path and check ID with the ones from your project.

```sh
node tools/scopeway.mjs route --file src/example.js --phase verify
node tools/scopeway.mjs run test
```

Version 0.1.0 is a release candidate. Use this checkout or build a local tarball with `npm pack`. The installer adds a pinned local CLI and leaves application dependencies, lockfiles, and host permissions under the project's control. [Setup and upgrades](docs/setup/README.md)

## How it works

| When | What Scopeway provides |
| --- | --- |
| **Start a change** | `route` returns scoped instructions, relevant skills, ownership, and registered checks for the affected file or task. |
| **Pick up interrupted work** | `resume` restores the requested outcome, open criteria, amendments, and next action from the repository's task record. |
| **Verify a consequential change** | `run` records the actual check and exact inputs. `task verify` detects missing or stale evidence for bound criteria. |

For a small local change, inspect the nearest rules, callers, and tests, then run the ordinary check. Use the durable task workflow when work spans public entry points or sessions. [Task workflow](docs/workflows/tasks.md) · [Verification](docs/workflows/verification.md)

The skill library covers engineering, design, review and task continuity. Design guidance includes pinned adaptations of the official BoardUI and shadcn/ui skills, plus Scopeway-authored guides for dashboards, icons, interaction, and visual systems. One compact discovery entry serves the default Codex adapter. Repository guidance adapters are also available for Claude Code, Cursor, and GitHub Copilot. [Skill library](docs/skills/toolkit.md) · [Design principles](docs/design/principles.md) · [Design skills](docs/skills/design.md) · [Adapters](docs/adapters/README.md)

## Benchmark evidence

Benchmarks report delivered behavior, test coverage, session completion and resource use separately. The benchmark index lists observed results, retired prototypes, and requirements for future comparisons. [Benchmark evidence](docs/benchmarks/README.md)

## Contributing

From a source checkout:

```sh
npm test
npm run check
npm pack --dry-run
```

Propose improvements with an affected workflow, a reproducible case, and the result users should observe. The release tarball includes the runtime, documentation and benchmark fixtures. Development tests live in the source repository. [Contributing guide](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Roadmap](docs/workflows/improvements.md)

## License

Original code and guidance use the [MIT license](LICENSE). Bundled third-party material retains its own license and [attribution](NOTICE).
