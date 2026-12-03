# Architecture

Scopeway has one task engine and one source of project configuration. Project files and host policy remain authoritative; routing, generated indexes and role prompts do not grant permission.

The installer adds a small integration to existing instructions and writes a pinned local runtime. The [installation lifecycle](../setup/lifecycle.md) owns versioned file management. A three-way comparison detects local modifications; an interrupted transaction keeps exact recovery bytes until explicit recovery. Application lockfiles and product source remain independent.

The [task engine](../workflows/tasks.md) owns acceptance, ownership, scope amendments, evidence and next action. Expected revisions and an atomic local mutation boundary prevent cooperating writers from silently losing updates. Completion checks current acceptance, declared input snapshots, failed checks and review. A local writer can forge records; this is coordination rather than an authentication system.

[Context and navigation](context.md) derive modules from manifests and read only bounded current source. Explicit file routes find owners even when the file is unmapped. Graphs are optional approximate views with source fingerprints and fallback. First-party code in `packages/`, `sdk/` or `runtime/` is not discarded just because of its directory name.

[Skills](../workflows/skills.md) supply focused techniques and retain hashes and sources. The four researched [rule packs](../research/coverage-map.md) include coding quality, workflow, security and design. Each rule has a trigger, applicability and verification case. Nine core skills and optional domain packs share the same task engine.

The command runner uses explicit executable/arguments/cwd, resource admission and local receipts. It reports ordinary failure separately from timeouts and telemetry gaps. A timed-out parent is not proof every descendant stopped; held resources remain for review and explicit recovery. Reuse caches and evidence only when their relevant inputs remain established.

The [measurement protocol](../benchmarks/methodology.md) keeps agent execution, independent acceptance and measurement completeness separate. Cached input is a subset of total input. Missing usage and unreviewed behavior annotations remain unknown. Quality cannot be traded away to claim a cheaper workflow.
