# Codex pilot results

Both completed pairs preserved required correctness but cost more tokens and time with Scopeway on a small pagination fix. Neither demonstrates an efficiency gain. The latest pair finishes both folders before either timed agent starts and excludes all installation and preparation from the comparison.

## Latest prepared pair, 3 December 2026

Run: `prepared-pilot-20261203`. The environment, model, effort, original fixture and task prompt match the first pilot. The revised runtime uses brief CLI routing by default. Both independent Git folders and the complete treatment installation were ready at `17:31:44.234 UTC`, before the baseline agent began at `17:31:44.243 UTC`. Treatment began at `17:33:21.348 UTC`. Baseline ran first, followed by treatment, with no overlapping heavy jobs.

| Measurement | Baseline | Scopeway |
| --- | ---: | ---: |
| Required acceptance | 3/3 passed | 3/3 passed |
| Agent elapsed | 96.713 s | 169.912 s |
| Independent grading | 0.158 s | 0.100 s |
| Compared task plus grading | 96.871 s | 170.012 s |
| Reported input tokens | 186,998 | 314,810 |
| Cached input, already part of input | 169,472 | 275,584 |
| Uncached input | 17,526 | 39,226 |
| Reported output tokens | 2,591 | 3,535 |
| Input plus output tokens | 189,589 | 318,345 |
| Command calls | 10 | 12 |
| Command-output bytes | 11,301 | 29,360 |

Scopeway used 67.91% more reported tokens and 75.50% more task-plus-grading time. Its 1.622-second installation and all folder preparation are excluded. Token usage and elapsed time still increase when setup is fully outside the comparison. This is a result about this bounded task and these sessions; it does not measure continuity or unfamiliar multi-module work.

The sanitized evidence is under `docs/benchmarks/evidence/prepared-pilot-20261203/` in the full checkout and package. The manifest records the preparation boundary, per-agent start times, immutable input hashes, actual patch hashes and held-out acceptance. The original pair below remains unchanged.

## Quality assessment

The independent grader checks three groups of documented behavior, with multiple assertions in each group. A 3/3 result establishes that those checks passed; it does not establish general code quality or equal maintainability.

Reviewing the latest two patches found the same local filter-sort-paginate repair, deterministic Unicode ID fallback, input preservation, no dependency changes and no unrelated implementation files. Both retain the public function contract. The baseline comparator spells out the time and ID steps; treatment combines them in one expression. Both are small and readable; this review found no material clarity advantage that explains the overhead.

The agents' regression suites have different coverage. Baseline checks more invalid values, including null statuses and NaN pagination. Treatment explicitly checks standalone status and query filtering. Both check literal matching, filtered totals, empty and distant pages, timestamp ties, equivalent Unicode IDs and immutable inputs. Test or comment counts are not a quality score.

A supplemental offline mutation audit compares those unchanged test suites against the same correct reference and 25 deliberately faulty variants. Baseline caught 24 variants and Scopeway caught 18. Both suites pass their own produced implementation and the shared correct reference; both reject the original defect. Every selected variant parses and independently violates the documented contract. The original benchmark workspaces were verified unchanged.

| Supplemental test sensitivity | Baseline | Scopeway |
| --- | ---: | ---: |
| Selected faulty variants detected | 24/25 | 18/25 |
| Variants both detected | 17 | 17 |
| Variants detected by this suite alone | 7 | 1 |

Baseline alone caught accepted null status, null sort, NaN page, NaN page size, string page size, negative page and negative page size. Scopeway alone caught status filtering being ignored when no query was supplied. No selected variant escaped both suites.

This diagnostic was added after inspecting the patches and is neither blinded nor pre-registered. The invalid-value variants are related and receive substantial representation, so the counts must not become an overall quality score. They show broader selected invalid-input regression coverage in this baseline suite and a standalone-filter coverage advantage in treatment. They do not establish a general implementation or agent ranking. No measured task acceptance is rewritten, and extra treatment effort has no demonstrated quality payoff on this case.

The full report is `docs/benchmarks/evidence/prepared-pilot-20261203/quality.json`. Reproduce it offline from the package or checkout with `node bench/quality-review.mjs prepared-pilot-20261203`. The script reconstructs the retained patches in owned scratch, uses bounded serial child processes, validates reference and defect controls, and retains the generated code and receipts for inspection. No model calls are required.

## First exploratory pair, 3 December 2026

Run: `pilot-20261203`. Codex CLI `0.173.0`, Node `24.15.0`, Windows, model `gpt-6.2-sol`, medium effort. Both fresh ephemeral sessions received identical documented product facts and prompts. The same original fixture was copied into separate independent Git repositories. Baseline ran first; treatment received Scopeway `0.1.0` from the frozen working-tree identity.

The task repairs combined query/status filtering, deterministic sorting, pagination metadata and invalid-option handling. Independent held-out tests accepted all three required criteria in both arms. Public tests and the agents' final answers were not the grader.

| Measurement | Baseline | Scopeway |
| --- | ---: | ---: |
| Required acceptance | 3/3 passed | 3/3 passed |
| Agent elapsed | 104.180 s | 145.090 s |
| Independent grading | 0.238 s | 0.468 s |
| Compared task plus grading | 104.418 s | 145.558 s |
| Reported input tokens | 161,639 | 324,979 |
| Cached input, already part of input | 145,792 | 285,056 |
| Uncached input | 15,847 | 39,923 |
| Reported output tokens | 2,584 | 3,557 |
| Input plus output tokens | 164,223 | 328,536 |
| Command calls | 7 | 13 |
| Command-output bytes | 10,615 | 41,390 |

Scopeway used 100.05% more reported input-plus-output tokens and 39.40% more task-plus-grading time. The treatment installation took 3.548 seconds and was excluded from the comparison. Workspace creation and Git setup were also outside the timers. This first harness prepared each arm immediately before its run, so it does not meet the later requirement to finish both folders before either run. The new harness enforces that requirement.

Observed event volume shows additional guidance reads, routing and rule-detail calls in treatment. Redundant checks, avoidable reads, human interventions and false stops remain unannotated rather than being assigned invented counts. Both arms contained nonzero command calls, including intentional failing regressions; those calls are not automatically defects or human interventions.

## Evidence and reproduction

The full checkout and package retain sanitized original metrics, prompt, starting fixture hashes, toolkit hashes, start commits, acceptance receipts and both resulting patches under `docs/benchmarks/evidence/pilot-20261203/`. Raw local event commands and machine paths remain in ignored scratch. Installed minimal runtimes omit the larger evidence bundle; use the full toolkit checkout for reproduction.

Run `node bin/scopeway.mjs bench plan --scenario bug-fix` to inspect the current two-session protocol. To perform a new authorized comparison, use `node bin/scopeway.mjs bench run --scenario bug-fix --id <new-id> --model <supported-model> --effort medium --live --max-sessions 2`. Preparation finishes for both arms before timing. Replaying the retained patches against the original fixture can reproduce the independent behavioral grading without model calls; it cannot reproduce provider latency or exact model output.

The later runtime uses smaller routine CLI routes with applicable instructions inline and preserves unknown usage after failed turns. Unit tests establish those tool contracts, not a measured improvement in agent efficiency. A new paired result must establish any saving.

One pair supplies no reliable general speed, price or correctness claim. Global instructions and client configuration, caches, service latency, fixed arm order and stochastic output remain confounds. Provider-reported tokens are not an independently verified bill. Proposed targets in the [implementation plan](../implementation-plan.md) remain research targets. See the [methodology](methodology.md) for the measurement boundary and unsupported evidence.
