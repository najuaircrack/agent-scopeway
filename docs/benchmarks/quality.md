# Quality-first benchmark

Planning date: 4 December 2026. This is authorized quality work following the completed AgentRouter timing/token comparison. Quality is evaluated independently of speed, token count, test count, code length and visual preference.

## Plan and scope

1. Audit the unchanged JavaScript outputs from `general-contract-20261204-r3` against independently checked fault variants. This audit is post-hoc and not blinded; it is diagnostic evidence, not a new model win.
2. Use observed omissions to improve the owning test-design/review guidance. Preserve the 24-skill toolkit and proportional small-change path.
3. Freeze an unfamiliar Python inventory-import task, independent cases, correct reference, fault variants, model settings and quality rubric before running a new matched pair.
4. Use the existing `agentrouter` profile, `gpt-6.1-sol`, `max` effort, two fresh serial sessions and a 900,000 ms deadline per arm. Prepare both workspaces and treatment setup before timing. No provider fallback, extra session or automatic repair is authorized by this plan.
5. Grade delivered behavior and regression-test strength separately. Preserve failures, incomplete evidence and a tie or baseline win. Publish the quality result before drawing conclusions about general usefulness.

## Rubric frozen before fresh sessions

Implementation quality consists of complete documented behavior by requirement family and explicit data-integrity failures. Valid boundaries, strict types, physical diagnostics, row accounting, idempotency/recovery, bounds, input preservation and actual producer/consumer integration all matter. A high aggregate cannot conceal mutation, double application, unknown-item creation or an out-of-range committed quantity.

Regression strength is measured by each unchanged test suite on the same independently checked correct reference and semantic fault variants. Correct-reference acceptance, rejection of the original defect, valid syntax and independent demonstration of every fault are controls. A false-positive suite or invalid variant is not counted as strong regression coverage. Report each family's detection fraction and an equally weighted family mean so many similar type variants cannot dominate the result.

Source review checks scope, real consumer use, error handling, hardcoded examples, dependencies and omitted requirements. It remains an attributed nonblind review, with concrete findings rather than a taste score. No combined numeric score trades data corruption against speed or more assertions.

The fresh pair is a new Python task, not a rerun or repair of the old JavaScript outputs. Both receive the same complete product contract and normal command. Independent evaluation stays outside the agent workspaces. A successful pair can establish only its observed result; general superiority requires repeated unfamiliar tasks and repositories.

## Evidence status

The initial planning checkpoint preceded the quality audit and fresh pair. Existing unfavorable comparisons remain unchanged.

## Retained JavaScript audit and resulting improvement

The [post-hoc audit](evidence/general-contract-20261204-r3/quality.json) replays the last comparison's unchanged tests against the same correct reference and 15 semantic fault variants across six families. Both produced implementations pass the expanded behavior probe. Both test suites accept their own implementation and the common correct reference and reject the original defect.

Baseline detects 15/15 selected variants; Scopeway detects 10/15. Scopeway misses rejection of a valid maximum quantity, loss of a nearby large minor-unit value, coercion of a string quantity, reversal of caller rows, and loss of a nonexample currency. Its equally weighted family sensitivity is 69.44%, versus 100% for baseline. These selected post-hoc controls are diagnostic; they are not a general code-quality score or a new model win.

The owning test-design and change-review skills now require an actual distinguishing assertion for each affected documented family, with contract-appropriate distinct rows, accepted boundaries, neighboring exact values, incompatible types and unfamiliar valid inputs. They also call for the real consumer and a relevant success/failure/recovery sequence. This changes how an agent checks coverage; it does not impose these inventory examples or additional undocumented validation on arbitrary projects.

## Fresh Python protocol

The inventory-adjustment task has eight equally reported families: exact output/integration, strict types, physical diagnostics, normalization, successful-ID idempotency, accepted/rejected bounds, caller preservation, and combined outcomes. Its independent probe contains 42 cases, including 16 critical checks, and 19 validated semantic fault variants. Syntax validity, correct-reference acceptance and rejection of the original defect are mandatory controls. The exact case count is descriptive; family outcomes and critical failures decide implementation acceptance.

The fixture's initial single smoke test passes while independent quality grading rejects the original defects. The complete independent reference passes. Fault and false-positive-suite controls must pass before fresh model execution. Both agents receive the full identical README and normal Python command; evaluator code and fault variants remain outside their workspaces. Pre-registering these controls prevents changing the rubric to favor an observed output.

New run ID: `quality-importer-agentrouter-20261204`. Profile `agentrouter`, model `gpt-6.1-sol`, effort `max`, baseline first, two fresh sessions, 900,000 ms per-session deadline, no additional model attempts. Exact fixture, evaluator, toolkit and skill hashes are frozen in the run manifest and pre-execution commit. Timing and tokens are retained as secondary context; they do not offset a critical quality failure.

Fresh-session status: pending at this protocol checkpoint.
