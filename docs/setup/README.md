# Set up an existing repository

Agent Scopeway uses Node.js 22 or later and local repository files. It does not change global agent settings, host permissions, application dependencies or runtime lockfiles. A setup request authorizes nonconflicting local setup; a genuine policy conflict or unresolved consequential preference is handled before its dependent change.

Before publication, use a built local package or this checkout. From the target repository:

```sh
node /path/to/agent-scopeway/bin/scopeway.mjs init --root . --dry-run
node /path/to/agent-scopeway/bin/scopeway.mjs init --root .
node tools/scopeway.mjs verify
node tools/scopeway.mjs status
```

Use a quoted path on platforms where the path contains spaces. The dry run reads and reports a plan without creating files, locks or scratch. Applying directly creates a fresh plan and applies its nonconflicting changes. To apply an already-reviewed JSON plan, pass its repository-relative path using `--plan`; changed source or target bytes cause refusal.

After a released package is actually available, the corresponding pinned command is `npx agent-scopeway@<released-version> init`. That route is not a claim that this prerelease is published.

The installer discovers first-party modules and declared commands without running application scripts. It preserves existing `AGENTS.md` text and adds one marked integration block, installs a thin `tools/scopeway.mjs` entrypoint, adds a marked `.work/` ignore entry and creates `docs/agent/README.md` only when absent. Existing configuration is retained exactly.

Canonical runtime code, selected rule packs, selected skills, schemas, profiles and reviewed public documentation live under `.scopeway/runtime/`. Application tasks and project decisions remain project-owned. Runtime exports exclude private paths, arbitrary research, transcripts, task stores, benchmark fixture trees and archives. Original research, coverage and pilot reports use an explicit file allowlist so their links remain usable.

When the repository's Codex adapter is enabled, selected skills receive thin entries under `.agents/skills/scopeway-<id>/SKILL.md`. Their descriptions preserve the canonical trigger text, and their bodies point to the single pinned skill source. These generated entries are a discoverability index; file generation and integrity checks do not prove that a particular host has loaded them in a live session. No user-global skill directory is changed.

Existing instructions remain authoritative. The installer cannot resolve every semantic policy conflict from prose; review the integration alongside the target's rules and retain the current user and host authority. Unowned file collisions and modified managed blocks are explicit conflicts and are never forcibly overwritten.

Continue with the [lifecycle contract](lifecycle.md) and [interruption recovery](recovery.md). The selected [repository setup skill](../../skills/repository-setup/SKILL.md) carries the discovery, configuration, verification and handoff workflow. Installing files alone is not proof that an application's acceptance has passed.
