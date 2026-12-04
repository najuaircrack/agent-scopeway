# Matched room-booking benchmark

## Frozen protocol

Run `room-booking-agentrouter-20261204` compares two fresh, serial Codex sessions. Baseline is ordinary Codex with the same user request and starting repository. Treatment has Scopeway installed before the timer starts. Both arms use the existing AgentRouter profile, `gpt-6.1-sol`, high reasoning effort, and a 720-second deadline. Baseline runs first. There are two planned sessions and no retries. If the timed-out process cannot be confirmed stopped, leave the second arm unobserved.

Both agents receive the same prompt and [booking contract](../../bench/fixtures/room-booking/README.md). Only treatment gets the pinned Scopeway installation. The starter test passes while independent grading rejects the buggy implementation. The frozen evaluator checks 22 behaviors in six families and validates 13 selected semantic faults against a separate correct reference. These materials stay out of both agent workspaces. No delivered implementation or test is repaired before grading.

## Reporting

- Report the normal project test command and independent required behavior separately. Show each family, critical failures, and incomplete evaluation.
- Test each unchanged delivered suite against its own code, the shared reference, and the original defect. Require executable passing controls and an actual assertion on the original. Score only conclusive fault outcomes against the predeclared variants. Keep unscored variants visible and omit the aggregate when the controls or variant observations are incomplete.
- Record actual model execution status, agent elapsed time, grading time, and setup time separately. Count command calls and failed command calls from recorded events. Report input, cached input, uncached input, and output separately. Report input plus output without double-counting cached usage. Calculate deltas only for observed comparable values. No price assumption is used.
- Review both patches and identify observed use of Scopeway. Report findings about the implementation and tests with concrete examples. This one baseline-first pair supports conclusions about this task and leaves order effects and wider performance unresolved.

The frozen protocol is committed before execution. A separate measured report will retain both attempts and link their evidence.
