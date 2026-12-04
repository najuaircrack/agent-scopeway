# Contributing

Use Node.js 22 or later. Bootstrap with `npm ci --ignore-scripts`. Run `npm test` and `npm run check`. For package or release changes, run `npm run package:check` to build and exercise the tarball. Exercise an observable failure and a valid counterexample for behavioral changes. [Release workflow](docs/setup/release.md)

Read the owning instructions and current diff before changing behavior. Reuse the canonical task engine, skill catalog and configuration. Keep compatibility and migration consequences visible. Preserve unrelated edits and include a concrete reproduction, changed behavior, relevant verification and remaining limits in a contribution.

Original contributions use the project's MIT license. Imported content needs a reviewed compatible license, immutable source identity, notice and attribution. Do not submit private code, credentials, customer information, transcripts, account configuration or confidential examples.

Rules must state when they apply and what verifies them. A recurring defect can justify a focused rule or deterministic guard; a single anecdote does not justify ceremony for every task. Comment count, prompt length and role count are not quality metrics. Implement readable working code and use comments only where necessary to explain non-obvious constraints.

Benchmark changes retain previous results, freeze acceptance before each run, keep unfavorable valid outcomes, and distinguish model observations from synthetic unit tests. Efficiency claims require comparable task outcomes and complete reported measurements.
