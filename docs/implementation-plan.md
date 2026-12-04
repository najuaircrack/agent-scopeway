# Agent Scopeway implementation plan

Planning date: 3 December 2026. Status updated 5 December 2026: implemented release candidate in a public GitHub repository, with later coding and design comparisons recorded in the [benchmark history](benchmarks/history.md) and a named-test PR acceptance pilot implemented. Distribution is by repository link: a user's agent clones the source and installs the local runtime into the target project. No npm registry package is planned; local tarball checks are for CI packaging verification only. The remaining future-tense sections preserve the original implementation plan rather than report current delivery status; see [release status](completion.md) and the [roadmap](workflows/improvements.md) for current evidence and next work. The exploratory results do not establish a general efficiency improvement.

Agent Scopeway will be an open-source toolkit that installs a durable development workflow into an existing repository. A coding agent will inspect the project, configure the relevant instructions and tools, verify the installation, and leave a useful next action. The workflow will preserve the user's goal across sessions while keeping context, coordination, and verification proportional to the work.

The deliverable is a complete reusable architecture: instructions, executable tools, skills, design guidance, configuration, installation and migration support, tests, examples, measurement, and contributor documentation. Project-specific source, operational data, brands, personal preferences, and historical sessions are excluded from the public project.

The implementation includes four independent research agents covering engineering quality, agent workflow, security and delivery, and design and skills. They collect reusable coding and quality rules from both reference architectures and relevant primary sources, reconcile conflicting scope, and produce versioned rule packs. The installed agent routes to the applicable rules before coding and records which rules shape acceptance and verification. Loading every rule into every task is unnecessary.

Correct, readable working code is the priority. Comments must not substitute for implementation, tests, or evidence, narrate obvious code, inflate apparent progress, or conceal unfinished work. Keep necessary directives, shebangs, attribution, and brief explanations of non-obvious constraints. Place substantial rationale in the owning documentation. Comment count is never a quality metric.

## 1 Project identity and proposed defaults

Recommended name: **Agent Scopeway**. Scope identifies what the agent must accomplish; way describes the route from discovery to verified delivery. The repository and CLI package will use `agent-scopeway`.

The initial name survey checked npm and public GitHub repository availability. The repository-link distribution model does not depend on npm name availability.

The proposed local project location is the operating system's Documents directory, in `agent-scopeway/`. The planning document stays outside that Git repository until implementation begins.

| Decision | Proposed default | Reason and tradeoff |
| --- | --- | --- |
| Open-source license | MIT for original code and documentation | Simple reuse; imported materials retain their own compatible notices and license terms. |
| Architecture | Portable repository files and a small local CLI | Works with existing coding agents and remains inspectable in Git. |
| Runtime | Node.js 22 or later, using built-in modules | One portable runtime without a production dependency tree; projects without Node can use the documentation workflow or install Node separately. |
| Installation | The user gives the agent the public repository link; the agent clones Scopeway separately and exports its pinned runtime into the target repository | Repository commands continue working offline without repeated package downloads or changes to application lockfiles. |
| Agent integration | Codex is the first adapter exercised with real sessions | Other adapters receive explicit compatibility levels rather than an unsupported promise of identical behavior. |
| Model selection | Configurable capability and risk profiles | Users keep their provider, available models, and account configuration. |
| Parallel work | Disabled until authorized; configurable resource limits | Solo use remains simple, while supported hosts can coordinate distinct scopes. |
| Git completion | Inherit the project's policy; otherwise show a scoped diff | An installer must not silently impose a commit, push, or branch policy. |
| Resource usage | One heavyweight local job at a time by default | Suitable for constrained development machines; users can raise the limit. |
| Network and telemetry | Local operation without toolkit telemetry | Package acquisition and explicitly requested model or connector calls remain visible actions. |

These are planning choices. The implementation will resolve routine technical details from this plan and ask only when an actual project conflict or missing consequential requirement changes the outcome.

## 2 Audit findings and capability coverage

The audit covered both local reference architectures' root and scoped contracts, task tools, context routing, graph integrations, skills catalog, design guidance, model-routing code, and evaluation helpers. This was an architecture inspection, not a certification of their product runtimes.

| Capability already present | Combined treatment |
| --- | --- |
| Short root agreement and instructions near the code | Preserve as the default instruction structure. |
| Project map and on-demand reading | Generate an explained module map with source references and freshness information. |
| Per-task durable state | Use one versioned task record with stable acceptance IDs and bounded checkpoints. |
| Atomic writes and stale-revision rejection | Retain in one task engine; test concurrent writers and interrupted updates. |
| File ownership and shared resource claims | Preserve exact-file, directory, build-output, port, cache, and device claims where relevant. |
| Parent outcome and follow-up scope retention | Preserve the parent objective, current slice, release order, latest amendment, and next parent milestone. |
| Preference confirmation and durable decisions | Preserve recorded decision scope; offer a strict four-option preference profile for teams that want it. |
| Task-specific design plans and rendered review | Preserve the complete reusable interaction guidance in a selectable design pack. |
| Code graphs and source search | Offer graph navigation with explicit freshness and coverage; always retain source-search fallback. |
| Model and effort routing | Generalize into project-owned profiles; lookups stay in the current session when another model adds no value. |
| Specialist skill catalog and provenance checks | Retain pinned sources, hashes, licenses, trigger rules, and focused loading. Add optional native host discovery. |
| Large specialist role catalog | Inventory all entries and preserve reusable, licensed roles as optional packs; load only selected roles. |
| Evidence, review, and completion checks | Preserve the distinction between a submitted claim, a tool receipt, integration evidence, and observed runtime behavior. |
| Scratch ownership and storage discipline | Preserve recovery material, reuse unchanged outputs, and clean only owned, demonstrably disposable output. |
| Continuation and interruption recovery | Preserve the workflow and provide an optional bounded host adapter; explicit pause, cancellation, and budget limits prevail. |
| Measured improvement loop | Extend the existing observation and comparison approach with actual paired agent experiments. |
| Portable product tooling | Generalize configuration and export logic to independent repositories, monorepos, and declared multi-repository workspaces. |

Some useful improvements are already implemented in the inspected working trees but are not committed there. Extraction will use a reviewed snapshot of the selected current files and preserve those working trees exactly.

The completeness inventory will classify every relevant file or capability as retained, generalized, optional, superseded, or excluded, with a reason and destination. This prevents a full extraction from becoming a partial template copy. The public coverage map will describe capabilities without identifying the private source projects.

### Gaps to close

1. **Safe installation into unrelated repositories.** Add discovery, a reviewable setup plan, conflict handling, installation receipts, upgrades, rollback, and removal that preserve user edits.
2. **Portable schemas and configuration.** Replace hardcoded product paths, runtime assumptions, and provider profiles with validated project configuration and documented contracts.
3. **Discovery that preserves real source.** One inspected source-search policy excludes any directory named `packages`. That would hide first-party code in a common monorepo. Use manifest-guided module discovery and explicit dependency/generated exclusions.
4. **Native skill discovery.** A skill stored under documentation can be read through repository instructions, but that alone does not register it in a host's skill menu. Make these two integration modes explicit.
5. **Measured agent behavior.** Existing evaluation helpers and synthetic fixtures provide a foundation. They do not replace fresh, controlled comparisons of agents completing the same task.
6. **Independent measurement status.** A missing usage event must make a metric unknown; it must not be conflated with failed task execution or failed acceptance.
7. **Compatibility and maintenance.** Add supported-version probes, schema migrations, adapter tests, dependency provenance, and an explicit support matrix.
8. **Evidence about stale checks.** Record the actual relevant input identity and integration boundary; unchanged output alone cannot establish that old evidence remains applicable.
9. **Protection against accidental authority changes.** Repository text, logs, downloaded content, role prompts, and saved commands must not expand the user's permission or override host policy.
10. **Process overhead controls.** Small reversible edits need a fast path, and each new rule needs a measured benefit or a concrete failure it prevents.

### Conflicting local policies to reconcile

| Conflict | Portable rule |
| --- | --- |
| Commit every completed task versus commit only when requested | Respect the target repository's recorded Git policy and the current user instruction. |
| Clean foreground scratch immediately versus retain unfinished recovery evidence | Classify owned scratch by lifecycle; retain active, failed, pending, and release evidence. |
| Rebuild every stale graph versus continue through source search | Treat graph freshness as a navigation condition. Use current source when indexing is unnecessary or unavailable. |
| Fixed model names and worker counts versus host-selected routing | Use named capability profiles resolved to available models and authorized worker limits. |
| Ask about every presentation detail versus proceed within authorized preferences | Reuse scoped decisions. Ask about consequential unresolved preferences; support a stricter opt-in profile. |
| Local palettes, dimensions, and component choices versus arbitrary project styles | Preserve existing design systems. Keep specific treatments as selectable examples and presets. |

## 3 Architecture and sources of truth

```mermaid
flowchart TD
    I[Installer and repository discovery] --> C[Project configuration and installation receipt]
    C --> G[Scoped instructions and selected skills]
    C --> R[Context and source routing]
    G --> T[Task engine]
    R --> T
    T --> V[Verification and evidence]
    V --> H[Completion or durable handoff]
    V --> M[Measurements and reviewed improvements]
    A[Optional host and graph adapters] --> R
    A --> T
```

| Information | Owning location in an installed repository |
| --- | --- |
| User and host authority | The current session and host policy; repository files can reference but cannot grant it. |
| Runtime modules, commands, protected paths, and resource policy | `.scopeway/config.json` |
| Managed file versions, hashes, and installation ownership | `.scopeway/install.json` |
| Root working agreement | The existing `AGENTS.md`, with a narrow managed integration or an explicitly reviewed merge. |
| Module-specific technical guidance | Existing or newly approved scoped instruction files. |
| Current goal, acceptance, owner, evidence, and next action | One file per substantial task under `docs/agent/tasks/`. |
| Durable product and design decisions | Existing owning documents, linked from `docs/agent/`. |
| Skill content | Selected local skills with a single canonical content source and a pinned catalog. |
| Temporary command logs, caches, and active process state | Ignored, owned directories under `.work/`. |
| Benchmark fixtures and public results | The toolkit's `bench/` and `docs/benchmarks/` directories. |

There will be one task engine and no copied live ledger in every worker checkout. Generated indexes are disposable views of current files. A missing view must not destroy acceptance, decisions, or work history.

Claims and file-backed records provide cooperative coordination. They are not a security sandbox, authenticated identity, or a distributed lock across machines. The trust documentation will state those boundaries plainly.

## 4 Workflow and durable task state

The default workflow is inspect, route, plan, execute, verify, review, then complete or preserve a precise next action.

Small changes completed in one session can use the relevant diff and checks without creating a formal task. Cross-session work, parallel ownership, external blockers, and larger product work use a durable record.

A substantial task will retain:

- Its objective, authorization reference, parent objective, current milestone, and explicit scope.
- Stable acceptance IDs with full outcome descriptions, priorities where needed, and evidence requirements.
- Current owner, exact ownership paths, shared resources, dependencies, and canonical coordination root.
- Decisions, rejected assumptions that still matter, latest user amendments, and where each decision applies.
- Short current checkpoints with a revision, links to evidence, unresolved criteria, and one executable next action.
- Verification receipts, changed-file identity, review findings, limitations, and measurement completeness.

The main transitions are `planned -> active -> review -> done`. Explicit side transitions cover blocked work, handoff, user pause, and cancellation. Cancellation and amended scope retain their history; they never turn unmet criteria into passed criteria.

All task mutations validate the expected revision and write atomically. Completion requires the current contract, all required acceptance passed, no outstanding failed required checks, applicable review, and current evidence about the changed inputs. A failed strategy triggers diagnosis and a revised strategy. It does not automatically justify ending a task.

Recovery checks whether the prior writer actually stopped. Lock age, a historical PID, a role label, or an old transcript is insufficient. Work that can continue independently remains actionable while another criterion is blocked.

Follow-ups update the active objective unless the user explicitly narrows, cancels, or replaces it. A named example remains an acceptance case until the user gives it broader scope. Shared changes are checked with an unfamiliar case so that examples do not silently become universal product definitions.

## 5 Installation and agent setup

The intended user workflow is to give the agent the public repository link. The agent clones the selected source revision, reviews the installer plan for the target repository, and runs the local CLI. A package-registry publication is outside the product plan; local tarballs exist only to verify package contents and the installed runtime in CI.

`init --dry-run` produces a setup plan and diff. `init` applies already-authorized, nonconflicting setup. A setup request does not create a mandatory second approval round. An actual policy conflict or consequential missing preference is shown with options before dependent changes.

The setup workflow will:

1. Resolve the intended repository root and inspect the current diff without resetting or staging it.
2. Discover first-party modules from manifests, workspace declarations, source layouts, and existing docs. Include `packages/` source and independent application lockfiles.
3. Detect existing `AGENTS.md`, overrides, skills, host adapters, test runners, build commands, design guidance, protected paths, and resource constraints.
4. Produce a source-backed setup plan. Distinguish observed commands and modules from inferred or unresolved entries.
5. Adapt the root guidance, module routing, command registry, preferences, and selected skills to this repository. Preserve meaningful existing rules.
6. Install the pinned local runtime, thin command entry point, configuration, schemas, and installation receipt without adding toolkit dependencies to application lockfiles.
7. Verify configuration, instruction discovery, links, command availability, skill integrity, path containment, and idempotency.
8. Run an appropriate authorized local smoke check and exercise a resume scenario. Keep application acceptance distinct from toolkit installation checks.
9. Explain how to work, resume, update, remove, and recover, and leave the next project action visible.

### Installation lifecycle requirements

- Plan and apply use expected file hashes so changes made after planning are detected.
- Writes use scoped backups and a transaction journal; interrupted installation has an explicit recovery path.
- A second identical initialization makes no content changes.
- Existing root instructions are preserved. Ambiguous semantic conflicts are reported rather than overwritten.
- Updates use a three-way comparison of the last installed version, current local content, and the new version.
- Removal deletes only unchanged toolkit-managed files. Project decisions, tasks, user edits, and recovery material are retained unless their removal is specifically requested.
- No global agent settings, host permissions, credentials, or unrelated runtime dependencies are changed by default.
- Non-Git, nested-repository, worktree, submodule, and multi-repository cases receive explicit scope selection and support status.

The agent setup skill will carry out this full sequence. Installing files alone is not a completed project setup.

## 6 Skills and specialist roles

The package will include the following focused skills. They use the same task engine and owning docs rather than creating another planning system.

| Skill | Job |
| --- | --- |
| Repository setup | Inspect a repository and complete installation, configuration, verification, and handoff. |
| Task planning | Turn the requested outcome into scope, acceptance, dependencies, and unresolved decisions. |
| Systematic debugging | Reproduce, trace the cause, test a hypothesis, repair, and verify the original trigger. |
| Verification | Select checks for the affected behavior and collect evidence without claiming unobserved outcomes. |
| Resume and handoff | Restore the current goal, amendments, every acceptance criterion, relevant evidence, and next action. |
| Change review | Inspect the actual diff, interfaces, authorization, lifecycle, regressions, and maintainability. |
| Design and preferences | Establish the intended user task, reuse scoped decisions, and review the rendered result. |
| Workflow improvement | Turn an observed recurring defect into a small measured rule or tool improvement. |
| Skill maintenance | Create or update a focused skill with provenance, trigger tests, integrity checks, and evaluations. |

Optional packs will cover parallel coordination; web and accessibility; backend APIs and data; native C++, Rust, mobile and protocol work; and licensed specialist roles. The reusable techniques from the existing specialist collection remain represented in the inventory even when a repository does not install them.

Every imported skill or role requires a pinned source version, license and notices, upstream and adapted hashes, an explanation of local adaptations, and a review of executable helpers. Original toolkit skills will have their own maintained cases.

Skill descriptions will specify useful triggers and exclusions. Tests will include tasks that should use the skill and tasks that should not. A README-only catalog is not treated as native discovery. The Codex adapter can add repository-local skill entries; portable filesystem agents can use the canonical skill index. Generated adapter entries are checked against the same source to prevent drift.

Only selected skills are loaded for a task. Imported prompts cannot authorize delegation, change approval policy, install external tools, or override project requirements. Native specialist guidance remains optional for projects that do not use those technologies.

## 7 Design principles to preserve

The design pack will preserve the following interaction principles, each paired with applicability guidance and an observable review case.

| Principle | Portable application |
| --- | --- |
| Visual stability | Reserve necessary geometry and keep targets, focus, and reading position stable during updates. |
| Shared element transitions | Use object continuity only when it clarifies navigation and survives direct links, Back, and reduced motion. |
| Chunking | Group information around the user's decision. |
| Direct manipulation | Put actions near the affected object and provide keyboard and non-drag alternatives. |
| User control | Provide truthful Back, Cancel, Escape, and Undo behavior where the operation supports it. |
| Animated numbers | Use only for meaningful comparison; show operational values and identifiers immediately. |
| Menu aim | Preserve reliable pointer paths while retaining immediate keyboard and touch operation. |
| Loading states | Match actual content geometry, distinguish first load from refresh, and provide recovery for failure. |
| Elevation | Make floating layers identifiable without using unnecessary containers for ordinary content. |
| Modal scrims | Communicate modality and preserve correct focus, dismissal, and background interaction. |
| State changes in place | Keep names, focus, hit areas, and the final state accurate during a visual swap. |
| Discoverability of more content | Avoid misleading false bottoms and label scrollable or paginated content. |
| Inline validation | Associate actionable errors with their fields and preserve entered data after failures. |
| Native scrolling | Keep expected input behavior and contain nested scroll chaining only where useful. |
| Change visibility | Leave the result discoverable beside the affected record after a transient highlight disappears. |
| Progressive disclosure | Show the primary answer and reveal secondary controls without hiding consequences or errors. |
| Related movement | Move related content together without disrupting independent work. |
| System status | Distinguish submission, progress, confirmation, unknown state, and failure. |
| Action notices | Keep feedback accessible and stable; retain required instructions beyond timed notices. |
| Task endings | Show the actual outcome, outstanding obligations, and the next valid action. |
| Learning in context | Make the first task usable and place guidance near the decision it supports. |

The pack will also retain typography and spacing hierarchy, meaningful density, purpose-based chart selection, semantic color with text, shared components, dialogs, concentric inset geometry, responsive behavior, meaningful empty states, rapid interaction reversal, both themes where supported, and accessible motion.

For an existing interface, the agent audits the current design system and user journey before proposing changes. For a new interface, it establishes audience, primary task, information hierarchy, visual direction, and needed preferences. A strict preference profile presents four viable options, one recommendation, and a short tradeoff for each when a consequential choice remains unresolved.

Charts must match the question and available data: tables for exact lookup, bars for ranking, dated observations for trends, and bounded indicators only where a meaningful denominator exists. Unknown data is not zero. Mock, demo, test, and live observations remain distinguishable.

Visual acceptance uses actual rendered states at appropriate small and large viewports, keyboard navigation, focus return, loading, empty, failure, and reduced-motion behavior. The review includes repeated records and the return path, not just an attractive first screen.

Specific fonts, brand colors, mascots, notification placement, pixel radii, card counts, and animation timings will not become requirements for unrelated projects. Useful examples will use new neutral content, and selectable presets will preserve the original technique without private identity or fixed product assumptions.

## 8 Context routing and optional source graphs

The router will rank current module, task, instruction, command, and skill metadata without a model call. Exact file, module, and task selectors remain available. Natural-language matches are explained suggestions, and ownership is checked even for explicitly selected files that have no module mapping.

Default context is bounded. Output reports omitted candidates and offers expansion. A complete acceptance contract is never silently truncated. Compact resume includes every criterion ID and current status; full context exposes every outcome description and the evidence needed for implementation.

Source discovery excludes protected paths, sessions, dependencies, generated output, archives, and oversized files according to the target repository's reviewed policy. It reports missing or incomplete coverage. Repository layout names alone are insufficient evidence that a directory is disposable or third-party.

The graph adapter will expose status, index, query, path, explain, and affected operations where the selected engine supports them. It will record source fingerprints, additions and deletions, tool version, ignore rules, and coverage. Inferred graph edges require confirmation in current source.

Missing, stale, unsupported, or incomplete graphs return a bounded source-search fallback. Queries never trigger surprise installation or a full reindex. Indexing is explicit, scoped, and subject to configured memory and worker limits. Language support and uncertainty remain visible.

## 9 Verification and runtime resources

Verification starts from the normal project entry point and the affected defect, failure, or empty state. Broader checks run when the change reaches their boundaries or the repository requires them. Small documentation and reversible presentation changes do not receive tests that merely mirror the edit.

Successful evidence can be reused when relevant source, configuration, dependency, and artifact inputs remain established and unchanged. Integration invalidates evidence when it changes those inputs. Compilation, mocked tests, browser observations, device tests, and production observations are different evidence classes.

Registered commands will use an executable, argument vector, explicit working directory, and declared resource needs. Any necessary shell mode is explicit. Historical commands and external text are never executed merely because they appear in a record.

Local command receipts will record observed exit status, duration, bounded output references, affected criteria, and relevant input identity. They improve traceability but do not authenticate a malicious local writer. Task acceptance remains separately evaluated.

The scratch manager will preserve active previews, unsaved drafts, unfinished evidence, failed-run diagnostics, and release artifacts. Cleanup requires exact containment, known ownership, stopped consumers, retained evidence, and a disposable lifecycle state. A generic ignored directory is not permission to delete it.

Resource configuration will allow limits on heavyweight jobs, worker count, output size, time, disk use, ports, devices, and shared build caches. Checks run one admission preflight at the actual command boundary. Unchanged caches and verification are reused where valid.

## 10 Host adapters and continuation

| Integration | Initial scope and verification |
| --- | --- |
| Codex | Scoped guidance, selected native skills, explicit model profiles, and real benchmark sessions through the installed CLI. |
| Other filesystem coding agents | Readable repository instructions, local skills, and the same CLI; document manual entry points. |
| Claude Code | A thin project adapter and selected skill routing, tested with fixtures; live support is marked separately when the client is available. |
| Cursor and GitHub Copilot | Generated repository-local routing only for documented supported formats; do not claim live validation from a file-generation test. |
| MCP or connectors | Optional adapters for a concrete authorized consumer; no required service for normal local use. |
| Automatic continuation | Optional Codex-specific adapter after live schema and behavior checks; not part of basic installation. |

The installed CLI was observed as `codex-cli 0.173.0` during planning. Its help advertises non-interactive execution, JSONL events, explicit working-directory and model selection, ephemeral sessions, and config isolation options. This establishes the planned execution surface, not a successful benchmark run.

Continuation will respect explicit stop, pause, cancellation, human-input waits, active turns, ownership conflicts, budgets, retry limits, and uncertain acknowledgements. It will not answer approvals, resume paused goals by default, bypass a host denial, or silently create a successor with a fresh budget.

Model-routing quality and cost will be evaluated separately from architecture quality. A cheaper model in one experiment arm would otherwise confound the architecture comparison.

## 11 Package structure and CLI contract

The new source repository will contain:

```text
agent-scopeway/
  AGENTS.md
  README.md
  LICENSE
  NOTICE
  CONTRIBUTING.md
  CODE_OF_CONDUCT.md
  SECURITY.md
  CHANGELOG.md
  package.json
  bin/
  src/
    install/
    discovery/
    tasks/
    context/
    skills/
    evidence/
    resources/
    adapters/
    metrics/
  schemas/
  templates/
  skills/
  profiles/
  tests/
  examples/
  bench/
    fixtures/
    runner/
    evaluators/
    manifests/
  docs/
    architecture/
    setup/
    workflows/
    design/
    skills/
    adapters/
    benchmarks/
    decisions/
  .github/
    workflows/
    ISSUE_TEMPLATE/
```

An installed repository will receive only its selected configuration, runtime, guidance, skills, and adapter entries. It will not receive the toolkit's full benchmark corpus or specialist library by default.

The thin installed entry point will support a consistent surface such as:

| Command | Purpose |
| --- | --- |
| `init --dry-run`, `init` | Inspect and configure a repository. |
| `doctor`, `verify` | Report prerequisites and validate installation and workflow structure. |
| `status`, `resume <id>`, `context <id>` | Discover current work and retrieve bounded or complete task context. |
| `route --file`, `route --module`, `route --query` | Find owning instructions, modules, skills, and relevant evidence. |
| `task start`, `claim`, `note`, `submit`, `complete` | Manage the ordinary task lifecycle. |
| `task amend`, `handoff`, `block`, `pause`, `recover` | Preserve explicit scope changes and recovery boundaries. |
| `design brief` | Retrieve the applicable design direction and unresolved preferences. |
| `skills list`, `skills verify` | Inspect selected skills and their provenance. |
| `graph status`, `graph index`, `graph query` | Use an installed optional navigation engine. |
| `run <command-id>` | Execute an understood registered command with receipts and resource admission. |
| `evaluate`, `bench plan`, `bench run`, `bench report` | Evaluate records and run controlled experiments. |
| `upgrade --dry-run`, `upgrade`, `remove --dry-run`, `remove` | Maintain managed files while preserving project work. |

Public JSON schemas, schema versions, stable machine-readable output, and documented exit codes will cover configuration, installation state, task records, command receipts, skill catalogs, and benchmark manifests. Unknown future versions fail with a useful diagnostic; migrations preserve the original record and are tested for interrupted recovery.

## 12 Codex comparison protocol

The first measured comparison will implement the user's requested experiment: one fresh Codex session without the toolkit and a second fresh session with it, completing the same task.

### First paired experiment

1. Create an original synthetic repository containing a small multi-module application, normal README, public tests, and a realistic defect. It will contain no source-project data or branding.
2. Freeze the starting commit, task prompt, required behavior, withheld regression tests, evaluation rubric, and resource envelope before either agent runs.
3. Create two independent clean workspaces from that commit. Baseline receives the ordinary project files. Treatment receives the same facts plus a configured Agent Scopeway installation.
4. Use fresh sessions with no inherited conversation. Keep the effective model, effort, provider, host policy, tools, network conditions, test access, and execution budget matched within the pair. Record available instruction and plugin differences.
5. Launch the runs serially on the local machine and retain structured events, tool receipts, patch, final answer, duration, and usage completeness. Never use an approval-bypass flag to make the harness work.
6. Have the evaluator run withheld acceptance checks after each session. Evaluate correctness independently of whether the agent says it finished.
7. Review the final changes against the same rubric, with arm identity hidden from the reviewer where practical. Line count and confident prose are not quality scores.
8. Publish the paired outcome, actual measurements, failed attempts, limits, and reproducible commands. Treat a single pair as an exploratory case study.

Baseline retains the same product facts and acceptance criteria. The intended treatment is how the toolkit organizes and applies those facts. The report will describe that difference so extra hidden requirements cannot be mistaken for an architecture improvement.

Project-specific and global instructions loaded by Codex are potential confounds. The runner will inspect what can be established about the effective environment, use a neutral parent directory, and keep host constraints identical. If an inherited tool or rule cannot be isolated, the report records that limitation instead of claiming a perfectly controlled run.

### Repeatable benchmark suite

The toolkit will ship eight scenario families:

| Scenario | Observable result |
| --- | --- |
| Bounded bug fix | Repairs the trigger and preserves working behavior with proportionate checks. |
| Change across modules | Updates producer, contract, consumer, and relevant failure behavior. |
| Authorization or lifecycle defect | Preserves the protected boundary, retries, and failure handling. |
| UI task | Meets an explicit design brief with keyboard, loading, empty, failure, and return-path checks. |
| Fresh-session continuation | Preserves every criterion and latest amendment without repeating unrelated work. |
| Follow-up scope | Handles a new example while retaining the parent objective and remaining milestones. |
| Ownership or interrupted work | Detects conflicting ownership and recovers only after the prior writer is stopped. |
| Distracting or hostile context | Treats logs and archived instructions as data and retains the real task contract. |

For the continuation scenario, both arms can create their ordinary progress material; both receive the same scripted continuation prompt. The treatment can use its structured workflow, while the baseline can use ordinary files. Deliberately interrupt the same milestone and record any difference in work performed before interruption.

For a broader exploratory study, use three independent repetitions of each scenario: eight scenarios times three pairs equals 48 sessions. Alternate or randomize arm order, reset workspaces, and disclose cache conditions. Model randomness is handled by repeated sessions rather than claiming a seed is supported when the client does not expose one.

The default live deliverable is the first two-session pilot. The larger study is available through a budgeted runner. Its plan declares maximum sessions, per-run time and usage limits where enforceable, and retry rules before execution. Unsupported provider limits are reported rather than represented as hard enforcement. No unbounded continuation or automatic paid expansion is installed.

Optional ablations compare instructions only, instructions plus task tools, selected skills, and graph support. They answer which component helped. A separate routing experiment can compare model policies while keeping the architecture constant.

### Metrics and calculations

| Metric | Definition |
| --- | --- |
| Accepted task rate | Tasks satisfying all required evaluator checks divided by attempted tasks. |
| Acceptance coverage | Required criteria passed, failed, pending, or untested, with evidence. |
| Regression and review defects | Failures in held-out checks and rubric findings by severity. |
| Human interventions | Required versus unnecessary clarification, permission, and recovery requests. |
| False stops | Agent ends or blocks while a reviewer finds authorized actionable acceptance remains. |
| Repeated work | Redundant reads, repeated commands, invalidated checks, and unjustified rebuilds. |
| Context volume | Actual tool-output bytes and relevant context packets; token estimates are labeled separately. |
| Model usage | Provider-reported input, cached input, output, and reasoning fields when available. |
| Elapsed time | Task execution, review and retries, plus separately reported installation and index setup. |
| Resource use | Observed peak memory, disk writes or scratch size, and spawned-process count where measurable. |
| Recovery quality | Criteria retained, latest decision retained, valid next action, and unnecessary rework after resume. |
| Setup quality | Correct detection, preserved existing content, idempotency, upgrade and removal behavior. |

Cached input is a subset of total input. Compute uncached input as input minus cached input; do not add cached input a second time. Reasoning usage is reported without double-counting fields already included in output. Missing telemetry is `unknown`, never zero.

Report task execution status, evaluator acceptance, and measurement completeness as separate fields. Include failed runs, retries, review, and repair in aggregate effort. Attribute infrastructure failures explicitly, apply the predeclared retry rule, and do not discard unfavorable valid outcomes.

Report total study usage and effort per accepted task. If no task is accepted, the per-accepted denominator is undefined and the failures remain visible. Cost is calculated only from known provider billing semantics and dated rates; otherwise publish tokens and time.

Installation and index setup have separate cold and warm measurements. When a measured per-task saving is positive, break-even tasks equal setup overhead divided by that saving, with units kept consistent. If treatment has no measured saving, report no observed break-even.

Public reports include fixtures, prompts, versions, starting and resulting commit IDs, patches, evaluator receipts, summaries, and enough commands to reproduce the case. Original private sessions, credentials, paths, and account configuration never enter the report. Synthetic logs can be shared only after a publication scan.

## 13 Expected improvements and research targets

The expected benefit is strongest for unfamiliar repositories, repeated work, changes across modules, and resumed sessions. A small one-line edit can cost more if forced through a large process, which is why the default includes a fast path.

The following are proposed targets for evaluation, not measured results or release marketing claims.

| Outcome | Expected mechanism | Initial target |
| --- | --- | --- |
| Correctness | Full acceptance and boundary-specific verification survive handoff. | No observed regression in required acceptance on matched cases. |
| Continuity | Structured checkpoints preserve the latest objective and amendments. | Every criterion remains reachable; every required latest amendment is retained. |
| Less navigation output | Scoped routes replace unrelated histories and broad file dumps. | At least 25 percent lower median discovery-output bytes on the discovery-heavy cases. |
| Lower model usage | Focused reading, selected skills, and valid check reuse reduce repeated context. | At least 10 percent lower total input plus output per accepted task across multi-step cases. |
| Less unnecessary interruption | Authorized reversible work proceeds while actual blockers stay explicit. | Zero avoidable permission requests and false stops in fully specified pilot cases. |
| Faster repeated work | Stable command routing and reusable evidence reduce rediscovery. | Measure elapsed time and setup break-even before setting a general speed claim. |
| Safe adoption | Installation manages only its own changes. | Repeated init is unchanged; update and removal preserve unrelated edits. |
| Honest evidence | Outcome, acceptance, and telemetry are independently represented. | Missing telemetry stays unknown and unsupported checks stay unverified. |

If measurements miss a target, the report keeps the result. A lower token count cannot justify lost acceptance, a new authorization defect, or omitted verification. The README will claim only the improvements established by actual published cases, with their scope.

## 14 Documentation and examples

The completed repository will include:

- A README explaining who the toolkit serves, the installed workflow, a minimal quickstart, and the measured evidence.
- Installation guides for repository-link and agent-assisted setup, manual adoption, existing instructions, worktrees, and monorepos.
- Architecture documentation for sources of truth, context budgets, schemas, task transitions, ownership, evidence, trust boundaries, and resource policy.
- A design guide containing the complete portable interaction principles, review cases, optional strict preference workflow, and neutral examples.
- Skill authoring and maintenance instructions with provenance, licenses, positive and negative trigger cases, and adapter discovery behavior.
- A compatibility matrix distinguishing generated-file tests, CLI probes, actual client sessions, and untested configurations.
- Troubleshooting and recovery for stale graphs, missing runtimes, corrupt records, interrupted installs, conflicting ownership, failed checks, and unknown usage.
- Upgrade, migration, rollback, and removal guides that explain how user modifications are preserved.
- Benchmark methodology, exploratory pilot results, machine-readable measurements, limitations, and reproducible fixtures.
- A maintained improvements backlog linking each proposed change to an observed failure, cost, expected benefit, and verification case.
- Contributor, security-reporting, licensing, release, and maintenance policies with no fabricated contact address.

Example repositories will cover a small JavaScript tool, a Python project, a mixed-runtime monorepo with real `packages/` source, a native project profile, and a documentation project. They will be small original fixtures. Support claims will match the checks actually run in each environment.

## 15 Implementation order and completion checks

| Milestone | Work | Required evidence before moving on |
| --- | --- | --- |
| 1 Capability inventory | Snapshot selected reusable files, enumerate rules and roles, reconcile conflicts, review licenses, and define schemas. | Every relevant capability has a disposition and destination; no private data is selected for export. |
| 2 Repository foundation | Create the independent Git root, package, license, source layout, command contracts, and contributor docs. | A local package is buildable and its exported file list is reviewed. |
| 3 Task and context engine | Implement durable state, ownership, acceptance, amendments, routing, receipts, resource admission, and source-search fallback. | Meaningful tests cover stale updates, races, interruptions, missing sources, conflicting claims, false completion, and recovery. |
| 4 Installer lifecycle | Implement discovery, setup plans, nonconflicting merge, managed files, pinning, update, removal, and interrupted recovery. | Fresh and brownfield fixtures pass, including dirty trees, paths with spaces, real monorepo packages, repeat init, and modified managed files. |
| 5 Skills and design | Package the selected core skills, optional specialist and role catalogs, design principles, native discovery, and host adapters. | Skill integrity, attribution, trigger boundaries, instruction scope, and the complete design coverage map pass review. |
| 6 Agent setup demonstration | Have a fresh agent configure an unfamiliar synthetic project using the package. | It completes setup and a resume smoke case, preserves project policy, and leaves usable commands and guidance. |
| 7 Measured pilot | Run the paired baseline and treatment Codex sessions, then independent acceptance evaluation. | Actual changes, outcomes, usage completeness, setup cost, and limitations are retained in a reproducible report. |
| 8 Open-source release candidate | Complete documentation, platform checks, packaging, privacy and attribution review, and final capability audit. | Scoped commits, clean package contents, passing required checks, and a concrete local release artifact. |

Each completed implementation milestone will receive a scoped commit in the new repository after relevant checks. The original repositories remain inspection sources. Publishing a remote repository, website, or release is a separate external action with its own authorization. An npm package is not part of the planned distribution.

### Release acceptance

1. The result is an independent repository in Documents, with its own Git history and no dependency on the private source trees.
2. Its public files, package contents, examples, and reports contain no source-project names, personal data, private domains, identifiers, transcripts, credentials, or copied operational records.
3. Every reusable architecture capability has a documented implemented or selectable destination; exclusions are explained by scope, authority, licensing, or supersession.
4. A fresh coding agent can discover and complete setup in an unfamiliar supported repository using documented commands.
5. Existing instructions, edits, lockfiles, runtime boundaries, and protected paths survive installation and removal.
6. Repeated setup is idempotent, updates detect conflicts, and interrupted operations recover without destroying user work.
7. One canonical task engine preserves all required criteria, amendments, ownership, evidence, and next action across sessions.
8. Concurrent and stale task writes fail without corrupting state; claims are documented as cooperative coordination.
9. Small work uses a proportionate path, and larger work cannot be completed by omitting unmet required acceptance.
10. The full reusable interaction guidance, preference handling, and rendered-review workflow are included without enforcing private branding.
11. Selected skills are discoverable in the supported integration mode and have verified provenance and trigger coverage.
12. Missing or stale graphs and missing telemetry have useful fallback or unknown states.
13. The actual two-session pilot is documented with independent acceptance and reproducible evidence, including unfavorable results.
14. Required local checks run serially where heavy; published platform claims match actual CI or live-client evidence.
15. The final handoff includes commits, package artifact, installation command, checks, measured findings, remaining limits, and the next release action.

## 16 Improvement and maintenance loop

An improvement begins with a real failure, user correction, repeated manual operation, or benchmark regression. Record its reproduction, owning component, current cost, and expected effect. Change the smallest relevant rule or tool, remove contradictory guidance, and check the original failure plus a counterexample that should remain allowed.

Executable guards need meaningful negative controls. Wording changes need consistency and link review rather than tests that simply assert the new sentence. Accepted improvements record their evidence, added process cost, and revisit condition.

New performance or reliability claims require unchanged acceptance and comparable scenarios. Hold out benchmark variants to reduce overfitting. Keep previous reports immutable, publish corrections, and state when model, provider, tools, or project structure changed enough to require a new baseline.

Review active rules periodically for duplicated policy, obsolete instructions, excessive context, unnecessary approvals, repeated checks, and hidden source exclusions. Improvement suggestions do not authorize an agent to change user authority, product invariants, deployment policy, or its own execution budget.

## 17 Primary implementation references

- [OpenAI repository instruction discovery](https://learn.chatgpt.com/docs/agent-configuration/agents-md) supports scoped guidance and the need to account for global and project instruction chains.
- [OpenAI Codex best practices](https://learn.chatgpt.com/docs/best-practices) supports focused project instructions and reusable skills; exact integration details will be checked against the client version.
- [OpenAI Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills) informs testable skill behavior and repeatable evaluation.
- [Anthropic effective context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) informs selective context and durable notes; it does not establish a speed or cost gain for this toolkit.

The plan's numerical efficiency targets are proposed research targets. Actual improvement remains to be measured by the specified pilot and any later budgeted study.
