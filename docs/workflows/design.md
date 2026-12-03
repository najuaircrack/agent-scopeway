# Design and preference workflow

Start with `node tools/scopeway.mjs design brief` and route the actual changed file or module. Read the owning product/design guidance and current diff. A new interface needs a brief; an existing one needs an audit of its current journey, components, tokens, approved decisions, and rendered behavior.

For a new page, keep the agreed brief in one JSON file and run `node tools/scopeway.mjs design brief BRIEF_JSON`. The command returns the facts and direction with explicit interaction outcomes, negative controls and rendered-review acceptance. It performs no browser work and begins with all observation fields unobserved. This replaces repeated broad guidance reads for a settled brief. An ordinary code change does not need a design packet.

The JSON uses `schemaVersion: 1`; text fields `audience`, `question`, `primaryAction`, `returnPath`, and `direction`; nonempty `facts` and `constraints` text arrays; and `interactions`, each with a unique lowercase `id`, an `action`, the `expected` outcome and a `failure` case. Supply actual approved product facts and style decisions. Direction is task-scoped and is never promoted to a toolkit brand default. The command refuses unknown fields, contradictory structure, duplicates and oversized input instead of truncating it.

UI routes bring the brief and composition rules forward during implementation, control semantics and reflow during verification, and rendered-journey and state review during `--phase review`. Engineering inspection remains first. Rules outside selected packs remain excluded.

State the audience, first question, evidence, action, return path, default task, and management operations. Identify consequential unresolved preferences before dependent changes. Reuse current instructions and recorded decisions within scope. Ordinary workflow permits routine implementation judgment; the optional strict profile compares four viable choices, recommends one, gives a tradeoff each, and waits only for the unresolved dependent choice.

Use the [interaction guide](../design/interaction-principles.md) for its relevant behaviors and observable cases. Do not add every effect. Keep target styling and model availability configurable. A shared design needs an unfamiliar case to verify that a named example has not become a universal requirement. Product-specific artwork and fields belong after that product is selected.

Implement through existing owners. Review several real records and the primary task at small/large and short-height viewports, including keyboard/focus return, loading, empty, failure, supported themes, and reduced motion. Compare default and management modes and follow the return path. Correct an observed defect and inspect its resulting frame.

Record durable decisions with scope and reason in the owning design docs. Keep task-specific acceptance, exact rendered evidence, limitations, and next action in the existing task record. A screenshot, build, or automated accessibility scan establishes only its own boundary. Required untested behavior remains unfinished.
