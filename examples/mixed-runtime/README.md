# Mixed runtime example

The Node workspace includes real first-party `packages/contract` and `packages/report` modules. The independent Python producer lives in `api/` with its own manifest. Both sides use `fixtures/readings.json` to keep missing observations distinct from measured zero. A consumer includes zero in its average and excludes unknown values.

Run serially from this directory:

```sh
npm test
python -B -m unittest discover -s api/tests
```

Use `npm.cmd test` in PowerShell when its script policy blocks `npm.ps1`. Neither command installs packages. There is no shared cross-runtime lockfile. After toolkit setup, route the producer or contract file explicitly; discovery must include first-party `packages/` source. A contract change should inspect producer, fixture, validator, consumer, and both runtimes' checks.
