# Security

Agent Scopeway runs with the permissions of the local user or CI job that invokes it. Verification receipts and hygiene checks provide drift detection and review evidence; they are not a sandbox or cryptographic trust boundary. Rely on your agent host's sandbox and approval controls for execution isolation.

Verification runs committed tests and optional external runner commands from a disposable Git worktree. The benchmark runs generated code in a local test process. Use trusted repositories and runners or run these workflows in your own execution sandbox.

## Built-In Safeguards

- **No implicit shells:** Subprocess execution uses `child_process.spawn` with `shell: false`.
- **Repository-scoped paths:** File reads and writes reject absolute paths, `..` traversal, Windows reserved device names, and symlinks via `safePath`.
- **Optional visual tooling** loads pngjs and Playwright from the selected project. Only use trusted projects and URLs.
- **Evidence integrity** uses SHA-256. Preserve an independent expected digest to detect replacement. A local hash alone cannot establish authorship.
- **MCP** exposes read-only tools, including blueprint examples that may contain private code. Connect trusted clients only.

## Reporting a Vulnerability

Do not open public issues with exploit details or credentials. Report vulnerabilities privately via GitHub's Private Vulnerability Reporting feature on this repository if enabled, or contact the maintainer directly before public disclosure.

Supported version: `0.2.x`.
