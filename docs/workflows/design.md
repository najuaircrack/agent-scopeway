# Design and preference workflow

Start with `node tools/scopeway.mjs design brief` and route the actual changed file or module. Use the owning product guidance and current diff. A new interface needs a brief. An existing one needs an audit of its current journey, components, tokens, approved decisions, and rendered behavior. [Scopeway design principles](../design/principles.md)

For a new page, keep the agreed brief in one JSON file and run `node tools/scopeway.mjs design brief BRIEF_JSON`. The command returns the facts and direction with explicit interaction outcomes, negative controls and rendered-review acceptance. It performs no browser work and begins with all observation fields unobserved. This replaces repeated broad guidance reads for a settled brief. An ordinary code change does not need a design packet.

The JSON uses `schemaVersion: 1`; text fields `audience`, `question`, `primaryAction`, `returnPath`, and `direction`; nonempty `facts` and `constraints` text arrays; and `interactions`, each with a unique lowercase `id`, an `action`, the `expected` outcome and a `failure` case. Supply actual approved product facts and style decisions. Direction is task-scoped and is never promoted to a toolkit brand default. The command refuses unknown fields, contradictory structure, duplicates and oversized input instead of truncating it.

## Carry explicit project preferences forward

Record a durable preference only when the user has explicitly chosen it. Save one entry as a repository-relative JSON file, then add it through the installed CLI:

```json
{
  "id": "quiet-seat-map",
  "kind": "avoid",
  "area": "visual",
  "instruction": "Avoid animated decoration around seat availability.",
  "source": "Explicit user decision in the project design review",
  "targetFiles": ["site/seat-map.tsx"]
}
```

```sh
node tools/scopeway.mjs design preferences add preference.json
node tools/scopeway.mjs design preferences list
node tools/scopeway.mjs design preferences remove quiet-seat-map
```

Each entry has a stable lowercase `id`, `kind` (`prefer` or `avoid`), `area` (`visual`, `copy`, `interaction`, `workflow` or `code`), exact `instruction` and a `source` explaining the explicit decision. Optional `targetFiles` contains 1–20 unique exact repository-relative files; omit it for a project-wide preference. Directories and globs are refused. Adding the identical entry is idempotent; a conflicting entry with the same ID is refused. Remove it explicitly before replacing it. Listing includes every stored entry, including scoped entries, so a user can inspect and remove a decision without knowing its current target.

The store is `.scopeway/design-preferences.json`, bounded to 50 entries and 32 KiB. It is project-owned and stays separate from toolkit defaults and task acceptance. Keep sensitive preference text and provenance out of shared repository history. Scopeway does not infer decisions from browsing, transcripts or existing code, and does not record a brief's direction automatically.

Add optional `targetFiles` to a brief to select the files that work will change, for example `"targetFiles": ["site/seat-map.tsx", "site/style.css"]`. This list accepts up to 100 unique exact paths; an empty or omitted list selects only project-wide entries. The resulting `recordedPreferences` array preserves matching entries and provenance verbatim. A file-scoped preference applies only when its exact file is selected; a related file, directory, query or product name does not extend its scope. `design brief` without a JSON spec returns project-wide entries. With no applicable entries, the original brief guidance and response fields are preserved.

Use recorded preferences alongside current instructions and the supplied brief. If they conflict, keep the sources visible and resolve the consequential choice under current user and host authority. A preference does not silently rewrite the brief, create proof-bound requirements, or establish that the rendered result follows it. Malformed storage and output budgets that cannot hold the complete required packet are errors.

For work spanning files, retrieve one route with `node tools/scopeway.mjs route --files site/seat-map.tsx site/style.css --phase inspect`. Repeated `--file` selectors are also supported. A route accepts at most 100 files and returns their applicable modules, instructions, owners, preferences and registered checks together. Required context is retained across the selected files; increase `--budget` or select a smaller change set if it cannot fit.

## Preserve task-specific acceptance

For explicit fidelity requirements, add `requirements` with unique `id`, exact `instruction`, `source`, optional `required` and `proof: {commands: [...], inputs: [...]}`. The packet returns copyable `taskCriteria`; put them in the existing canonical task, rather than creating a separate design task store. The [executed-proof workflow](tasks.md#executed-proof-for-explicit-requirements) defines how actual receipts gate completion.

An optional `system` declares `name`, the exact profile-file `source`, its required `requirement` ID, `cornerStyle` (`continuous`, `rounded` or `square`), numeric CSS-pixel `radii` by role and optional geometry `exceptions`. Its proof inputs must include the profile. An optional `references` list records each authorized HTTPS `url`, the relevant `principle` and its concrete `application`. References inform composition; they do not choose one universal layout. The [Apple review](../research/apple-conformance.md) distinguishes native guidance, portable principles and scoped project values.

An optional `data` list declares `id`, exact source file, the user's `question`, actual `relationship`, selected `representation`, `unit`, missing-value behavior and required proof-bound criterion ID. A ring additionally requires a real capacity or composition `denominator`. Its proof must include the actual dataset. A trend cannot be relabeled a ring to satisfy a decorative chart request. Keep exact values accessible, exercise known zero and missing data separately, and compare actual plotted geometry with source values. The packet remains planning output until those checks execute.

UI routes bring the brief and composition rules forward during implementation, control semantics and reflow during verification, and rendered-journey and state review during `--phase review`. Engineering inspection remains first. Rules outside selected packs remain excluded.

For a new composition, record the real product object that organizes the page, two plausible ways to show it, and why the chosen one supports the next action. In the rendered review, try mentally substituting an unrelated product. If the page still works after changing its title and image, identify the structure to revise. Record the affected screen and recheck the actual view. Use the project's current design system for narrow changes.

State the audience, first question, evidence, action, return path, default task, and management operations. Identify consequential unresolved preferences before dependent changes. Reuse current instructions and recorded decisions within scope. Ordinary workflow permits routine implementation judgment; the optional strict profile compares four viable choices, recommends one, gives a tradeoff each, and waits only for the unresolved dependent choice.

Use the [interaction guide](../design/interaction-principles.md) for its relevant behaviors and observable cases. Do not add every effect. Keep target styling and model availability configurable. A shared design needs an unfamiliar case to verify that a named example has not become a universal requirement. Product-specific artwork and fields belong after that product is selected.

Implement through existing owners. Review several real records and the primary task at small, large, and short-height viewports. Check the affected states, keyboard and focus return, supported themes, and reduced motion. Compare default and management modes where supported. Repeat an affected check after correcting an observed defect.

Record durable decisions with scope and provenance through the preference commands and explain substantial rationale in the owning design docs. Keep task-specific acceptance, exact rendered evidence, limitations, and next action in the existing task record. A screenshot, build, or automated accessibility scan establishes only its own boundary. Required untested behavior remains unfinished.
