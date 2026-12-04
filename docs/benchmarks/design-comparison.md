# Planned design comparison

Compare plain Codex and Codex with Scopeway on the same frontend work. The study asks whether the delivered interface meets the brief in a real browser and how clearly people can use and understand it. The first exploratory pair used one masked reviewer. [North Jetty results](design-results.md) · [Benchmark methodology](methodology.md)

## Freeze the study before either session

Use unfamiliar briefs from more than one project shape, such as improving a workflow in an existing dashboard and building a responsive editorial page from supplied content. Before requesting model sessions, record the exact prompts, required journeys and states, starter commits and hashes, assets, data, design-system and accessibility requirements, and evaluator revision. Freeze the task variants, repetition count, browser matrix, assertion thresholds, reviewer rubric, and outcome and exclusion rules. Keep evaluator fixtures and reference answers outside both agent workspaces. Choose cases from user needs and run the evaluators against independent passing and deliberately defective examples before grading either arm.

| Control | Matched setup |
| --- | --- |
| Brief and starting inputs | Give both arms the same prompt and ordinary project guidance, source, lockfile, content, assets, seeded data, design tokens, and approved references. Start from independent copies of the same commit and verify that common starter files are byte-identical after preparation. |
| Treatment | Install a pinned Scopeway revision with its default design skills before the timer starts. Give the plain Codex arm the normal project setup. Record what Scopeway adds and any observed skill use. |
| Model and tools | Use the same model and reasoning effort within each pair, with the same client version, profile, permissions, browser tooling, asset and research access, and available dependencies. Disclose shared client settings, cache conditions, and provider variability. |
| Time and execution | Finish preparing both workspaces first. Give each arm the same deadline, session allowance, and repair or follow-up budget. Start fresh sessions, run each pair serially, and counterbalance which arm goes first across independent repetitions. Record setup and grading time separately. |

## Objective browser acceptance

Grade the saved delivery through the documented project entry point using the same pinned browser version, OS, fonts, device scale, data seed, and capture procedure. Before coding, choose the actual browser matrix and map each required assertion to a brief criterion. Include desktop and narrow mobile widths and applicable zoom, theme, and reduced-motion settings. Record the action, expected result, and failure condition for each required check.

- **Task completion.** Execute the user’s primary journey with realistic data. Assert the required end state and any persisted changes through the normal application path. Exercise applicable empty, loading, error, and recovery states.
- **Responsive and rendered behavior.** Check that required content and controls stay visible and usable at the frozen widths. Detect unintended horizontal overflow, clipping, and overlap where the brief requires fit. For data displays, check the rendered values, units, and missing-data representation against the shared source.
- **Accessibility in use.** Check accessible names and roles, keyboard completion, visible focus and focus return where applicable, and contrast for the declared themes and states. Record automated findings alongside manual keyboard observations. State which browsers and assistive technologies were exercised.
- **Evaluator controls.** Confirm the evaluator accepts a known-good implementation and rejects representative faults, such as a missing recovery action, a blocked keyboard path, or a clipped control. Run the same checks on both saved deliveries without coordinator repairs. Record each required outcome and missing observation. A failed required check fails acceptance. An unobserved required check leaves acceptance unverified.

## Blinded visual review

Prepare both arms’ evidence at identical viewports, themes, states, and browser settings. Use the same screenshot and interaction capture sequence. Give artifacts neutral IDs, remove repository names and tool traces from their presentation, and randomize display order for each reviewer. Keep the mapping and browser grades from reviewers until their individual ratings are recorded. Preserve the delivered interface in the captures. Record failed launches or unavailable states as missing evidence.

Have at least two independent reviewers use the same brief, tasks, and examples of the scoring anchors. Rate each dimension on a five-point scale. Use 1 for substantial friction or inconsistency, 3 for a clear and consistent treatment with minor issues, and 5 for a treatment that makes the requested journey easy and coherent throughout the captured states. Require a concrete observation tied to a captured screen or interaction for each rating.

| Dimension | What reviewers judge |
| --- | --- |
| Hierarchy and scanability | Whether people can locate the primary content and action and distinguish supporting information. |
| Typography and layout | Reading rhythm, text fit, grouping, alignment, and density at the frozen viewports. |
| Visual consistency | Whether components, icons, spacing, surfaces, and interaction states follow a coherent system appropriate to the brief. |
| Feedback and orientation | Whether people can tell where they are, what changed, and how to recover from applicable problems. |
| Fit to the brief | Whether the treatment serves the intended audience, content, and existing product or brand requirements. |

## Report every attempt

Publish per-task browser outcomes and reasons, individual visual ratings and reviewer disagreements, session completion and timeouts, and available usage and elapsed time. Show the number of comparable pairs and the reason for every excluded or unscored observation. Keep visual ratings distinct from required browser acceptance. Compare resource use only for complete pairs with the same per-task acceptance outcome and comparable measurements. Record setup separately, and count all authorized repair attempts against the arm that used them.

Retain the frozen inputs, patches, evaluator receipts, and anonymized captures needed to inspect the report. Disclose any protocol departures and preserve unfavorable and inconclusive outcomes. A single pair supports an exploratory case report limited to its brief, environments, and observed deliveries. [Evidence retention and interpretation](methodology.md)
