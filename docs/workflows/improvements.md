# Improving a workflow

Begin with a reproducible failure, recurring manual operation, user correction, or measured regression. Record the affected owner, current cost, expected benefit, and acceptance that must stay intact. Use `node tools/scopeway.mjs route` to load the relevant rules; keep the work in the existing task source reached through `node tools/scopeway.mjs resume`.

Change the smallest owning rule or tool. Remove conflicting guidance instead of accumulating exceptions. For a design correction, record where the defect occurred and a case where the old technique still helps. For a process correction, preserve a small reversible task that should stay quick.

Executable guards need meaningful failure and allowed counterexample checks. Wording changes need consistency and link review rather than assertions that repeat the sentence. Measure added overhead as well as expected savings. Do not change user authority, product invariants, host limits, or execution budgets as a side effect of improvement work.

Publish an efficiency claim only after comparable runs preserve acceptance. Include installation cost separately, failures, retries, review, total effort, and missing usage as unknown. A single favorable example or a popular skill is a hypothesis for further study. Record the result and revisit trigger, keeping prior reports immutable and correcting claims visibly.

## Product roadmap

| Priority | Proposed improvement | Evidence of value |
| --- | --- | --- |
| 1 | **Changed-file route.** Resolve a change set to scoped instructions, affected contracts and a short list of relevant checks. | An agent reaches the correct checks with fewer lookups on a multi-module change. Small edits stay on the direct path. |
| 2 | **Structured test receipts.** Import per-test outcomes from Node, pytest and JUnit-compatible runners. Bind the selected case to a current execution result. | A skipped, filtered, renamed or stale test cannot satisfy a bound criterion. |
| 3 | **Pull request evidence.** Surface verified acceptance and unresolved criteria in a compact CI summary. | Reviewers can reproduce a failure and see which conclusions depend on a device, browser or external environment. |
| 4 | **Matched benchmark suite.** Rotate arm order across unfamiliar tasks and record what toolkit guidance agents actually used. | Repeated delivered-behavior and fault-detection results support conclusions across more than one task. |

Review these priorities against actual delivered outcomes and the cost of additional context. Keep synthetic checks, live-agent evidence and visual judgment separate. [Benchmark evidence](../benchmarks/README.md)
