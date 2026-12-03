# Independent landing-page comparison

Review date: 4 December 2026. Run: `landing-61-ultra-20261204`.

Both original page snapshots are usable and pass the same ten independent Chrome checks. Both generation sessions reached their ten-minute deadline without returning terminal usage. This pair establishes neither a completion-speed advantage nor token savings. It supplies two real designs for human review, with failures and measurement limits retained.

Start the [local comparison](../../examples/page-review/README.md) with `node examples/page-review/serve.mjs`, then open `http://127.0.0.1:4189`. The viewer switches both frames between 1440×900, 1280×720 and 390×844. Each original also opens separately:

- [Baseline page](../../examples/page-review/baseline/index.html)
- [Scopeway page](../../examples/page-review/scopeway/index.html)
- [Measurements and original file identities](evidence/landing-review-20261204/comparison.json)
- [Independent browser observations](evidence/landing-review-20261204/browser-review.json)
- [Agent-written test sources and normal-check output](evidence/landing-review-20261204/agent-normal-checks.json)
- [Comparison-viewer checks](evidence/landing-review-20261204/viewer-review.json)

## What was matched

The user selected a small Agent Scopeway landing page and an editorial engineering direction: warm paper, ink, one forest-green accent, serif headings and restrained code details. The latest user instruction replaced Astra with GPT-6.1 at ultra effort. Both arms requested `gpt-6.1-sol` with `model_reasoning_effort=ultra` through Codex CLI 0.173.0.

Both independent Git roots and the full treatment installation were prepared before the first session. The common fixture files, product facts, exact prompt, visual direction, normal-check entry point, sandbox mode, global client configuration and 600,000 ms deadline were matched. The shared starting commit was `94d27b130ab8b461b32a09d11b4cfacd0ea2941d`. Setup, installation, this review and viewer construction are outside the timed sessions.

Only treatment received Scopeway's installed instructions, selected skills and pinned toolkit runtime. Its architecture was frozen at `2f8d5f5` before either session. That change adds compact task-specific design packets and UI-specific implementation, verification and review routing while preserving the ordinary-code path. It was checked with an unrelated library-page brief as well as routing regressions.

Baseline ran first. After its timeout, the runner stopped and confirmed termination of its Windows child tree. Recovery at `889e2f3` then resumed only the already-prepared, untouched treatment workspace. It did not rerun baseline, reinstall treatment, change the prompt or increase either deadline. Tests verify refusal of model drift, unconfirmed termination and replay of a completed pair. The original failed baseline record remains unchanged.

## Observed results

| Measurement | Baseline | With Scopeway |
| --- | --- | --- |
| Session outcome | Timed out | Timed out |
| Requested time allowance | 600.0 s | 600.0 s |
| Recorded elapsed time, including shutdown | 600.480 s | 600.480 s |
| Terminal token usage | Unknown | Unknown |
| Normal local tests after the session | 9 passed, 0 failed | 8 passed, 0 failed |
| Independent browser checks | 10/10 passed | 10/10 passed |
| Document overflow at three specified viewports | None observed | None observed |
| Reviewer repairs to generated site files | None | None |

The deadline censors elapsed time. Equal recorded ceilings do not establish equal completion speed. Missing token usage is unknown, never zero. The local test counts include tests written by each agent and are not a comparative quality score. The paired-run status is `completed-with-failed-runs`, even though both retained page snapshots pass their later checks.

The independent Chrome review exercised the three viewports, semantic entry and anchors, exact copied command, clipboard denial and unavailability, accessible feedback and focus, keyboard workflow switching, substantive selected content, documentation navigation and return, uncaught exceptions and external asset requests. The browser was Chrome 158.0.8127.107. Clipboard branches used controlled Clipboard API implementations in the browser. A native button validated keyboard-event dispatch before product behavior was graded.

The viewer passed six further checks: both originals load, equal phone dimensions, single-design selection, restoration of equal short-laptop frames, phone document fit and working original-page links. The retained site copies are checked byte for byte against the stopped original workspaces. No review fix was written into either original.

## Visual assessment

This is the reviewer's judgment, not a blinded preference study or an overall architecture score.

The Scopeway page states the product more directly: “A durable workflow. Right in your repo.” Its two-line desktop headline, prominent setup-guide link and shorter mobile composition make the next action easier to identify. At 390 px, the conceptual repository diagram and full navigation are omitted while the primary action and setup guide stay near the top. Its recorded phone document height is 4,196 px, compared with baseline's 4,867 px; shorter is an observation, not inherently better.

The baseline has a more distinctive brand phrase, “Good work needs a way back,” and a more expressive continuity diagram. It retains the top navigation on mobile, providing earlier access to evidence, but places more material before the next content section. Both show the primary action within the reviewed short-laptop and phone viewports. Both maintain readable, coherent layouts and truthful local-checkout messaging.

For a developer deciding what the toolkit does and how to try it, the reviewer prefers the Scopeway version's clarity and compact mobile journey. Baseline remains a credible alternative with stronger metaphor and identity. The shared palette and broadly similar composition came from the matched brief; this single pair cannot isolate architecture effects from generation variance.

Screenshots: [baseline desktop](evidence/landing-review-20261204/baseline-1440.png), [Scopeway desktop](evidence/landing-review-20261204/scopeway-1440.png), [baseline phone](evidence/landing-review-20261204/baseline-390.png), [Scopeway phone](evidence/landing-review-20261204/scopeway-390.png), [baseline copy denial](evidence/landing-review-20261204/baseline-copy-denied.png), [Scopeway copy denial](evidence/landing-review-20261204/scopeway-copy-denied.png).

## Limits and next decision

The [protocol and amendment history](evidence/landing-review-20261204/protocol.json) were recorded during the first session, not before the study. Test implementation was corrected as it was developed. An initial incomplete Windows Enter event produced invalid interaction failures; that diagnostic result is retained in [browser attempt 1](evidence/landing-review-20261204/browser-attempt-1/browser-review.json). Corrected dispatch first passed a native-button control, then both original pages passed the same final evaluator bytes. No agent page was changed to satisfy the evaluator.

This is one exploratory pair with baseline-first order and unchanged global client configuration. The prompt prohibited network use and dependency installation; those instructions are not an authenticated audit of all tool activity. This browser review blocked external page requests, but it does not certify physical devices, complete accessibility, production behavior, all browsers or general agent advantage.

The broader goal remains better outcomes than the baseline. This deliverable improves the reusable design workflow and supplies real reviewable outputs, but it does not prove a general win. The next measured improvement should address bounded UI execution and terminal evidence at the selected effort, with an adequate shared allowance and a declared review rubric. Any larger paid study needs its own scope and budget. The earlier unfavorable coding comparisons remain intact in the [pilot report](pilot.md).
