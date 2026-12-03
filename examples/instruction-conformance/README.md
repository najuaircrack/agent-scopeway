# Instruction conformance on an unfamiliar project

This local reading-room example demonstrates a method, not a new marketing-page template or a model-efficiency claim. It takes explicit Apple-informed geometry, data and interaction instructions and binds them to actual project checks through Scopeway's existing task engine.

From the toolkit root:

```powershell
node examples/instruction-conformance/demonstrate.mjs
node examples/instruction-conformance/serve.mjs
```

Open `http://127.0.0.1:4191`. The first command requires an installed Chromium browser; set `CHROME_PATH` if needed. There are no production dependencies. The project checks the actual documented default origin, wide, short-laptop and phone layouts in light and dark, native keyboard focus and detail controls, role-based continuous corners and a rounded fallback. An already-running preview is reused only if its local fixture identity and server-source revision match this project. All displayed values are labeled fixtures.

The browser compares exact seat counts and the real SVG fraction with `data.json`. It distinguishes 23 of 37 occupied, known zero occupancy, unavailable occupancy and zero capacity. It deliberately introduces five faults into temporary browser state: missing surface radius, wrong inset radius, wrong plotted percentage, wrong unit and unknown-as-zero. Each must be detected, and correct states must pass. The source working tree is not mutated by these controls.

The demonstration first submits a passing claim without a receipt. Scopeway records it as unmet and refuses completion. It then runs the registered `check:browser` command and attaches its current receipt. Only then can all required criteria complete. Inspect the exact instructions with:

```powershell
node bin/scopeway.mjs status --root examples/instruction-conformance
node bin/scopeway.mjs task verify TASK_ID --root examples/instruction-conformance
```

The demonstration prints the actual task ID. A completed unchanged example is inspected without replaying its browser check. If source changes, setup retains the completed history and creates a linked follow-up for current proof. A paused, cancelled or blocked task is not silently replaced. Configuration changes are refused until reviewed; setup only treats ordering of an identical command-input set as immaterial.

The [brief](brief.json) retains exact instructions and primary-source reference applications. The [project profile](design-system.json) declares scoped radius values. The [Apple review](../../docs/research/apple-conformance.md) explains what is portable and what remains a native API or a project decision. Browser output, screenshots and receipts live in the example's ignored `.work/`; a concise verified result is retained in the [conformance report](../../docs/benchmarks/conformance.md).

This does not prove every agent will invoke Scopeway or that arbitrary tests capture all intent. The completion gate enforces declared proof bindings. Source review, relevant negative controls and actual visual judgment remain necessary. It is not an accessibility, physical-device or production certification.

`node examples/instruction-conformance/check-preview.mjs` also verifies the normal entry point and safe preview reuse. A stale server process is reported for an explicit owner restart rather than silently testing its old in-memory code.
