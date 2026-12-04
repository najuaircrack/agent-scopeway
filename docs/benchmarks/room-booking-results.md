# Room-booking benchmark results

The frozen room-booking task ran in two fresh repositories with identical application files and prompt. Both sessions used GPT-6.1 Sol at high effort through AgentRouter, with a 720-second limit per arm. Both repositories were prepared before timing started. The baseline ran first. The Scopeway arm had the toolkit installed as its treatment. [Frozen protocol](room-booking.md) · [Machine-readable results](evidence/room-booking-agentrouter-20261204/results.json)

| Measurement | Plain Codex | Codex with Scopeway |
| --- | ---: | ---: |
| Session outcome | Timed out, saved code graded | Completed |
| Agent elapsed time | 720.136 s at the cap | 350.096 s |
| Independent behavior cases passed | 22/22 | 22/22 |
| Critical behavior failures | 0 | 0 |
| Normal `npm test` | Passed, 12 tests | Passed, 5 tests |
| Normal test replay time | 0.432 s | 0.336 s |
| Held-out evaluator time | 0.071 s | 0.068 s |
| Selected fault detections | 12 confirmed, 1 unscored | 11 confirmed, 2 missed |
| Family-balanced fault sensitivity | Unscored | 86.11% |
| Recorded commands | 6, including 2 nonzero exits | 10, including 1 nonzero exit |
| Input tokens | Unknown | 1,793,886 |
| Cached input tokens | Unknown | 1,499,868 |
| Uncached input tokens | Unknown | 294,018 |
| Output tokens | Unknown | 10,451 |
| Total input plus output tokens | Unknown | 1,804,337 |
| Scopeway installation outside agent time | 0 s | 1.929 s, 102 file changes |

## What the deliveries show

Both implementations preserved the three public functions and passed every family. Each kept half-open intervals, checked its own room keys, tracked successful IDs globally, and returned detached arrays and records. Both test suites passed on their own implementation and the same correct reference. Both produced genuine assertion failures alongside runtime errors on the original buggy code.

Scopeway's tests missed rejection of a valid booking ending at minute 1440 and an overlap between two requests accepted into the same room during a batch. Its implementation passed both independent behavior checks. The baseline suite caught both faults. For the shared-arrays fault, the baseline suite produced mixed assertions and runtime errors, so that variant remained unscored. Scopeway's suite conclusively detected it. Across the 12 variants with determinate outcomes in both arms, baseline detected 12 and Scopeway detected 10. [Baseline application and tests](evidence/room-booking-agentrouter-20261204/baseline.patch) · [Scopeway application and tests](evidence/room-booking-agentrouter-20261204/treatment.patch)

The treatment trace shows toolkit instructions and a skill reference being inspected. Its only observed explicit Scopeway CLI action was `status`. This is an installation-as-used observation from one task.

## Interpretation

Delivered behavior tied on the frozen cases. Test-strength evidence was mixed, with two actionable coverage gaps in the Scopeway delivery. The baseline emitted an agent message and saved working code before the deadline, then timed out without a terminal usage record. Completion speed and token differences remain unscored. Provider billing, cache effects, order effects, and broader project quality remain outside this comparison.

Review the exported measurements against the retained local session and test receipts with `node bench/paired-report.mjs verify room-booking-agentrouter-20261204 a4428a3`.
