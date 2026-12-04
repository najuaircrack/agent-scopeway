# Benchmark evidence

Scopeway compares what plain Codex and Codex with Scopeway deliver on the same task. The reports track required behavior, regression coverage, session completion, elapsed time, and token usage. The studies below use frozen fixtures and toolkit snapshots. [Benchmark methodology](methodology.md)

## Observed matched sessions

Scores and measurements are ordered plain Codex, then Codex with Scopeway.

| Task | Required behavior | Session and resource observations |
| --- | --- | --- |
| Pagination fix, original and prepared pilots | Both arms passed 3/3 groups in each pair. | All sessions completed. Scopeway used 100.05% more reported tokens and 39.40% more agent-plus-grading time in the original pair, then 67.91% more tokens and 75.50% more time in the prepared pair. The original runner prepared each arm immediately before it ran. [Pilot reports](pilot.md) |
| JavaScript money-contract change | Both delivered implementations passed 3/3 groups in the completed pair. | Two earlier pairs were refused by the provider before coding. In the completed AgentRouter pair, Scopeway used 31.33% fewer reported tokens and 52.29% more agent-plus-primary-grading time. Uncached input increased 8.54%. [Contract-change report](general-purpose.md#observed-agentrouter-result) |
| Python inventory importer | Both arms passed 42/42 preregistered cases, including all 16 critical checks. | Both sessions completed. Agent time was 674.0 s and 779.8 s, with 595,432 and 1,197,559 reported tokens. Both delivered suites failed the frozen common-reference control, leaving preregistered regression sensitivity unscored. [Importer report](quality.md#observed-python-result) |
| Room-booking batch | Both saved deliveries passed 22/22 cases with zero critical failures. | Plain Codex saved working code and timed out. Scopeway completed. The timeout and missing baseline usage leave completion-speed and token differences unscored. [Booking protocol](room-booking.md) · [Booking results](room-booking-results.md) |

These pairs used synthetic tasks and particular toolkit snapshots. Each reported pair ran baseline first. Model variability, provider latency, cache state, and global client configuration limit what can be inferred about the toolkit’s effect. Reported input-plus-output counts include cached input once. A billing comparison would require the provider’s billing rules. [Measurement rules](methodology.md#measurements)

## Offline controls and demonstrations

- **Regression replays.** The prepared pagination suites detected 24/25 and 18/25 selected faults. The JavaScript contract suites detected 15/15 and 10/15. Both audits were post-hoc. The Python suites passed a corrected reference after the frozen reference’s defects were found. Under the later strict replay rules, each had 18 confirmed detections and one unscored variant. [Pagination audit](pilot.md#quality-assessment) · [Contract and importer audits](quality.md)
- **Booking coverage.** The original suites detected 12 and 10 of the 12 faults with determinate results in both arms. Scopeway’s delivered suite missed the valid midnight endpoint and the conflict introduced by an earlier accepted booking in the same batch. Human-authored follow-up checks passed the correct reference and distinguished both faults. The original deliveries and scores are preserved. [Original fault results](room-booking-results.md#what-the-deliveries-show) · [Coverage replay](coverage-replay.md)
- **Dependency planner.** `dependency-plan` is a JavaScript fixture for dependency order, ordered rejections and rollback, cycle detection, and input preservation. The offline checks verify that the starter passes its smoke test, the 15 independent cases accept the reference, and each of 10 semantic faults fails a case in its own family. The fixture awaits its first matched model run. [Scenario contract](../../bench/fixtures/dependency-plan/README.md) · [Evaluator and fault definitions](../../bench/quality/dependency-plan.mjs)
- **Local demonstrations.** The setup exercise records installation, preservation of project inputs, and command execution in an unfamiliar fixture. The reading-room demonstration records proof-bound completion and browser checks for a human-authored example. These observations support those local workflows. [Setup demonstration](setup-demonstration.md) · [Instruction conformance](conformance.md)

## Planned comparison

The design study will grade browser behavior against a frozen brief and use independent reviewers who are blinded to which arm produced each design. It has no results. [Design comparison protocol](design-comparison.md)
