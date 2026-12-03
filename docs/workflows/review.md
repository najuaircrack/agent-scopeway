# Change review workflow

Route the changed file/module through `node tools/scopeway.mjs route`, then inspect the actual diff, caller, public contract, applicable rules, current acceptance, and evidence. Do not review from a status paragraph alone.

Prioritize correctness and concrete failure behavior: producer/consumer agreement, authority, lifecycle, retry, cancellation, cleanup, data retention, accessibility, and regressions. Review a shared decision with an unfamiliar valid case. Prefer the owning module and existing public contract; ask what concrete consumer or failure justifies a new layer.

Check behavior through the normal entry point and an affected failure or empty state. Meaningful negative controls show that a guard could detect the rejected outcome. Retain failed, pending, and untested criteria. Reuse old evidence only when its relevant inputs and integration boundary remain current.

Readable working code is the implementation standard. Comments must not narrate obvious statements, describe unfinished branches, inflate apparent progress, or stand in for tests. Retain licenses, necessary directives, and concise non-obvious why; place substantial rationale in owning docs.

Report a finding with location, trigger, consequence, and useful verification. Complete authorized repairs and their checks. Respect the target repository's Git policy and preserve unrelated edits. A handoff records actual completion and limitations, not confidence or comment count.
