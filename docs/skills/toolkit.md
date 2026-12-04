# Scopeway skill toolkit

A fresh installation includes 54 skills for programming, design, review, and task continuity. Existing explicit skill selections carry forward on upgrade. [Setup and upgrades](../setup/README.md)

## Bundled capabilities

| Work | Skill IDs |
| --- | --- |
| Setup and task continuity | `repository-setup`, `task-planning`, `resume-handoff` |
| Implementation and maintenance | `feature-delivery`, `systematic-debugging`, `safe-refactoring`, `dependency-maintenance` |
| Checks and review | `test-design`, `verification`, `change-review`, `security-review`, `security-mitigation`, `ci-troubleshooting` |
| Performance, data and documentation | `performance-profiling`, `data-workflows`, `database-migrations`, `documentation-maintenance` |
| Platform boundaries | `backend-contracts`, `native-boundaries`, `binary-analysis` |
| Toolkit and authorized cooperation | `skill-inspector`, `skill-maintenance`, `workflow-improvement`, `parallel-coordination` |
| Design | [30 design skills](design.md) |

## Discover and load skills

Run these commands from the installed repository:

```sh
node tools/scopeway.mjs skills list
node tools/scopeway.mjs skills list --category design
node tools/scopeway.mjs skills list --full
node tools/scopeway.mjs skills match --query "boundary tests"
node tools/scopeway.mjs skills show test-design
node tools/scopeway.mjs skills verify
```

`skills list` shows metadata. `--full` adds catalog details, and `--all` includes all entries available in the local package or pinned runtime. `skills match` ranks local keyword and phrase matches and returns up to three by default. Load the instructions for the task with `skills show`. Substantial work can start with `route --file <path>` or `route --task <id>` to find relevant skills alongside project instructions and checks. [Skill selection workflow](../workflows/skills.md)

New Codex configurations use `adapters.codex.skillDiscovery: "index"`. The adapter writes one native dispatcher at `.agents/skills/scopeway-toolkit/SKILL.md`, which directs the agent to the pinned toolkit. `"individual"` generates one namespaced entry per selected skill. Existing configurations that omit `skillDiscovery` retain individual mode. Generated entries and their receipts provide file-level evidence. Live Codex discovery needs a client check.

## Installation trust

Scopeway checks each selected skill and its declared text files against the catalog hashes before copying them into `.scopeway/runtime/skills/`. The design collection includes 28 Scopeway-authored guides and two adaptations of official upstream skills. BoardUI and shadcn/ui retain their original MIT licenses, source revisions, and adaptation notices. Component packages and registries stay under project control. [Design library](design.md)

`skills show` verifies the named entry before returning it. `skills verify` checks the selected collection's recorded hashes and metadata, plus receipt-tracked native entries where present. These checks establish integrity relative to the local catalog and receipt. Trust still depends on the package source and a review of its contents and provenance. [Skill verification and provenance](../workflows/skills.md)

Skill Inspector is an Apache-2.0 adaptation from NVIDIA/SkillSpector at commit `d695bf06922eabf07ba2c4bc0c91d4af932c512a`. The catalog records the source identity and retained license and notices. Running the external SkillSpector scanner requires a separate Python runtime and dependencies. [Skill Inspector catalog entry](../../skills/catalog.json)

## Historical footprint of the 24-skill toolkit

The fixture compared nine individual native entries with one compact dispatcher backed by the then-current 24 skills. Both local fixture repositories used the same installer revision. Native frontmatter dropped from 1,928 to 202 bytes, a reduction of 89.52%. [Historical footprint evidence](../benchmarks/evidence/toolkit-20261204/footprint.json)

The earlier compact list serialized to 5,950 bytes. One performance query returned a 701-byte match response, and explicitly loading that entry returned a 1,489-byte instruction body. The 24 instruction bodies totaled 41,272 bytes. These figures describe that fixture's files and CLI output. The current footprint, live prompt usage, latency, and delivered task quality require their own measurements.
