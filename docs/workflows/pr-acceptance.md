# Review pull requests with acceptance evidence

Use this workflow for a change with a few important, testable requirements. Scopeway reads a checked-in contract, observes named tests through Node's test runner, and reports which requirements have evidence for the current Git checkout. This works with the repository's existing issue, pull request, and review process.

## Review the contract

Copy the relevant acceptance criteria from the issue or spec into a repository file such as `scopeway.acceptance.json`. Keep each ID stable when its wording changes. Use plain text that a reviewer can approve and an exact test name unique within its file. Include the source and data files the check depends on.

```json
{
  "schemaVersion": 1,
  "source": "Issue #42",
  "requirements": [
    {
      "id": "cancel-access",
      "requirement": "Cancellation retains access until the paid period ends.",
      "test": {
        "file": "test/subscription.test.mjs",
        "name": "retains access until the paid period ends"
      },
      "inputs": ["src/subscription.mjs", "test/fixtures/billing-policy.json"]
    }
  ]
}
```

Review the contract alongside the PR. Existing review or ownership rules determine who approves it. `--base` compares the current contract with the file at a supplied Git commit and reports added, changed, and removed requirement IDs for review. Keep local agent journals and transcripts out of the contract. [Contract schema](../../schemas/pr-acceptance.schema.json)

## Record and review

Use Git and Node.js 22 or later. From a clean, committed project checkout, run the installed CLI. In the Scopeway source checkout, use `node bin/scopeway.mjs` and the repository's existing `scopeway.acceptance.json`.

```sh
node tools/scopeway.mjs pr run scopeway.acceptance.json --out .work/pr-evidence.json
node tools/scopeway.mjs pr check scopeway.acceptance.json .work/pr-evidence.json
```

`pr run` runs the full set of Node JavaScript test files named in the contract using the built-in runner. It reads structured events, matches exact names in their files, and records the Git revision, contract hash, and declared input hashes. Successful recording exits zero even when a test failed. Test output and logs are kept out of the evidence file. Use the project's normal test command for failure details.

`pr check` reads evidence without rerunning tests. Its report distinguishes each of these cases.

| Status | Meaning |
| --- | --- |
| Passed | Exactly one matching named test executed and passed. |
| Failed | The named test failed or was cancelled. |
| Skipped | Node reported a skip or TODO for the named test. |
| Missing | Evidence is absent or the run did not include the named test. |
| Ambiguous | Multiple test events match the same file and name. |
| Stale | The commit, contract, declared inputs, or tracked working-tree state no longer matches. |

The report also shows whether the selected suites completed successfully. Add `--format markdown` for a review table or `--require` to make incomplete evidence exit nonzero. Contract errors and incomplete runner infrastructure return errors even in report mode.

## Use in GitHub Actions

Run both commands in the pull request job, after installing the project's normal dependencies. A regular `pull_request` checkout can test GitHub's proposed merge commit. Fetch enough history to compare against the PR's base commit and pass that SHA as `--base`. Append the Markdown report to `GITHUB_STEP_SUMMARY` and retain the JSON evidence as a workflow artifact so a reviewer can inspect the run.

Scopeway's own `.github/workflows/pr-acceptance.yml` applies this to three task-completion requirements. It starts in report mode. After reviewing the reports on real changes, a repository can use `--require` and make its CI job a required check.

Generate evidence in the reviewing workflow using its actual checkout. Local reports and hashes provide reproducibility. Reviewer approval, trust in the workflow, and whether the test asserts the requirement still depend on the repository's review process.

## Pilot on real changes

Use the report on ten ordinary PRs where requirements can be named and tested. Keep the existing checklist and CI as the comparison. Record review time, setup or rerun time, confirmed problems found by the report, findings the normal process also found, and false alarms. Ask reviewers whether they would use the report for the next qualifying PR. Count real changes and retained controls separately. A useful early result is a consequential missed check corrected before merge or less reviewer effort at the same level of review.
