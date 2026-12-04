# Verification workflow

Verify through the project's normal entry point and choose checks that match the changed behavior. For a small documentation edit, a focused link or format check may be enough. Use the contract-case commands when a public boundary has several meaningful inputs, independent options, or recurring regression risk.

For new explicit implementation requirements, bind canonical task criteria to registered commands and exact source/test/data inputs, then attach actual run receipts. [Executed task proof](tasks.md#executed-proof-for-explicit-requirements) prevents a passing paragraph, unrelated green command or stale dataset from satisfying a required instruction. `task verify` reads current evidence without replaying it. The boundary-case planner below remains useful for deciding what those project tests must exercise; it does not replace the task gate or a real browser.

Before editing tests, route the changed file for verification guidance:

```powershell
node tools/scopeway.mjs route --file src/example.mjs --phase verify
```

Compare the public contract with actual assertions. Consider valid and default behavior, omission, null, wrong types, supported limits and values just outside them, and non-finite numbers where the input can represent them. Check independent options and combinations only where they take different contract branches. Include state, authority, asynchronous failure, and recovery when the changed path reaches them. Record why a category does not apply; do not infer unsupported limits or combinations.

## Plan contract cases

Write a bounded JSON contract spec that names the exact entrypoint, source files, test files, inputs, and documented combined behaviors. Paths are repository-relative, exact, and must refer to current allowed files. Each input declares an ID, one supported kind (`integer`, `number`, `enum`, `string`, or `boolean`), and whether it is required. It may declare nullability, finite numeric bounds, enum members, or an optional default. A default is valid only for an optional input. Declare only constraints supported by the public contract.

The planner derives cases from those declarations without inferring a contract from the implementation. It includes omission, null, type, numeric-boundary, fractional, enum, and default cases where applicable. It supplies a representable fractional example when one exists and records exclusions for impossible finite cases, including values beyond the runtime's finite maximum. Declare a behavior when a combined outcome matters. The case list covers the declared inputs and behaviors.

From an installed project, run:

```powershell
node tools/scopeway.mjs quality plan path/to/quality.json
```

From the toolkit checkout, the unfamiliar retry example can be planned without installing anything into the example:

```powershell
node bin/scopeway.mjs quality plan quality.json --root examples/quality-contract
```

Review the returned `planSha256`, cases, exclusions, and source/test identities. Make the test suite exercise the named cases; a parameterized test can cover many cases in one normal run.

## Map current test evidence

Run the project's registered test command through Scopeway so it writes a receipt:

```powershell
node tools/scopeway.mjs run test
```

Use the actual registered command ID and retain the returned receipt path. Create an evidence JSON file with the plan hash and one mapping for each planned case. Each mapping declares `passed`, `failed`, or `not-run`, cites an exact test file and a literal selector that appears once in that file, records the receipt path, and states the observed outcome. Selectors must be distinct. For example:

```json
{
  "schemaVersion": 1,
  "planSha256": "copy-the-plan-hash-here",
  "cases": [
    {
      "id": "input.attempts.null",
      "status": "passed",
      "receipt": ".work/scopeway/runs/run-0000000000-00000000/receipt.json",
      "test": {
        "file": "test/retry.test.mjs",
        "selector": "'input.attempts.null'"
      },
      "outcome": "The named assertion rejected null with the documented error."
    }
  ]
}
```

The example shows one mapping only. Replace the illustrative receipt and selector with current values, and include every planned case before expecting a complete report. Then check the evidence:

```powershell
node tools/scopeway.mjs quality check path/to/quality.json path/to/evidence.json
```

The checker rejects missing, failed, stale, or mismatched evidence and returns a nonzero exit code when gaps remain. Its receipt check confirms the registered command and current declared inputs match the run. A receipt and selector are cooperative references: they do not prove that an assertion executed or tested the declared behavior. Inspect the assertions and use a meaningful negative control, such as the relevant old defect or a safely isolated faulty guard, to show the test can reject an invalid outcome.

## Limits

Scopeway starts managed Node commands with a fresh test context, including when invoked by another test suite. If an older receipt contains Node's warning that it skipped a recursive test run, rerun the registered check before attaching proof.

The planner follows only the explicit contract; it does not determine whether that contract is complete or correct. An evidence map can be inaccurate or dishonest, and green test results do not establish code quality, coverage, production behavior, or general agent effectiveness. Keep missing cases visible and preserve independent review. Small changes do not need another contract file or task store merely to satisfy this workflow.
