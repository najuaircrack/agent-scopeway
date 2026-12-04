# Benchmark history

The [benchmark index](README.md) summarizes the main use case and favorable observations. This log retains unfavorable, tied and incomplete runs, plus local controls.

| Study | Observed result |
| --- | --- |
| Pagination fix, original and prepared pilots | Both arms passed 3/3 groups in each pair. Scopeway used 100.05% more reported tokens and 39.40% more agent-plus-grading time in the first pair, then 67.91% more tokens and 75.50% more time in the prepared pair. [Pilot reports](pilot.md) |
| JavaScript money-contract change | Two earlier pairs were refused before coding. Both deliveries in the completed pair passed 3/3 groups. Scopeway used 31.33% fewer reported tokens, 8.54% more uncached input and 52.29% more agent-plus-grading time. [Contract results](general-purpose.md) |
| Python inventory importer | Both passed 42/42 preregistered behavior cases. Scopeway used more tokens and time. Both suites failed the frozen common-reference control. A corrected replay found equal measured sensitivity. [Importer results](quality.md#observed-python-result) |
| Room-booking batch | Both saved deliveries passed 22/22 cases. Scopeway completed and plain Codex timed out. Of the 12 selected faults with determinate results in both arms, plain Codex detected 12 and Scopeway detected 10. Human-authored follow-up checks covered the two misses. [Booking results](room-booking-results.md) · [Coverage replay](coverage-replay.md) |
| North Jetty design | The first pair was rejected by a usage limit. Both later saved pages passed 14/14 browser checks and tied at 21/25 in one masked review. Both sessions timed out. [Design results](design-results.md) |

## Local controls and demonstrations

- The prepared pagination suites detected 24/25 and 18/25 selected faults. The JavaScript contract suites detected 15/15 and 10/15. Both were post-hoc audits, listed as plain Codex then Scopeway. [Pagination audit](pilot.md#quality-assessment) · [Contract review](quality.md)
- The dependency planner fixture has 15 independent behavior cases and 10 fault controls. Its tests accept the reference and reject each seeded fault in its intended family. The fixture awaits a matched model run. [Fixture](../../bench/fixtures/dependency-plan/README.md) · [Evaluator](../../bench/quality/dependency-plan.mjs)
- The setup and instruction conformance exercises check installation, protected project inputs, executed proof and a human-authored browser example. [Setup](setup-demonstration.md) · [Instruction conformance](conformance.md)
- The room-capacity handoff experiment passed 6/6 controls through the installed CLI. [Reproduce it](proof-handoff.md)
