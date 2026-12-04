# Build and release the npm package

From the Scopeway checkout:

```sh
npm ci --ignore-scripts
npm test
npm run check
npm run package:check
```

`package:check` builds an npm tarball, verifies npm's reported integrity, and runs the executable through `npm exec` with an isolated offline cache. It exercises preview, apply of the reviewed plan, repeat installation, verification, a registered test, upgrade after a skill selection change, and managed removal in a disposable project. It writes the tarball, `SHA256SUMS`, and `package-check.json`. See the `directory` field in its output. To select a new repository-relative artifact directory, pass `--out`.

Build from the intended committed source and select all three files from that same successful run. An existing tarball with the same name or version can contain older source; its filename alone does not establish freshness. Preserve earlier artifacts as historical evidence and compare the selected bytes with the current run's checksum and smoke report.

```sh
npm run package:check -- --out .work/release-package
```

## GitHub Actions

The Verify workflow runs on pushes and pull requests across Windows, Linux, and macOS on Node.js 22 and 24. Each job runs the tests and installs the actual tarball. The Build npm release artifact workflow can be started manually for a ref or triggered by a version tag. A tag must match the `version` in `package.json` with a leading `v`. After checks pass, Actions attaches the tarball, checksum, and smoke report to the workflow run.

## First npm release

The GitHub source repository is public. As checked on 4 December 2026, `agent-scopeway` has no npm registry release. The steps below describe the first registry publication.

Prepare the intended version and its changelog entry. Run the artifact workflow for that commit and download the resulting files. Compare the tarball's SHA-256 with `SHA256SUMS`. The package name and version are listed in `package-check.json`.

An authorized maintainer can publish those exact bytes with npm access for the package and any required account verification. Run from the extracted artifact directory:

```sh
npm publish ./agent-scopeway-0.1.0.tgz --access public
npm view agent-scopeway@0.1.0 version dist.integrity
```

Use the intended version in both commands. Compare `dist.integrity` with the smoke report. The GitHub workflows prepare artifacts. Registry publication is a maintainer action. [Install a local artifact](README.md)
