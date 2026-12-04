# Durable task workflow

Small work completed in one session can use the scoped diff and relevant checks. Use a task record for interrupted work, shared ownership, dependencies or substantial acceptance. One record under `docs/agent/tasks/` owns the current contract, evidence, amendments and next action. The current user request and host policy remain authoritative.

The task API exports `listTasks(root, options)`, `getTask(root, id)`, `resumeTask(root, id, { full })` and `mutateTask(root, action, id, payload, { actor, expect })`. Lists return validated records. A compact resume includes every criterion ID, status, required flag, parent objective, milestone, latest amendment and next action. Read full resume before implementing; compact output does not include all outcome descriptions or evidence. An explicit list limit refuses oversized output rather than silently dropping records.

## Local journal privacy

Task journals contain local authorization references, decisions and evidence. Keep them out of public contributions. Installation and upgrade add `/docs/agent/tasks/` to the managed `.gitignore` block alongside `.work/`. Existing tracked files stay tracked even after an ignore rule is added. Before publishing, inspect `git ls-files -- docs/agent/tasks/`; if it lists local journals, review their contents and remove them from the index with `git rm --cached -- <exact-file>` while preserving the local files. Review the resulting diff before committing.

Removing a file from the current tree does not erase earlier commits. If a journal was already pushed, treat its historical exposure separately: identify affected refs, preserve a private recovery copy, and obtain authorization for any shared-history rewrite. Do not copy sensitive values into a public scan result or cleanup report.

## Contract and ownership

A start spec requires a title, authorization reference and at least one required criterion with a stable ID and complete outcome. It can declare objective, scope, parent objective and task, current milestone, release order, next parent milestone, exact file or directory claims, shared resource names and dependencies. Directory claims end in `/`; general globs are rejected. First-party packages remain ordinary source. `owns: []` supports read-only work.

Start uses expected revision zero and creates `planned` revision one. Every mutation requires the current numeric expected revision. Actors are cooperative labels, not authenticated identities. A single local coordinator lock serializes mutations and cross-task claim checks. File-backed coordination does not protect against a malicious local writer or coordinate separate clones or machines.

`claim` moves a planned, handed-off or blocked task into `active`, after dependencies are done and overlapping claims and resources are clear. Active and review states retain ownership. A paused task requires `userResume: true` and the actual user authorization reference to be claimed. Claiming never invents a new next action or discards acceptance. The integrator should inspect current Git diffs as well as these declarations; undeclared edits cannot be discovered from claims alone.

Protected references are rejected before content is read. This includes configured protected paths and credential-related locations such as `.git`, secret directories and environment files. Task records and coordinator locks are managed by the engine rather than claimed as ordinary changed files. Safe documentation and task-owned `.work/` evidence remain usable. Linked paths are not followed.

## Work and evidence

`note` requires a concise summary and executable next action. An optional checkpoint contains short objective, decision and blocker text plus exact file references. The engine stamps its revision and acceptance identity. Optional observations contain `caseId`, a supported metric, a nonnegative numeric value or unknown `null`, a source label, an evidence description and an optional exact evidence reference. Corrections append observations; old values remain visible. Source labels do not authenticate a measurement.

`submit` requires a summary, exact changed files, a status and evidence for every criterion, checks, review and next action. Criterion reports cannot change outcome descriptions. Statuses include passed, unmet, failed, pending, untested and abandoned. A nonpassing check associated with a criterion makes a reported pass unmet while preserving the original reported status in the submission. Every nonpassing check prevents completion, including an unassociated failure. An empty check list is appropriate only when the recorded manual review actually suffices for the change.

Each check records an inert command description, repository-relative working directory, observed exit code or `null`, outcome and optional criterion IDs, input files and evidence reference. A passed check requires exit code zero. A missing or interrupted check remains distinct from a passed check. Recording a command never executes it; command execution belongs to the understood registered runner.

The engine snapshots exact changed files, including deletions, and declared evidence inputs. The project configuration is always an evidence input, including expected absence. Check-specific `inputFiles` join the input snapshot. Completion rejects changed inputs and requires a fresh submission after relevant checks. These snapshots detect ordinary listed-file drift. The owner must declare relevant transitive inputs and verify integration; the engine cannot infer all dependencies, authenticate receipts or establish runtime behavior from a hash.

Submission enters `review` without releasing ownership. The owner can repair failures and submit again from review. Each submission and the earlier evidence remain in immutable history entries. Parallel mode requires review by a different actor with method `independent` and explicit composed integration evidence. Those labels are review conventions, not cryptographic proof.

## Amend, stop and recover

`amend` requires an unfinished unclaimed task, the actual amendment authorization reference and a reason. It can update scope, milestones, claims, dependencies and criteria. Unchanged criterion IDs and outcomes retain current progress; new or changed outcomes become pending. Prior contracts and failed evidence remain in amendment history, including criteria removed by an authorized scope change. Amendment invalidates the current submission and preserves the next action unless explicitly changed. It cannot silently amend an active writer's contract.

`handoff` requires a reason, summary and next action after the writer stops. `block` additionally requires a concrete `blockerType`: `missing-input`, `ownership-conflict`, `host-refusal`, `execution-limit`, `missing-authority` or `external-dependency`. A failed strategy alone does not justify blocking. Both retain unfinished acceptance and release task claims. Independent authorized work can continue.

`pause` and `cancel` require `userRequested: true`, the actual authorization reference, a reason and next action. Neither marks unfinished criteria passed. A pause waits for an explicit user resume; cancellation is terminal. Completed and cancelled records are immutable. Corrections use a linked new task.

`recover` requires `ownerStopped: true`, a documented reason and next action after establishing that the prior task writer stopped. It moves interrupted active or review work to handoff and preserves history and criteria. Age or an actor label does not establish safety. A crashed command may also retain the coordinator lock: recover that lock only after the owning process is confirmed stopped, then recover the task separately. The lock helper refuses recovery while its recorded process may still be alive. Retain staged temporary output and diagnostics until their precise ownership and recovery purpose are resolved.

## Executed proof for explicit requirements

For new substantial behavior, UI or data work, preserve each exact requested outcome as a criterion. Bind its verification to registered command IDs and the actual source, test, profile and dataset files. For example:

```json
{
  "id": "Seats",
  "outcome": "The measured occupied share and exact seat counts match the selected source; unknown remains unknown.",
  "proof": {
    "commands": ["check:room"],
    "inputs": ["site/main.js", "data/rooms.json", "checks/room.mjs"]
  }
}
```

Once a task has any proof binding, every required criterion needs one. An easy bound criterion cannot excuse an omitted required instruction. The named command must already be registered before execution, with its complete exact input set including `.scopeway/config.json`. The runner records input identities before and after; a command that changes those inputs does not supply stable proof.

Run the actual verifier with `node tools/scopeway.mjs run check:room`. Attach the returned `receipt` path to a submission check whose `criteria` include `Seats`. The check's free-text `command`, `outcome` or `evidenceRef` cannot substitute for its real receipt. The engine verifies the named command, actual exit state, registry, complete declared inputs and current source/test/data/config identities. Failed, unrelated, malformed, missing or stale proof downgrades a passing claim to unmet. It rechecks proof at completion without executing saved commands.

`node tools/scopeway.mjs task verify TASK_ID` is a read-only inspection of the exact instructions, bindings and gaps. Resume and routing preserve the bindings. An unrelated amendment retains them; changing a binding resets its previous acceptance. Explicit removal additionally requires `allowProofRemoval: true` and the authorizing amendment reason, leaving prior and current contracts in history. Completed task records remain immutable. After a later source change, a fresh proof inspection can report stale evidence; use a linked follow-up task for the new work.

The [unfamiliar reading-room example](../../examples/instruction-conformance/README.md) exercises real continuous and fallback corners, a data-bound SVG ring, unknown states and keyboard behavior, then proves that a prose-only completion is refused. Its verifier rejects deliberately faulty temporary browser states as well as accepting correct states.

Bindings make Scopeway's completion transition enforceable; they do not authenticate a local writer or prove an arbitrary weak test checks the user's intent. Include meaningful fault controls and source review. Legacy records without bindings remain compatible, and `task verify` explicitly reports that their required execution coverage is unbound. Small wording changes still use the ordinary diff and affected checks.

## Completion and limits

`complete` requires the current owner's review submission, all required criteria passed, no nonpassing checks, current changed-file and evidence-input snapshots, completed dependencies and the applicable review. Optional unmet criteria remain visible. Missing required device, service or live evidence keeps its criterion unfinished; local compilation cannot replace it. The task store preserves acceptance rather than truncating it when a configured size limit is reached.

Task writes stage a file, flush it and replace the record atomically using the shared filesystem contract. A failed validation changes no task bytes. An interrupted publication retains the prior valid record and recovery material. This provides local ordinary-process recovery; filesystem-specific rename and power-loss durability guarantees still require platform evidence.

Run the affected task-engine checks with `node --test tests/tasks.test.mjs`. They exercise public API transitions, actual competing processes, crash before publication, stale revisions, ownership and resource collisions, evidence drift, amendment history, complete resume, unknown measurements and false completion attempts. These checks establish the specified tool behavior; they do not prove that an agent fulfilled a user's entire real-world request.
