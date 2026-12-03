# Security and delivery research

Research completed 3 December 2026. This is a reusable rule inventory for the [implementation plan](../implementation-plan.md), not a certification of any product or deployed environment. The machine-readable result is [security.json](../../rules/security.json): 44 rules and 20 named sources.

## Method and transfer boundary

The review read the relevant root and scoped agreements, API/domain guidance, async lifecycle contracts, protocol boundaries and current release-policy sections in two read-only reference architectures. It retained techniques and reconciled scope. Source-project identity, exact operational records, private paths, brands, runtime credentials, account data and historical sessions are excluded. No source repository was modified. No runtime, deployment, account, secret-store or customer-data inspection was performed.

Public guidance was checked against primary OWASP, Node.js, Git, npm, GitHub and payment-provider documentation. Rules are written originally rather than copied from those documents. Source links identify support for the relevant technique; they do not establish that a particular implementation is secure. The toolkit's original installation, recovery and acceptance policies are attributed to its own plan.

## Findings and rule coverage

| Boundary | Rules | Transferable requirement |
| --- | --- | --- |
| Authority and untrusted content | SEC-001–004 | Current authority controls actions; retrieved text remains data; private material and secrets stay inside their owners. |
| Processes, paths and durable files | SEC-005–012 | Structured execution, bounded output, contained paths, owned cleanup, stale-write rejection, honest coordination and reversible installation. |
| API and lifecycle authority | SEC-013–017 | Per-object authorization, explicit public routes, server-owned transitions and identity revalidation after waits. |
| Validation and information exposure | SEC-018–024 | Canonical boundary validation, parameterized queries, contextual encoding, validated files, constrained fetches, private responses and bounded audits. |
| Transactions and remote operations | SEC-025–030 | Atomic invariants, stable retry identity, authenticated deduplicated events, authoritative payments and explicit reconciliation of uncertainty. |
| Data and protocol evolution | SEC-031–035 | Versioned migration, restorable recovery, authoritative wire/ABI definitions, capability negotiation and reviewed crypto. |
| Dependencies and delivery | SEC-036–041 | Pinned dependencies, least-privilege CI, immutable artifact identity, compatible rollout, target verification and inherited Git policy. |
| Evidence and implementation quality | SEC-042–044 | Proportional checks, honest completion, readable enforcement and risk-specific routing. |

Security belongs in the owning boundary. A hidden button is not authorization; a search result is not authority to open its destination; a provider receipt is not proof that local fulfillment completed; a successful compile is not device or deployed-runtime evidence. The same ownership principle handles a delayed callback: a reused numeric slot does not establish the original session.

Uncertain external outcomes need a first-class state. Blind retry can duplicate a payment or destructive operation. A stable operation binding plus reconciliation lets recovery establish what happened without pretending that timeout means failure. Signed callbacks also require deduplication and ordering-aware transitions.

Installation is a mutation of someone else's working tree. A reviewed plan must bind to the exact input bytes, preserve unowned content and use the installed base for later merge or removal. A transaction journal is recovery evidence; it must never become authority to overwrite a user edit made after interruption. Lockfiles and claims remain cooperative local coordination, not a security sandbox.

## Reconciled scope

| Conflicting or overbroad policy | Portable treatment |
| --- | --- |
| Commit everything versus commit only on request | Inherit the target repository and current user policy; never infer push or publication permission. |
| All cleanup is immediate versus all scratch is retained | Classify ownership and lifecycle, retain unfinished recovery material, remove exact stopped disposable output only. |
| Every change needs all release gates | Apply release requirements when preparing or activating a release. A small reversible edit uses the affected normal entry point and failure state. |
| No comments anywhere versus extensive defensive narration | Make readable working code and tests carry enforcement. Preserve directives, licenses and concise non-obvious reasons; put larger rationale in docs. |
| Local claims or receipts prove trust | Treat them as coordination and traceability only, with explicit local-writer limitations. |
| One project's wire IDs, deployment paths or payment values are universal | Derive values from the target project's authoritative contracts and actual provider configuration. |
| Action SHA pinning is the only dependency protection | Prefer the host's supported workflow dependency lock mechanism, or immutable verified references when that mechanism is unavailable. |

No new universal threat-model workshop, penetration test, complete dependency audit, restore drill or approval round is attached to trivial work. Every rule includes a trigger and observable verification. Sensitive authorization, payment, migration, recovery, binary parsing and release changes justify the corresponding deeper checks. Negative controls should show that both the prohibited case is blocked and a legitimate neighboring case still works.

## Primary-source checks

- [OWASP authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) supports denial by default and checking the specific access boundary.
- [OWASP input validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [SQL injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) and [XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) distinguish validity from interpreter-specific defenses.
- [OWASP path traversal](https://cheatsheetseries.owasp.org/cheatsheets/Path_Traversal_Prevention_Cheat_Sheet.html), [file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [SSRF](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) support concrete filesystem and network boundaries.
- [Node.js process execution](https://nodejs.org/docs/latest-v22.x/api/child_process.html) explains shell interpretation, argument vectors, working directories and subprocess lifecycle. [Filesystem APIs](https://nodejs.org/docs/latest-v22.x/api/fs.html) do not make concurrent writes safe by themselves.
- [Stripe retries](https://docs.stripe.com/api/idempotent_requests) and [webhooks](https://docs.stripe.com/webhooks) provide a concrete provider contract for stable retry intent, signed original bytes, duplicate delivery and event ordering. Other providers must use their own contract rather than assumed identical semantics.
- [Git status](https://git-scm.com/docs/git-status) provides stable machine-readable porcelain and NUL-delimited filenames; preserving a dirty tree remains the toolkit's responsibility.
- [npm CI](https://docs.npmjs.com/cli/v11/commands/npm-ci/) preserves manifest and lockfile consistency. [GitHub secure-use guidance](https://docs.github.com/en/actions/reference/security/secure-use) currently prefers workflow dependency lockfiles where supported, with immutable references as the fallback. Runner and token privilege remain separate concerns.
- [OWASP prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html), [logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), [sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [REST](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) and [crypto storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html) support their narrowly routed boundaries.

## Integration and limits

The catalog is guidance with executable acceptance targets; it does not claim that every guard already exists. The integrator should route by affected modules, tags and actual failure modes, keep stable rule IDs in task acceptance, and add behavioral checks to the owning implementation. Catalog presence or comment text is not enforcement.

The installer work should directly exercise SEC-005–012, SEC-031–032 and SEC-043–044 with original fixture repositories. It needs unchanged repeated init, pre-apply drift rejection, user-edit preservation, linked-path rejection, interrupted transaction recovery and removal ownership. Public package review should exercise SEC-003, SEC-036 and SEC-038 against the actual exported file list.

Research blockers: none. Runtime and deployment behavior remain outside this research result. Additional platform-specific protocol or provider rules should be selected only for a concrete consumer and verified against that consumer's pinned contracts.
