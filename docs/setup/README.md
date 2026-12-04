# Set up an existing repository

Agent Scopeway uses Node.js 22 or later and local repository files. It does not change global agent settings, host permissions, application dependencies or runtime lockfiles. A setup request authorizes nonconflicting local setup; a genuine policy conflict or unresolved consequential preference is handled before its dependent change.

## Install from the repository link

Give the agent the public Scopeway repository link and ask it to install Scopeway into the current project. The agent clones Scopeway into its own working area, reviews the install plan for the target project, then applies the repository-local setup:

```sh
git clone https://github.com/najuaircrack/agent-scopeway.git
node agent-scopeway/bin/scopeway.mjs init --root /path/to/your-project --dry-run
node agent-scopeway/bin/scopeway.mjs init --root /path/to/your-project
node /path/to/your-project/tools/scopeway.mjs verify
```

Use the actual clone and project paths. Keep the Scopeway checkout separate from the target repository. No package-registry install is required.

## Maintainer and CI package check

The local tarball workflow validates package contents and the installed runtime in CI; it is not the user-facing distribution route. Run `npm run package:check` in the Scopeway checkout and find the `directory` and `tarball` fields in its result. [Build and verification](release.md)

For a local artifact smoke test only, substitute the actual absolute tarball path from that run:

```sh
npm exec --offline --yes --ignore-scripts --package="/path/to/agent-scopeway-0.1.0.tgz" -- scopeway init --root . --dry-run
npm exec --offline --yes --ignore-scripts --package="/path/to/agent-scopeway-0.1.0.tgz" -- scopeway init --root .
node tools/scopeway.mjs verify
```

This checks that the packed artifact can install the managed integration into a disposable target project. Normal setup uses the source repository link above.

## Install from source

From the target repository:

```sh
node /path/to/agent-scopeway/bin/scopeway.mjs init --root . --dry-run
node /path/to/agent-scopeway/bin/scopeway.mjs init --root .
node tools/scopeway.mjs verify
node tools/scopeway.mjs status
```

Use a quoted path when it contains spaces. An installation dry run reads the project and reports a plan without writing there. Applying directly generates a fresh plan and applies it if there are no conflicts. To apply an already-reviewed plan, save the JSON as UTF-8 inside the target repository and pass its repository-relative path using `--plan`. Scopeway refuses the plan if its inputs changed.

The installer discovers first-party modules and declared commands without running application scripts. It preserves existing `AGENTS.md` text and adds one marked integration block, installs a thin `tools/scopeway.mjs` entrypoint, adds marked ignore entries for `.work/` and `/docs/agent/tasks/`, and creates `docs/agent/README.md` only when absent. Existing configuration is retained exactly. Ignore rules do not untrack already committed files; review any existing local journals before publishing. [Task journal privacy](../workflows/tasks.md#local-journal-privacy)

Canonical runtime code, selected rule packs, selected skills, schemas, profiles and reviewed public documentation live under `.scopeway/runtime/`. Application tasks and project decisions remain project-owned. The minimal runtime contains the benchmark index and methodology. Detailed results, fixtures and historical runs are available in the toolkit checkout or release package.

With the default Codex adapter settings, a single `.agents/skills/scopeway-toolkit/SKILL.md` entry directs the agent to the pinned skill catalog. Existing installs that explicitly use individual discovery keep their thin per-skill entries. These files provide local discovery metadata. Live host loading requires its own check. No user-global skill directory is changed.

Existing instructions remain authoritative. The installer cannot resolve every semantic policy conflict from prose; review the integration alongside the target's rules and retain the current user and host authority. Unowned file collisions and modified managed blocks are explicit conflicts and are never forcibly overwritten.

## Use the installed workflow

1. Route an affected file with `node tools/scopeway.mjs route --file <path> --phase verify` to find local instructions, relevant skills and registered checks. For a change set, use `route --files src/entry.mjs test/entry.test.mjs --phase inspect` or repeat `--file`; up to 100 exact files share one context packet. If the complete required context exceeds the byte budget, increase `--budget` or narrow the selection.
2. Run an applicable check with `node tools/scopeway.mjs run <command-id>`.
3. On work that needs a handoff, use `status` and `resume <id> --full` to recover its acceptance. Run `task verify <id>` to inspect current proof for a bound task.

To carry an explicit project preference between tasks, save an entry containing `id`, `kind` (`prefer` or `avoid`), `area`, `instruction`, `source` provenance and optional exact `targetFiles`. Run `node tools/scopeway.mjs design preferences add preference.json`; inspect all entries with `design preferences list` and remove one with `design preferences remove <id>`. The project-owned store is `.scopeway/design-preferences.json`. Add `targetFiles` to a design brief to retrieve matching scoped entries; routes also carry applicable entries. Omitted targets apply project-wide preferences only. Review preference text and provenance before sharing it in Git. See the [design and preference workflow](../workflows/design.md) for the full format, bounds and conflict handling.

See the [lifecycle contract](lifecycle.md) for upgrades and removal, the [recovery guide](recovery.md) for interrupted changes, and the [task workflow](../workflows/tasks.md) for evidence binding.
