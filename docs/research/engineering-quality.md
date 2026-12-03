# Engineering quality and verification research

Status: research synthesis, 3 December 2026. The accompanying [engineering pack](../../rules/engineering.json) contains 60 original, scoped rules. This document does not claim that a runtime implements them or that a benchmark has established improved agent performance.

The central requirement is working, readable code. Explanatory prose cannot replace implementation, tests or actual observations. A completed repair includes its affected consumers and recovery behavior. Verification should expose the relevant failure and grow only when the change reaches another boundary or project policy requires it.

## Scope and method

The review covered current root and scoped instruction contracts, native correctness guidance, module and API boundaries, workflow and command quality, debugging techniques, verification plans and improvement guidance from two private reference repositories. The implementation plan and current target agreement resolve the intended portable defaults. Source repositories were inspection inputs; this work changes neither source repository.

Retained conclusions exclude private identity, operational records, credentials, transcripts, incident histories, binary addresses, provider configuration and product-specific examples. No source prompts, code or private test-count claims are copied into the pack. Technology-specific rules become conditional profiles rather than requirements for every repository. The public source registry identifies local source families without exposing their locations; it is a synthesis trail, not a reproducible public audit of private sources.

Public primary references below were opened and checked on the research date. They supplement the local synthesis. Their advice is not evidence of this toolkit's implementation or effectiveness. The pack does not import their prose or code, and any later copied implementation or skill still needs its own provenance and license review.

## Local source families

### Source contracts

Root and scoped agreements consistently require reading current code, callers, types, tests and the diff; using the owning module; preserving runtime boundaries; and updating consumers when contracts change. Service guidance adds authoritative authorization, canonical data, idempotency, explicit capabilities and bounded search. Frontend guidance adds cancellation, stale-response rejection, truthful request states and recovery through actual controls. Shared host guidance keeps feature policy in its owner.

Portable coverage: ENG-001 through ENG-021, ENG-026, ENG-032, ENG-043, ENG-044, ENG-055, ENG-058 and ENG-059. Product state lists, fixed toolchains, private providers and presentation preferences are excluded.

### Source native

Native correctness guidance identifies ownership, lifetime, bounds, allocation failure, integer conversion, undefined behavior, thread affinity, synchronization, callbacks, generation checks, ABI provenance and relevant target verification. It requires supported APIs rather than invented layouts or constants. These constraints transfer to boundary code; per-language mechanisms remain project choices.

Portable coverage: ENG-007 through ENG-015, ENG-022 through ENG-027 and ENG-041 through ENG-046. Concrete layouts, offsets, wire values, hardware claims and shipped-target lists are excluded.

### Source verification

Verification guidance distinguishes tool readiness, source checks, builds, mocked tests, rendered observations, authenticated local behavior and real device or production evidence. It requires checks through the owning entry point, representative failure states, integration after combined edits, honest missing results and current evidence. Passing one slice does not satisfy outstanding acceptance.

Portable coverage: ENG-005, ENG-037 through ENG-051, ENG-057, ENG-059 and ENG-060. Private route matrices, command spellings, screenshots, deployment targets and recorded counts are excluded.

### Source debugging

Debugging guidance starts from a precise trigger, artifact and environment, traces the failed value or lifetime, compares a working path and tests a falsifiable hypothesis. Repeated failure requires revising the model. Readiness waits observe current conditions with timeouts. Improvement guidance requires the original failure, permitted counterexamples and a review of added cost.

Portable coverage: ENG-034 through ENG-038, ENG-052, ENG-055 through ENG-057. Historical sessions and claimed upstream timing gains are excluded.

### Source tooling

Workflow and tool guidance requires explicit executable arguments and working directories, one state owner, optimistic revisions, atomic writes, defined resource claims, controlled output and recovery after the old writer stops. Evidence reuse depends on relevant inputs. Scratch cleanup preserves active consumers and unfinished evidence. Configuration and installation must preserve existing work.

Portable coverage: ENG-012, ENG-016 through ENG-019, ENG-025 and ENG-027 through ENG-033, ENG-048, ENG-050 through ENG-054 and ENG-060. Local command registries, host-specific names, storage paths and machine limits are generalized.

## Primary public references

| Source | Verified contribution | Practical limit |
| --- | --- | --- |
| [Code review guidance](https://google.github.io/eng-practices/review/reviewer/looking-for.html) | Review design, complexity, behavior and useful tests; keep comments for reasoning code cannot convey. | Review judgment does not justify a new framework or mandatory ceremony. |
| [File system API for the minimum runtime family](https://nodejs.org/docs/latest-v22.x/api/fs.html) | Concurrent file mutations require coordination; cancellation may leave writes; close handles explicitly and handle operation errors. | A rename does not establish durability or a distributed transaction on every filesystem. |
| [Child process API](https://nodejs.org/api/child_process.html) | Arguments, working directory, shell hazards, spawn/exit/close distinctions and descendant lifetime matter. | Current documentation may include newer APIs; inspect supported installed versions. |
| [Browser testing guidance](https://playwright.dev/docs/best-practices) | Test visible behavior, isolate state and await retrying assertions. | Mocked dependencies establish controlled local behavior. |
| [Native resource and concurrency guidance](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) | Scoped ownership and careful callbacks under locks reduce lifetime and reentrancy defects. | Language rules require a compatible project profile. |
| [Retry and idempotency design](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) | Explicit operation identity, parameter mismatch handling and coherent mutation make retries predictable. | Retention, atomicity and response semantics depend on the service contract. |

## Applicability and conflicts

Rules are selected by their `appliesTo` tags and `when` condition. `required` expresses an invariant inside that condition; it does not mean every project must run every check. `recommended` requires engineering judgment. The portable pack does not mandate a particular language standard, warning flag, database, framework, comment count, worker count or Git action.

| Local tension | Portable resolution |
| --- | --- |
| Blanket comment prohibition versus comments for platform constraints | The current request resolves the default: implement clear code; retain notices and directives, permit brief non-obvious explanations, place substantial rationale in docs, and respect an applicable stricter target rule. |
| Broad release checklists versus routine affected verification | Ordinary work runs focused failure checks and reached boundaries; release acceptance uses the separate release contract. |
| Rebuild everything versus preserve constrained-machine resources | Reuse evidence only when its relevant source, configuration, dependency, artifact and integration inputs are established unchanged. |
| Mandatory fresh graph versus current source fallback | Freshness controls how much a graph can establish; current source search remains available. |
| Compiler success versus device or service success | Keep evidence classes distinct and leave unavailable acceptance pending. |
| Immediate scratch cleanup versus failure recovery | Clean exact owned disposable output only after consumers stop and necessary evidence is retained. |
| Commit every completed change versus commit only when requested | Inherit the target repository and current user Git policy. This engineering pack grants no commit, push, publish or deployment authority. |
| Fixed platform rules versus portable engineering | Enable native, protocol, service, browser and installer rules only at affected boundaries. |

Quality review resolves normal implementation uncertainty through source and checks. It does not add an approval round. A missing consequential requirement, conflicting ownership or actual lack of authority blocks only dependent work. A failed check calls for diagnosis, while unmet required acceptance remains unfinished.

## Verification cases for implementation

These are acceptance cases for implementing the pack and workflow, not claims that tests already exist. Use original synthetic fixtures without private data. Several cases may share one meaningful test; do not create a separate test simply to mirror each rule's wording.

| Case | Required observation | Rules |
| --- | --- | --- |
| Complete bounded repair | The original trigger fails before the repair, passes after it and preserves a nearby working path. | ENG-001, ENG-002, ENG-034, ENG-035, ENG-037 |
| Code-first review | A patch with only success text or a TODO cannot satisfy executable acceptance; necessary notices survive. | ENG-005, ENG-006 |
| Changed contract | A producer shape change updates the actual consumer, fixtures and failure handling. | ENG-010, ENG-016, ENG-039, ENG-047 |
| Untrusted input | Negative length, unknown enum, invalid date and over-limit counts fail locally before an effect; allowed boundaries remain usable. | ENG-009, ENG-011 through ENG-015 |
| Repeated operation | Duplicate and delayed requests preserve one effect; reuse with changed intent fails clearly. | ENG-017 through ENG-019 |
| Authority changes during await | Revocation or identity reuse prevents a resumed callback from mutating the replacement object. | ENG-020, ENG-025, ENG-026 |
| Resource lifetime | Failure after partial acquisition, repeated shutdown and reentrant callbacks preserve ownership without leaks or deadlock. | ENG-022 through ENG-025 |
| Competing state writers | One expected revision wins, the stale writer changes no bytes and valid prior state survives interruption. | ENG-027, ENG-028 |
| Ownership recovery | An active owner cannot be reclaimed; stopped-owner recovery retains criteria, failed evidence and next action. | ENG-029, ENG-051 |
| Command execution | Spaces and metacharacters remain literal, spawn failure differs from nonzero exit, and a surviving child remains visible. | ENG-030, ENG-031 |
| Missing source graph | Current source remains discoverable with freshness and omitted coverage reported. | ENG-032, ENG-033 |
| Eventual readiness | A delayed state passes through an awaited condition; a never-ready state times out with a diagnostic. | ENG-036, ENG-042 |
| Isolated integration | Tests cannot deliver externally, cannot inherit another test's state and exercise actual failure and recovery controls. | ENG-040, ENG-041, ENG-059 |
| Evidence invalidation | A changed transitive input invalidates a prior result; unchanged established inputs reuse it. Missing device evidence remains pending. | ENG-043, ENG-048 through ENG-051 |
| Proportionate fast path | A simple prose correction receives link/diff review without creating a test framework or running unrelated builds. | ENG-038, ENG-053, ENG-056 |
| Installation lifecycle | Repeated setup is unchanged; changed-after-plan and edited-managed-file conflicts preserve user changes through interruption and removal. | ENG-027, ENG-054, ENG-060 |
| Bounded authorized search | A small returned set cannot hide an expensive scan; forbidden records fail at lookup and destination. | ENG-012, ENG-020, ENG-058 |
| Public claim review | A fixture result cannot become a live-platform claim; unknown telemetry stays unknown and failed attempts remain visible. | ENG-049, ENG-050, ENG-057 |

## Gaps and implementation boundaries

The pack is guidance until the runtime routes relevant rules and collects real evidence. It should not claim automated proof of maintainability, absence of data races, truthful actor identity, security, or eventual user satisfaction. Cooperative file claims can detect ordinary collisions; they do not defend against a malicious local writer or coordinate every machine.

The evidence model must cover relevant transitive inputs, not merely a listed-file hash. Atomic replacement needs explicit platform support and interruption tests; persistent durability needs stronger guarantees than successful write or rename. Process cancellation must account for platform-specific descendants and uncertain termination. Safety-sensitive native work requires supported target evidence, unavailable in a generic JavaScript fixture.

The installer must preserve target policies and offer conflict handling without inventing authority. Rule routing needs positive and negative trigger cases so a documentation edit does not load a native or release checklist. Static wording checks cannot certify agent persistence or better engineering outcomes; later paired experiments must evaluate actual behavior with unchanged acceptance and honest measurement limits.

No source-repository edit, external publication, deployment or paid service is part of this research. The next implementation step is to wire selected rules into the task and verification contracts, exercise the cases above, and retain unsupported guarantees as explicit limits.
