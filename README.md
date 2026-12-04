<p align="center">
  <img src="assets/scopeway.svg" width="84" height="84" alt="">
</p>

<h1 align="center">Agent Scopeway</h1>

<p align="center"><strong>Resume a coding task with its requirements and evidence intact.</strong></p>

<p align="center">
  <a href="#quickstart">Quickstart</a> &middot;
  <a href="#review-an-agent-built-pr">PR evidence</a> &middot;
  <a href="#agent-workflow">Agent workflow</a> &middot;
  <a href="#benchmark-evidence">Benchmarks</a> &middot;
  <a href="#develop-and-contribute">Contribute</a>
</p>

Agent Scopeway is an open-source, repository-local toolkit for coding agents. Use it when a change spans sessions, contributors, or several parts of a codebase. A fresh session can recover the original acceptance criteria, find the applicable repository guidance, and check whether the recorded verification still covers the current code, tests, and data.

## Quickstart

Use Git and Node.js 22 or later with npm.

### Try the handoff demo

```sh
git clone https://github.com/najuaircrack/agent-scopeway.git
cd agent-scopeway
npm run bench:handoff
```

The demo creates a disposable project and simulates two sessions working on a room-capacity rule. A policy change makes the old receipt stale even though the ordinary test still passes. The task closes after a fresh run of the bound check. [Demo and recorded output](docs/benchmarks/proof-handoff.md)

### Add Scopeway to your repository

From the Scopeway checkout, replace `../your-project` with your repository path. Review the preview before applying the install.

```sh
node bin/scopeway.mjs init --root "../your-project" --dry-run
node bin/scopeway.mjs init --root "../your-project"
```

In the target repository, verify the installation and route an affected file. Replace the example file and use a check ID listed by the route.

```sh
node tools/scopeway.mjs verify
node tools/scopeway.mjs route --file src/example.js --phase verify
node tools/scopeway.mjs run test
```

The installer adds a pinned local CLI and a marked integration block to the project's instructions. It preserves existing instructions, application dependencies, and lockfiles. [Setup, upgrades, and removal](docs/setup/README.md)

## Review an agent-built PR

Put a few reviewed requirements and their exact Node test names in a checked-in contract. Scopeway records which named tests ran on the current commit and shows which requirements are passed, skipped, missing, failed, or stale. Add the report to an existing GitHub Actions job so a reviewer can see the gaps before merge. [Pull request acceptance workflow](docs/workflows/pr-acceptance.md)

## Agent workflow

Read the repository's `AGENTS.md` first. Run the commands below from the installed project's root. For work on Scopeway itself, use `node bin/scopeway.mjs`. [Scopeway repository instructions](AGENTS.md)

| Situation | Next command |
| --- | --- |
| Start a substantial change | `node tools/scopeway.mjs route --file <path> --phase implement` |
| Find unfinished work | `node tools/scopeway.mjs status --details` |
| Resume a known task | `node tools/scopeway.mjs resume <id> --full` |
| Load a relevant skill | `node tools/scopeway.mjs skills show <skill-id>` |
| Run a registered check | `node tools/scopeway.mjs run <check-id>` |
| Inspect whether task evidence is current | `node tools/scopeway.mjs task verify <id>` |

Use a durable task record when work needs a handoff or carries substantial acceptance criteria. For a small edit, read the nearby instructions and run the affected project's ordinary check. [Task workflow](docs/workflows/tasks.md) / [Verification](docs/workflows/verification.md)

For substantial UI work, Scopeway asks the agent to ground the layout in the product's content and inspect the rendered interaction and recovery states. The library includes pinned adaptations of the official BoardUI and shadcn/ui skills. [Design principles](docs/design/principles.md) / [Skill library](docs/skills/toolkit.md) / [Agent adapters](docs/adapters/README.md)

## Benchmark evidence

The local handoff demo passed all six controls. The benchmark index reports matched coding and design runs with their outcomes, tradeoffs, and incomplete measurements. [Benchmark evidence](docs/benchmarks/README.md)

## Develop and contribute

From the Scopeway checkout, install from the lockfile and verify the repository.

```sh
npm ci --ignore-scripts
node bin/scopeway.mjs --help
npm run check
```

The contributor guide maps features to their source and tests and walks through a first issue or pull request. The release guide covers building and verifying the npm artifact. [Contributing](CONTRIBUTING.md) / [Architecture](docs/architecture/README.md) / [Roadmap](docs/workflows/improvements.md) / [Releasing](docs/setup/release.md)

## License

Original code and guidance use the MIT license. Bundled third-party material retains its own license and attribution. [MIT license](LICENSE) / [Third-party notices](NOTICE)
