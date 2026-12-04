# Build and verify the local package artifact

From the Scopeway checkout:

```sh
npm ci --ignore-scripts
npm test
npm run check
npm run package:check
```

Users install Scopeway from the public repository link: their agent clones the source and runs its local CLI against the target project. No npm package is planned. `package:check` builds a local npm-format tarball solely to inspect and exercise the packed runtime in CI; it is not a registry release workflow. It verifies npm's reported integrity and runs the executable through `npm exec` with an isolated offline cache. It exercises preview, apply of the reviewed plan, repeat installation, verification, a registered test, upgrade after a skill selection change, and managed removal in a disposable project. It writes the tarball, `SHA256SUMS`, and `package-check.json`. See the `directory` field in its output. To select a new repository-relative artifact directory, pass `--out`.

Build from the intended committed source and select all three files from that same successful run. An existing tarball with the same name or version can contain older source; its filename alone does not establish freshness. Preserve earlier artifacts as historical evidence and compare the selected bytes with the current run's checksum and smoke report.

```sh
npm run package:check -- --out .work/release-package
```

## GitHub Actions

The Verify workflow runs on pushes and pull requests across Windows, Linux, and macOS on Node.js 22 and 24. Each job runs the tests and installs the actual tarball as a package-content smoke test. The Build artifact workflow can be started manually for a ref or triggered by a version tag. A tag must match the `version` in `package.json` with a leading `v`. After checks pass, Actions attaches the tarball, checksum, and smoke report to the workflow run for verification. The tarball is not published to a package registry.
