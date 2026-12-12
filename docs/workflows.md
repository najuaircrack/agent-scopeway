# Scopeway workflows

Run `npx scopeway` after installing the package in your project. In a checkout of Scopeway itself, use `node bin/scopeway.mjs` instead. Set `--root` to select a project directory.

## Verify a revision

Commit the acceptance contract and its tests, then run the following commands.

```sh
npx scopeway verify run
npx scopeway verify check --require
```

The first command prints a SHA-256 digest of the evidence payload. Save that digest in a trusted CI step and supply it as `--sha256 <digest>` to `verify check` or `report` to detect replacement of the entire receipt. The receipt also includes hashes of the runner arguments and the parsed report input. Earlier receipts need a fresh run.

The verifier checks the detached checkout's HEAD and tracked files after execution. It rejects changed receipts, stale revisions, contract changes, skipped or ambiguous required tests and diagnostic imports. An existing TAP or JUnit file can help investigate a failure. Only tests executed in the disposable checkout can satisfy the gate. Anyone who controls the runner can fabricate output. Keep the runner and the expected digest under trusted control.

## Learn project conventions

```sh
npx scopeway blueprint extract --glob 'src/**/*.ts' --min 3
npx scopeway blueprint extract --glob 'src/**/*.ts' --min 3 --write
npx scopeway blueprint match --file src/services/orders.ts
```

Extraction groups tracked source by directory and extension. The default minimum is two. The preview lists candidate rules seen in at least 80% of the group, a representative file near the median length and skipped files. It looks for indentation, final newlines, named exports and import quoting. It skips common generated, vendor, hidden, binary and oversized files. The write option leaves existing blueprint IDs alone. Review the reference and rules before committing them.

## Connect an MCP client

Start `scopeway mcp` as a stdio server. For clients that accept an mcpServers configuration, replace both absolute paths below.

```json
{
  "mcpServers": {
    "scopeway": {
      "command": "node",
      "args": ["/project/node_modules/agent-scopeway/bin/scopeway.mjs", "mcp", "--root", "/project"]
    }
  }
}
```

The server offers `blueprint_list`, `blueprint_match` (file), `blueprint_show` (id), `hygiene_check`, `ux_check`, `verify_check` and `analytics`. Only blueprint_match and blueprint_show accept input fields. These tools read local files. They cannot run project scripts, write blueprints or change the configured root. Review repository contents before connecting a client that sends tool responses to a remote model.

## Measure context and cost

```sh
npx scopeway run -- npm test
npx scopeway analytics
npx scopeway analytics --file .work/after.jsonl --baseline .work/before.jsonl --rates prices.json
```

Each compact run records byte counts and estimates under `.work/metrics/`. The summary estimates one token per four bytes of raw output and displayed text, excluding the JSON envelope. Delete those metric files to reset the local totals. The full command log remains at `.work/last-run.log`.

With `--file`, use JSONL from `codex exec --json`. Scopeway sums completed turns, treats cached input as a subset of input, and compares the current transcript with an optional baseline. Positive savings mean the current run used less. Costs stay null without rates. Supply your own USD rates per million tokens. For example, a hypothetical prices.json could contain the following.

```json
{"input":2,"cached":0.2,"output":8}
```

## Run a paired experiment

```sh
npx scopeway bench plan --repeats 3 --seed 42
npx scopeway bench plan --models model-a,model-b --repeats 2
npx scopeway bench run --suite small.json --repeats 2 --seed 42
```

**Only run the last command in a disposable environment.** It invokes your authenticated Codex CLI and executes generated JavaScript with the local user's permissions. The built-in suite has 30 small JavaScript tasks. Three repeats cost 180 agent calls per model. Use `bench plan` to check the exact count first. Pin model IDs for reproducibility. With no model specified the active Codex default applies. Use `--rates prices.json` for a single priced model.

An example small.json for four calls at two repeats follows.

```json
[
  {
    "id": "double",
    "prompt": "Double the input number.",
    "preset": "typescript-domain",
    "cases": [[3, 6], [-1, -2], [0, 0]]
  }
]
```

Each case is an input and expected JSON value. The agent receives the task description and must export `solve(input)` in solution.mjs. Both arms use fresh Git directories. Only the Scopeway arm receives an installed preset and instructions to use it. The default preset is typescript-domain. The judge runs each solution separately and checks deep equality. The seed randomizes pair order and which arm runs first. It cannot control model sampling.

Each experiment saves its plan, suite hash, generated modules, trial results, JSON summary and Markdown report under `.work/benchmarks/<run-id>/`. A score is the fraction of cases passed. A failed execution counts as zero and marks the experiment incomplete. Inspect failures before drawing conclusions. Missing usage yields unknown totals. Wins and regressions count pairs. The mean difference averages paired score changes within each task, then across tasks. The 95% percentile interval resamples whole tasks 2,000 times and is omitted for a single task. This measures the selected tasks and preset. Run the separate invoice API and React benchmark for UI behavior.

## Compare screenshots

Install optional packages in the project being tested. For existing PNG files only, install pngjs alone.

```sh
npm install --save-dev pngjs playwright
npx playwright install chromium
```

Start your app and save a configuration in `.scopeway/visual.json`.

```json
{
  "scenes": [
    {"id":"home-desktop","url":"http://localhost:3000/","ready":"main","width":1280,"height":800},
    {"id":"home-mobile","url":"http://localhost:3000/","width":390,"height":844,"tolerance":4,"maxDiff":0.001}
  ]
}
```

```sh
npx scopeway visual update
npx scopeway visual check
```

Review and commit the approved PNGs under `.scopeway/baselines/`. Only update replaces them. Check writes actual images and highlights changed pixels in pink under `.work/visual/`. A missing baseline or size change fails. A pixel changes when any RGBA channel exceeds the tolerance (0–255). maxDiff is the permitted fraction of changed pixels (0–1). Both default to zero. For external captures, use a scene such as `{"id":"home","png":".work/capture.png"}`. Keep PNGs under 16 megapixels and 64 MiB.

Use stable fonts, browser versions and fixture data. URL scenes capture the viewport after load and the optional ready selector, with animations disabled. Set SCOPEWAY_CHROMIUM to select an installed executable. Use test accounts and keep private data out of baselines and artifacts.

## Review pull requests

```sh
npx scopeway verify run
npx scopeway report --base origin/main --strict
npx scopeway report --base origin/main --json
```

The report runs configured project commands, checks hygiene and UX, and includes acceptance and visual checks when their configurations exist. It returns a failing exit status when a check fails. Strict mode also fails on hygiene and UX warnings.

The [quality workflow](../.github/workflows/quality.yml) compares the merge checkout to the PR base SHA. Open the quality check on the PR to see the Actions summary. The job uploads the Markdown report and available visual comparisons for seven days, including on failure. It needs only read access. When adopting this workflow in a different repository, install dependencies first, start any test server, and change the CLI path to your installed Scopeway binary. Omit the digest and verification step for projects without an acceptance contract.
