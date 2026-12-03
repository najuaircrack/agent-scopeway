# Retry configuration contract

This original offline example supplies `retrySettings({attempts, backoffMs})`. `attempts` is an integer from 1 to 6, default 3. `backoffMs` is a finite number from 0 to 2000, default 100; fractional values are permitted. Both options are optional and reject null, values of the wrong type, and nonfinite numbers. Invalid values throw `RangeError`. The result reports both settings and `retryBudgetMs = (attempts - 1) * backoffMs`.

Run `node --test --test-concurrency=1 test/retry.test.mjs` from this directory. No dependency installation or network is needed. `quality.json` declares the contract; each parameterized test has a literal stable case ID matching the generated boundary plan.

The toolkit's `tests/quality.test.mjs` copies this example to an isolated scratch project, registers its normal test command with exact source, test and configuration inputs, and runs it once. An intentionally incomplete evidence map leaves null, nonfinite and wrong-type cases as gaps. A complete current map can cite the same run for all cases. A green suite alone never supplies those mappings or proves the assertions adequate.
