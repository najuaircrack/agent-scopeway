# General-purpose agent toolkit

Scopeway's core serves programming work across repositories. This milestone expands the bundled skill library while reducing discovery overhead. It does not declare a baseline-performance win. Existing unfavorable trials and the provider-refused comparison remain intact.

## Delivery plan and decisions

1. Bundle focused skills for feature delivery, test design, refactoring, performance, dependencies, CI, documentation, data, migrations and security, plus a pinned adaptation of NVIDIA's Skill Inspector.
2. Install canonical skill content locally. Load instructions only for a relevant task. Keep existing explicit skill selections during upgrades; a new installation receives the complete bundled library.
3. Expose one compact Codex toolkit entry by default. Preserve legacy individual discovery when that mode is selected or an existing configuration omits the new setting.
4. Provide bounded skill matching and integrity-checked loading. Keep ordinary list output small; expanded metadata remains explicitly available. Do not claim semantic understanding from keyword matching.
5. Remove mandatory routing ceremony for an already-understood small local change. Preserve project instructions, caller/test inspection and actual verification. Substantial or uncertain work still uses scoped routing and the canonical task engine.
6. Verify installation, routing, tamper refusal, native drift, removal and actual discovery bytes. Keep automated mechanism evidence separate from fresh-agent performance and user benefit.

The requested full toolkit does not authorize global installs, account changes, additional providers or background workers. Skill Inspector is bundled guidance with retained upstream licensing; the external Python scanner is a separate runtime. Missing scanner execution remains unobserved, not a passing security verdict.

## Acceptance boundary

The implementation must make the full default library available in an unrelated installed repository, preserve explicit legacy selections and project files, select relevant entries without dumping every body, and refuse a changed skill when loaded. New native discovery must be smaller than the previous nine-description surface; that measures metadata bytes, not agent tokens or productivity.

The parent outcome is a useful toolkit that beats the baseline at equivalent accepted quality. A later matched model study must establish that outcome. The current live-comparison blocker remains recorded in `general-purpose-review-20261204`; adding skills or passing toolkit tests does not satisfy it.

## Bundled capabilities

| Work | Skill IDs |
| --- | --- |
| Setup and task continuity | `repository-setup`, `task-planning`, `resume-handoff` |
| Implementation and maintenance | `feature-delivery`, `systematic-debugging`, `safe-refactoring`, `dependency-maintenance` |
| Checks and review | `test-design`, `verification`, `change-review`, `security-review`, `ci-troubleshooting` |
| Performance, data and documentation | `performance-profiling`, `data-workflows`, `database-migrations`, `documentation-maintenance` |
| Relevant platform and design boundaries | `backend-contracts`, `web-accessibility`, `native-boundaries`, `design-preferences` |
| Toolkit and authorized cooperation | `skill-inspector`, `skill-maintenance`, `workflow-improvement`, `parallel-coordination` |

All 24 canonical entries are available in a new installation; only relevant instructions should be loaded. Twenty-three entries are original MIT guidance. Skill Inspector is an Apache-2.0 adaptation from NVIDIA/SkillSpector commit `d695bf06922eabf07ba2c4bc0c91d4af932c512a`; its source identity, license and notices are recorded in the catalog. This is not a claim that the external scanner or its Python dependencies are preinstalled.

```powershell
node tools/scopeway.mjs skills match --query "design regression tests"
node tools/scopeway.mjs skills show test-design
node tools/scopeway.mjs skills verify
```

## Observed footprint and limits

The [installed footprint observation](../benchmarks/evidence/toolkit-20261204/footprint.json) compares a control with the previous nine selected IDs and individual native discovery against the 24-entry compact toolkit, using the same current installer in unrelated local fixture repositories. Native frontmatter decreases from 1,928 to 202 bytes, an 89.52% reduction in that measured surface. It does not measure the client's actual prompt, tokens, task latency or user benefit.

The compact 24-entry list is 5,950 serialized bytes. A performance query returns one match in 701 bytes and loads a 1,489-byte skill body when explicitly requested, instead of requiring a full-library read of 41,272 instruction bytes. These are observed fixture sizes, not mandatory instruction quotas or speed guarantees.

Installed tests cover normal commands, full verification, focused loading with an unrelated broken body, missing/tampered requested content, positive and confusable routing cases, native drift, legacy configuration, mode changes and removal preserving project files. No live invocation of the new compact skill or external SkillSpector scan is claimed. Retained unfavorable comparisons remain authoritative; the parent performance goal is still unproven.
