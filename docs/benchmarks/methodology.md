# Benchmark method

Scopeway compares agents completing the same task from the same source state. Baseline receives ordinary project files and documented facts. Treatment receives those facts plus the configured toolkit. The task prompt, model, effort, host policy, tools, checks and run budget remain matched. Fresh independent Git roots and ephemeral CLI sessions prevent chat reuse; global client settings can remain a confound and must be disclosed.

Eight original offline scenario families cover a focused bug, a cross-module contract, authorization, UI markup, fresh-session continuation, follow-up scope, ownership recovery and hostile historical text. Each has passing public smoke coverage and withheld regressions outside the agent workspace. Fixture tests prove the evaluator rejects original defects and accepts complete independent repairs. They do not establish better model behavior.

Run `node bin/scopeway.mjs bench plan --scenario bug-fix` for a two-session plan. Add an explicit supported model and `bench run --scenario bug-fix --model <model> --live --max-sessions 2` to execute. Larger studies require an explicit larger allowance. The runner performs one pair at a time; scripted fresh-session follow-ups count as additional sessions in the plan. It never uses an approval-bypass flag.

The harness prepares both independent test folders from identical initial project files and completes the treatment installation before either measured session starts. It records this preparation boundary in the manifest. Only then does it start the agent timers. Folder creation, fixture copying, Git initialization, installation and other setup are excluded from the compared task effort. Installation duration can be retained as separate diagnostic metadata.

The harness freezes prompts and fixture hashes, records candidate runtime identities, writes process events and usage, evaluates held-out behavior, and retains patches and final answers. Failed executions, failed acceptance and missing usage are different fields. Retries remain separate attributable attempts rather than disappearing from totals. No arbitrary retry loop is installed.

For repeated studies alternate pair order, use independent workspaces, disclose cache and service-latency conditions, and include every valid unfavorable result. A single pair is an exploratory case study. Hold out variants so instruction changes do not merely overfit the public fixtures.

## Measurements

Acceptance rate uses independently graded required behavior. Token effort sums provider-reported input plus output across all attempts, review and repair. Cached input is reported separately but never added twice. Reasoning usage is shown only if present and is not added when already part of output. Unknown usage stays unknown. Cost requires dated known provider billing semantics; token counts alone do not establish a bill.

Report agent elapsed time, independent grading time and their sum separately. Installation and preparation never enter that comparison. Divide task effort by accepted tasks only when that denominator is nonzero. Setup cost can support a separately labeled adoption calculation when a repeated-task saving is observed; it does not change the task result.

Human interventions, false stops, redundant checks and unnecessary reads require explicit event review. Missing annotations are unknown. Tool-output bytes are observable volume, not a substitute for relevance. Comment count, code line count and confidence of the final answer are not quality scores.

UI fixture grading covers static generated markup. Real rendering, responsive behavior, focus, assistive technology and visual hierarchy require separate observed checks. Supplied liveness and synthetic importer continuation do not prove device behavior or an automatic host recovery service.

Public reports retain synthetic prompts, criteria, identities, patches, evaluator receipts and summarized events after a privacy scan. Exact local paths and account configuration stay out of distributable reports. Raw scratch remains local for reproduction and review.
