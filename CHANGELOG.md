# Changelog

## Unreleased

- Keep local task journals out of Git by adding their directory to managed installation ignore rules.
- Repair the task schema and align configuration schema constraints with the runtime; verify schema integrity as part of repository checks.
- Correct publication status and adapter evidence wording, and require release artifacts to be selected from the current package-check result.

## 0.1.0

Initial release candidate with portable installation, durable tasks, scoped context, design guidance, command receipts, and optional adapters. Source is public on GitHub; `0.1.0` remains unpublished on npm as checked on 4 December 2026. The package build verifies the real npm executable through install, upgrade, and removal. GitHub Actions builds a verified tarball, checksum, and report for a selected ref. [Release workflow](docs/setup/release.md) · [Benchmark evidence](docs/benchmarks/README.md)
