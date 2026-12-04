# Agent adapters and support

The portable contract is readable repository instructions, skills and a local CLI. Filesystem agents can follow it without a hosted service. Integration support must distinguish generated files, local checks and actual client behavior.

| Adapter | Implemented surface | Evidence level |
| --- | --- | --- |
| Codex | Root/scoped `AGENTS.md`, compact toolkit or individual `.agents/skills` entry points, explicit CLI model and effort selection | Metadata integrity and live CLI comparisons. A treatment session read the compact entry and loaded named skills; automatic native skill selection remains unverified. [Observed use](../benchmarks/general-purpose.md#observed-agentrouter-result) |
| Other filesystem agents | Existing `AGENTS.md`, `docs/agent/README.md`, canonical local skills, same CLI | Portable file contract; each client's instruction loading must be checked separately. |
| Claude Code | Optional managed block in `CLAUDE.md` | Preservation, idempotency, conflicts, removal and interruption recovery tested; live client verification pending. |
| Cursor | Optional `.cursor/rules/scopeway.mdc` with `alwaysApply: true` | File lifecycle tested; live client verification pending. |
| GitHub Copilot | Optional managed block in `.github/copilot-instructions.md` | File lifecycle tested; live client verification pending. |
| Specialist roles | Optional pinned public Markdown import and repository-local Codex TOML | Source/hash/license validation; import never starts workers or grants memory/tools. |

Enable only the adapters used by the project through `.scopeway/config.json` and review the resulting upgrade plan. Existing unowned adapter files are never replaced silently. The [setup guides](../setup/README.md) explain conflict handling.

New Codex configurations set `adapters.codex.skillDiscovery` to `"index"`: one verified native entry dispatches to the installed skill library. `"individual"` exposes every selected skill separately. An existing Codex configuration without this setting retains individual discovery, and explicit skill selections remain unchanged. Switching modes uses the same managed upgrade, conflict and removal lifecycle. Metadata-size measurements are not actual model-context or performance measurements.

For example, set `adapters.claude.enabled`, `adapters.cursor.enabled` or `adapters.copilot.enabled` to `true`, then inspect `upgrade --dry-run` before applying the already-authorized change. All three default to disabled. Each adapter points to the same `AGENTS.md`, workflow guide, CLI and task store. Disabling one removes its unchanged owned file or block while preserving project instructions outside that block and unrelated sibling files. Modified managed content remains an explicit conflict.

Model-routing profiles describe capabilities and effort. Resolve them to models the current client and account actually support. A model picker response is availability metadata; an actual successful session is stronger execution evidence. No provider, API key or global account configuration is installed.

Automatic continuation uses ordinary task resume and explicit fresh-session orchestration in the benchmark runner. There is no background daemon that answers approvals or overrides a user pause. A production watcher requires a concrete supported host API, explicit authorization, scoped tasks, retry/budget limits and independent validation. This release preserves its workflow without claiming a universal daemon transport.
