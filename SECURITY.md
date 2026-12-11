# Security

Agent Scopeway runs with the permissions of the local user or CI job that invokes it. Verification receipts and hygiene checks provide drift detection and review evidence; they are not a sandbox or cryptographic trust boundary. Rely on your agent host's sandbox and approval controls for execution isolation.

## Built-In Safeguards

- **No implicit shells:** Subprocess execution uses `child_process.spawn` with `shell: false`.
- **Repository-scoped paths:** File reads and writes reject absolute paths, `..` traversal, Windows reserved device names, and symlinks via `safePath`.
- **Zero runtime dependencies:** Only Node.js built-in modules are used at runtime.

## Reporting a Vulnerability

Do not open public issues with exploit details or credentials. Report vulnerabilities privately via GitHub's Private Vulnerability Reporting feature on this repository if enabled, or contact the maintainer directly before public disclosure.

Supported version: `0.2.x`.
