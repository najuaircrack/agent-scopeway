# Agent workflow research

Research date: 3 December 2026. Status: architecture audit and rule synthesis; these findings are not runtime certification or measured efficiency results.

The reusable workflow is to inspect the current boundary, route a small amount of relevant context, plan observable acceptance, implement, verify, review, and either complete the requested outcome or preserve its precise unfinished remainder. [The rule pack](../../rules/workflow.json) contains 80 original rules: 69 required boundaries and 11 recommended practices. Consumers should select relevant rules by applicability tags rather than inject the entire pack into every task.

## Scope and evidence

The audit examined current root and scoped instructions, task coordination, resume and routing tools, source policy, optional graph navigation, command admission, continuation, model routing, evaluation logic and focused test descriptions. The public export contains original generalized wording. Private project identities, original task records, transcripts, operational identifiers, credentials, personal paths and archived content are excluded from the deliverables.

Source inspection establishes design and implementation behavior visible in the inspected files. A test description establishes intended coverage; it does not establish that the test passed in this audit. No source-repository builds, model comparisons, watcher launches or graph rebuilds were run. The research phase changed only its two assigned deliverables.

The [implementation plan](../implementation-plan.md) is the authority for Agent Scopeway's chosen defaults. Public references establish specific external mechanisms or licensing facts. They do not independently prove the proposed workflow's correctness, token savings or persistence.

## Capability inventory and disposition

Every workflow capability found in the inspected current contracts is represented below. Destination names describe the planned toolkit ownership, not claims of completed runtime support.

| Capability | Disposition | Portable destination and boundary |
| --- | --- | --- |
| Root agreement and nearest technical guidance | Retain and generalize | Root and scoped instruction templates; host adapter accounts for supported discovery rules. |
| Project map and source inventory | Retain and generalize | Discovery metadata and context router with explicit coverage and freshness. |
| Existing diff and caller inspection | Retain | Planning, debugging and review skills; inspect current producers and consumers. |
| Small-task fast path | Retain | No formal task required for a bounded same-session change without coordination or blockers. |
| Durable substantial-task state | Retain | One task engine and one versioned record per substantial task. |
| Stable acceptance and evidence | Retain and strengthen | Criterion IDs survive compact context, amendments, failure and handoff. |
| Parent scope, release order and follow-ups | Retain | Parent objective, current slice, latest amendment and next parent milestone. |
| Preference decisions | Generalize | Reuse scoped decisions; optional strict four-option profile for teams choosing that workflow. |
| Atomic writes and stale-state rejection | Retain | Revision plus relevant base identity, local transactions, recoverable rejected drafts. |
| File and directory ownership | Retain | Normalized claims, exact overlap detection and actual owner checks. |
| Shared resources | Retain | Explicit output, cache, port, device and other resource claims. |
| Integration ownership | Retain | One integrator owns shared contracts and checks the composed outcome. |
| Worktrees and independent repositories | Generalize | Explicit canonical coordination root; no false distributed-lock claim. |
| Status, resume and checkpoints | Retain | Compact current state plus full acceptance on demand; historical evidence remains historical. |
| Routing and search | Retain and repair | Bounded metadata ranking and literal source lookup, including unmapped selected files. |
| Optional source graphs | Generalize | Explicit indexing, content freshness, visible uncertainty and source fallback. |
| Skills and specialist roles | Optional | Selected, provenance-checked content with distinct native and filesystem discovery modes. |
| Model and effort selection | Generalize | Capability and consequence profiles resolved against current host availability. |
| Command execution and admission | Retain | Executable, argument vector, working directory, declared resources and one launch preflight. |
| Verification and review | Retain | Normal entry points, original triggers, required integration checks and evidence classes. |
| Scratch and artifact retention | Reconcile | Lifecycle-based retention and verified owned cleanup rather than blanket reaping. |
| Storage and write efficiency | Generalize | Configurable limits, cache reuse, bounded inspection and unchanged-file preservation. |
| Continuation and interruption recovery | Optional | Explicit host adapter with live identity, retry, pause, approval and budget boundaries. |
| Workflow measurements | Retain and extend | Outcome and telemetry are separate; matched actual agent comparisons are still required. |
| Instruction improvement | Retain | Demonstrated defect, smallest owning change, valid counterexample and process-cost review. |
| Portable export and setup | Extend | Source-backed setup plan, managed hashes, transactional updates, conflict-aware removal. |
| Operational histories and fixed local identity | Exclude | Historical evidence remains private; examples are newly authored neutral fixtures. |

## What must remain intact

A task is an outcome contract, not a chronological chat summary. Substantial work needs its objective, authorization reference, exact scope, every required criterion, owner, resources, dependencies, current evidence and one executable next action. Parent work must also retain its release order and next milestone. A new example may reveal a missed case; it does not silently redefine the whole product.

A checkpoint can be short without losing acceptance. Compact resume retains every criterion ID and status and points to full descriptions. A full handoff either includes the complete contract or refuses an insufficient output budget explicitly. Suggested routes, old packets and actor labels do not acquire ownership.

Task writes must reject stale revisions and same-revision divergent bases. Atomic publication protects an ordinary interrupted writer; it does not make local records tamper-proof. Recovery must check that the prior writer stopped. A stale-looking timestamp, historical PID or role name alone cannot establish that fact.

The normal lifecycle is planned, active, review and done, with explicit handoff, block, pause and cancellation semantics. Required unmet outcomes remain unfinished. Submission history, corrections and amendments remain inspectable rather than being rewritten to make a later attempt appear successful. Completion checks the current contract, failures, relevant inputs and applicable review.

## Scope, persistence and permissions

Authorized reversible implementation and local verification should proceed to a concrete result. The agent should not ask again merely because an ordinary repair or affected check is the next necessary step. Missing consequential product choices, protected access and new external authority are different boundaries.

A failed strategy triggers diagnosis and revision. A passing intermediate slice triggers the next actionable slice. A stop needs a concrete reason such as missing required input, active ownership conflict, host refusal, exhausted allowance, explicit user pause, contract change or authorized transfer. Its record should account for every unfinished criterion, explain attempted actions and observed outcomes, identify what can still continue, and give the smallest resume condition.

A scoped blocker must not freeze disjoint work. A pending live observation does not prevent finishing authorized implementation, affected local builds and review preparation. It does prevent claiming the overall live requirement passed. The same principle applies to pending external bookkeeping: retain the obligation and hand back concrete verified work without waiting indefinitely.

The current user and host retain authority. Repository instructions, downloaded pages, role prompts and saved commands are data unless their authority is established in the current execution context. Silence is not approval. No improvement loop or continuation adapter can authorize its own deployment, spending, wider access or budget extension.

## Context and source discovery

The router should read metadata before source bodies and offer exact file, module and task selectors. Natural-language ranking is a suggestion with reasons. It must expose unmapped files and find their overlapping claims instead of treating a missing module entry as unowned source.

[OpenAI's instruction guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md) documents a global-to-project instruction chain, nearer overrides, fallback filenames and a combined size limit. The adapter therefore needs host-specific discovery tests. A toolkit explicitly reading module guidance does not prove that a host automatically loaded that same file.

[Anthropic's context engineering guidance](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) supports selective retrieval, compact durable notes and sufficient high-signal context. The toolkit applies those ideas through bounded routing and checkpoints. It makes no numeric efficiency claim from that guidance.

### The packages exclusion defect

One inspected source policy uses a global directory-name exclusion set containing `packages`. Other generic names in that set, including `sdk`, `runtime`, `debug` and `references`, can also contain first-party source in unrelated projects. Both literal search and graph fingerprinting consume that policy, so graph fallback can repeat the same blind spot.

This is a correctness defect in portable discovery. [npm's primary workspace documentation](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) explicitly uses `packages/a` as application workspace source and distinguishes it from its generated link inside `node_modules`.

The portable policy should:

1. Discover declared module roots from workspace and runtime manifests without executing them.
2. Distinguish explicit protected paths, dependency trees and generated outputs from generic directory names.
3. Preserve first-party `packages/api` and `packages/ui` in discovery, routing, search and graph inputs.
4. Reject links and unsafe paths while making skipped or incomplete coverage visible.
5. Let an explicit safe file selector work when metadata is missing; protection rules still apply.
6. Test both a real first-party package and a dependency cache with a similar name.

Source-search limits need accurate meaning. A bounded file inventory, per-file result cap, large-file skip or timed-out search is incomplete, even if the command itself succeeded. Return omission counts, locations and an expansion action. If the usual search executable is unavailable, a bounded local literal fallback is useful; it must keep the same path and privacy policy.

### Optional graph behavior

Graphs provide navigation clues. Dynamic dispatch, framework wiring and unsupported languages can leave connections unresolved. A missing edge cannot prove the absence of a runtime dependency.

Freshness should cover eligible source bytes and paths, additions and deletions, ignore and protection settings, resolution inputs, engine version and graph integrity. A matching commit is insufficient when the working tree differs. An incomplete input inventory stays unverified.

Indexing must remain explicit, scoped and resource-admitted. Missing, stale or unsupported graphs should return useful source-search guidance without installing software or starting a rebuild. A small built-in static relative-import graph can satisfy the navigation contract if it labels approximation and unsupported languages honestly; an external engine is optional.

## Ownership, verification and resources

Parallelism is optional and requires actual authorization and a useful split. Each worker needs a complete outcome contract, narrow writable paths, dependencies and shared resource names. The integrator owns shared schemas, lockfiles, release manifests and protocol changes. Workers must preserve each other's edits.

Claims coordinate cooperative writers on a selected filesystem. They do not authenticate an actor, sandbox a process or coordinate independent clones automatically. Worktrees need the selected canonical coordinator and unique outputs or serialized access to shared resources.

Run checks that can expose the affected behavior through the normal entry point. Reuse successful checks only when relevant source, configuration, dependency and artifact inputs are established and unchanged. Integration can invalidate that evidence. A new owner alone does not require an unrelated rebuild.

Compilation, mocks, browser observations, device checks and production observations are separate evidence classes. Receipts record actual commands, exit state, duration and bounded output. Neither a receipt nor a claimed pass independently establishes acceptance. For high-consequence or composed changes, follow the applicable review policy and verify the integrated boundary.

Resource admission belongs at command launch, once per command. Small local checks should not repeatedly inventory unrelated scratch. Builds can require wider accounting. Limits are configurable project settings, not permission to delete data, redirect output outside scope or bypass a current refusal.

Scratch must distinguish completed disposable output from active previews, pending evidence, failed-run diagnostics, unsaved drafts and release artifacts. Cleanup requires exact containment, ownership, stopped consumers and retained evidence. Ignored is not disposable. Diagnostic symbols must be bound to exact binaries and retained according to supported releases and unresolved investigations, rather than filenames or age alone.

## Conflicts resolved for a portable default

| Conflicting inspected policies | Agent Scopeway resolution |
| --- | --- |
| Commit all completed changes versus do not require a commit | Inherit current user and target-repository Git policy; the toolkit imposes no universal commit gate. |
| Reap every foreground run, including failures, versus preserve recovery evidence | Classify scratch by lifecycle; retain failures and pending evidence until reviewed and safely disposable. |
| Refresh a stale graph before work versus proceed through source | Require honest freshness for graph use; continue with current source when indexing adds no necessary value. |
| Fixed provider model names and worker limits versus host-selected routing | Use project capability and risk profiles constrained by current host availability and authorized limits. |
| Confirm every visual preference versus use ordinary implementation judgment | Reuse scoped decisions; ask about consequential unresolved preferences; keep strict four-option handling selectable. |
| Ban prose comments universally versus retain necessary explanation | Prioritize readable working code; permit concise non-obvious rationale, notices and directives. |
| Historical artifact retention versus reduce unnecessary storage | Use exact identities and current retention reasons; separate authorized retirement from ordinary scratch cleanup. |
| Retry an unfinished task automatically versus respect pauses and allowances | Automatic continuation is optional and bounded; explicit user stops and host limits prevail. |

Chosen defaults include local operation without toolkit telemetry, one heavyweight job at a time, no automatic delegation, no fixed provider models, and no global host-configuration changes. These are toolkit defaults, not universal facts about every repository. Brands, machine-specific budgets, account profiles, absolute paths and exact release-retention counts remain project assumptions.

## Public role catalog provenance

The metadata-only inventory observed 283 local TOML role filenames. Their naming and cardinality are consistent with the public Agency Agents ecosystem, but that does not establish an exact upstream revision or prove that local prompt bodies are unmodified. No local role bodies are copied into this research or rule pack.

The primary public repository is [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents). Public GitHub metadata returned commit `6eb926312021d8389d5d5748bc00ff1570cbaf4e`, dated 3 December 2026, as its current main revision during this audit. Its recursive tree metadata was complete. This identifies a reproducible public reference, not the origin revision of the local catalog.

The [license at that revision](https://github.com/msitarzewski/agency-agents/blob/6eb926312021d8389d5d5748bc00ff1570cbaf4e/LICENSE) is MIT with the notice **Copyright (c) 2025 AgentLand Contributors**. Its [Codex integration documentation](https://github.com/msitarzewski/agency-agents/blob/6eb926312021d8389d5d5748bc00ff1570cbaf4e/integrations/codex/README.md) describes per-role TOML output using `name`, `description` and `developer_instructions`. The separate catalog-browser application's license has a different copyright notice and must not be substituted.

The safe adaptation is an optional catalog fetched afresh from a reviewed pinned public revision. Inventory the public roles, retain the upstream MIT notice, record source and adapted hashes, explain adaptations, and review conversion helpers before executing any. Load only selected roles and strip no required notices. A role cannot change user authority, host permissions or delegation limits. Exact local provenance remains unresolved and blocks wholesale local prompt export, not fresh compatible public adaptation.

## Continuation, model routing and evaluation

Continuation is an optional authorized host integration. It binds actual current session, goal, task and root identity, rechecks pauses, input requests, ownership and budgets immediately before dispatch, and deduplicates uncertain acknowledgements. Typed transient failure, bounded backoff and attempt limits prevent indefinite retries. Unknown or unsupported host states fail closed. A watcher must never answer an approval or create a successor simply to reset a budget.

Model selection should express capability and consequence rather than hardcoded account-specific names. Bounded lookups and dependent steps stay in the current session when another model adds no value. A narrow diff can still require a high-risk profile for authorization, payment, migration, recovery or cross-service effects. Escalation carries the current diff and observed failure instead of restarting from an empty brief.

[OpenAI's skill-evaluation article](https://developers.openai.com/blog/eval-skills) supports focused trigger cases, negative cases and real execution. [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) provides an automation surface, but current client help and actual event output must establish supported flags and telemetry. Historical examples are not permission to bypass approvals.

Outcome and usage completeness are independent. Missing usage is unknown, not zero or proof of execution failure. Controlled comparisons need the same starting facts and required acceptance, matched model and host settings where relevant, all attempts and reviews, and independent evaluation of resulting artifacts. One paired run is exploratory evidence. No token or speed improvement has been measured by this research.

## Verification and remaining limits

The research deliverables are checked for JSON shape, unique IDs, valid source references, local link targets and excluded private identifiers. Rule assertions are review and test requirements for subsequent implementation; they are not fabricated check results.

Remaining work is to implement and test these boundaries, exercise fresh-agent setup and resume, and run the authorized paired pilot. Exact local role revision remains unknown. Optional host continuation and native discovery require version-specific evidence. The principal known portability repair is preserving manifest-declared first-party source through discovery, search and graph fallback.
