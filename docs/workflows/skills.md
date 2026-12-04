# Skill selection, integrity, and maintenance

New installations bundle the [default toolkit](../skills/toolkit.md). Domain guidance applies within its task and project authority. Existing explicit `skills.selected` values survive upgrades.

Use `node tools/scopeway.mjs skills match --query "current task"` for at most three keyword/phrase matches by default, then `skills show <id>` for an integrity-checked entry. Ordinary routing already supplies applicable references, so a second discovery call is unnecessary when those are sufficient. A known small local edit can use the normal source/diff/check path directly. An unmatched request does not require a new skill or a full-library read.

`skills list` prints IDs, descriptions and origin. Use `--full` for source pins and file hashes, and `--all` for all entries in the local package or pinned runtime. `skills show` verifies the requested entry, its supporting files and notices before returning its instructions. Keyword matching routes to likely guidance.

The canonical installed source is `.scopeway/runtime/skills/catalog.json` and its selected entry files. Before installation the package's `skills/catalog.json` is used. A missing installed catalog is an error rather than a silent switch to package defaults. The catalog records SHA-256 bytes, licenses, tags, optional phrases and positive/negative cases. Original and adapted authorship are explicit; no upstream import is implied by a citation.

Filesystem routing makes selected files readable to an agent. New Codex configurations use `adapters.codex.skillDiscovery: "index"`, exposing one `.agents/skills/scopeway-toolkit/SKILL.md` entry for focused discovery. Set `"individual"` to generate a namespaced entry for each selected skill. Existing configurations that omit this property retain individual mode. Receipt identities and canonical dispatcher bytes detect native drift; a generated file still does not prove live client invocation.

To intentionally expand an older installation, merge the desired IDs from the new release's `skills/catalog.json` into that project's `skills.selected`, select a discovery mode, and review `upgrade --dry-run` from the new release before applying it. Do not install globally or change account settings. Minimal runtimes retain references to unbundled full-checkout examples as explicit text; they do not silently copy archived artifacts or claim those links exist locally.

The bundled `skill-inspector` is adapted from NVIDIA SkillSpector at the recorded immutable revision, with retained `LICENSE.txt` and `NOTICE.txt`. It combines optional external scanner evidence with source review. The scanner engine and Python dependencies are not bundled. Missing scanner execution, network access and optional model analysis remain explicit boundaries; catalog integrity is not a security verdict.

For a new skill, define the task, confusable negative cases, and the non-obvious guidance that changes decisions. Keep the entry concise. Use supporting files only when they have a concrete consumer and are routed from the entry. Prefer instructions to scripts unless deterministic behavior warrants code; execute and verify new helpers when authorized. No competing journal, plan, updater, bootstrap, or imported permission rule is installed.

For an import, select immutable source paths and review the actual license and notices. Record upstream URL/revision/path/hash, local hash, adaptation reason, helper review, and retained notice paths. A popularity count or a repository license label is insufficient evidence about a selected file. Defer ambiguous imports. Verify containment before reading or copying paths. Native copies remain generated artifacts from one source.

Update only after an observed gap. Preserve existing adaptations, change the smallest owning source, refresh exact hashes, test the original failure and a counterexample, and retain a reviewable rollback. Positive/negative cases are evaluation inputs, not evidence that an agent has actually been tested. Run real sessions for behavioral or efficiency claims; keep failed cases, usage completeness, and acceptance separate.

The collection verifier checks metadata, selected IDs, hashes, frontmatter, supporting files, notices, contained paths, and receipt-tied native entries. It is cooperative integrity tooling, not a trust root, execution sandbox, legal certification, or proof of good decisions. A repository owner able to replace both bytes and hashes can change the collection; review provenance and diffs as well.
