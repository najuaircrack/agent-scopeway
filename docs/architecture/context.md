# Discovery and bounded context

Discovery reads project manifests and ordinary-file metadata, inventories eligible source paths, and reports declared commands. It does not read application source bodies, execute scripts, install dependencies or build an index. A declared command remains unverified until the normal command runner observes its result.

The context layer routes relevant instructions, modules, task contracts, cooperative owners, rule references and skill suggestions. Search and graph indexing read source explicitly under their separate bounds. The runtime uses Node built-ins and needs no external search executable or graph service.

## Interfaces

| Export | Input | Result |
| --- | --- | --- |
| `discover(root, options)` | Optional configuration and inventory limits | Versioned project metadata, modules, commands, instructions, source paths, coverage and warnings. |
| `route(root, options)` | File, module, task, query, limit and byte budget | An asynchronous bounded context packet. |
| `search(root, options)` | Selected path or paths, literal text, result limit and byte budget | Matching source locations with explicit omissions. |
| `graphStatus(root)` | Repository root | Missing, current, stale, unverified, invalid or unavailable graph state. |
| `graphIndex(root, options)` | Optional module ID or source path as scope | Explicit local relative-import index generation. |
| `graphQuery(root, options)` | Query, from, to, operation and byte budget | Bounded query, explain, directed path or reverse-impact navigation. |

Discovery follows [its JSON schema](../../schemas/discovery.schema.json). Installed commands use the project's thin entry point, such as `node tools/scopeway.mjs`; run its help for the installed CLI's argument format. These exports never interpret a saved task command as an instruction to execute it.

## Source selection

Manifests identify modules in their actual directories. The supported metadata detectors include Node packages, Python, Rust, Go, PHP, Java, native build files and .NET project files. Only Node package scripts currently become discovered executable registrations. Other languages receive source and module routing; their checks must be registered from observed project guidance.

Every discovered Node registration has executable `npm`, arguments `['run', scriptName]` and the module's explicit working directory. The command runner owns platform-specific npm resolution. Discovery does not interpolate script bodies into a shell command. Long command IDs receive a stable hash suffix, and colliding normalized module IDs retain distinct identities.

There is no blanket exclusion for `packages`, `sdk` or `runtime`. A project can keep first-party code in those directories. Explicit protection and generated-path configuration distinguishes real source from dependency caches or build outputs. Layout names alone do not certify ownership: setup should review the observed module map and declare any additional private, dependency or generated paths.

Known dependency and toolkit directories, private-key and database formats, environment credentials, saved sessions, transcripts, archives and task history stay outside ordinary source discovery. Directory symlinks are not followed, and hard-linked source files are refused. Explicit source selectors still enforce containment and protection rules.

Nested repositories are omitted with an incomplete-coverage warning unless their exact root is selected explicitly. Independent repositories do not gain shared task locking merely because their paths are selected. Non-Git projects use the same filesystem discovery.

`source.roots` narrows source inventory. Applicable ancestor manifests, lockfiles and instructions remain visible so a source-only root does not hide its project command declarations or resolution inputs. Search keeps its selected paths exact and does not add ancestor files to search results.

Inventory limits cover entries, files, depth, size and time. Metadata reading also caps manifests, aggregate bytes and command declarations. A skipped oversized file, missing root, nested repository or exhausted limit makes coverage incomplete. Exclusion counts are distinct from incomplete traversal. Invalid manifest warnings identify the path without echoing its body.

## Routing and ownership

Routes rank local metadata and explain the match. Exact files and modules take precedence over query words. A selected module's language and keywords help select applicable rule summaries and skill suggestions; the rest are counted as omitted candidates. A rule summary includes its ID, title, condition and a `scopeway rules show ID` detail action. Full rule packs stay out of routine route output. Suggestions do not launch workers, acquire claims or register a skill with a host.

The CLI uses the brief view by default; add `route --full` for expanded diagnostics. The programmatic API retains its full routing view by default, with `compact: true` or `brief: true` selecting the smaller view and `full: true` explicitly expanding it. A brief route carries at most three applicable rules with their instructions and verification inline, favors engineering requirements over general process guidance for code changes, and always retains the before-edit inspection requirement when that rule pack is selected. A budget too small for the selected inline guidance is refused rather than silently dropping it. Module and coverage diagnostics are summarized, with counts and an expansion action. Complete selected task acceptance, parent scope and current owners remain intact in either view.

Skill suggestions come from the canonical catalog API and require matched task tags. An ordinary JavaScript file does not imply installation, workflow improvement or design work. Installed references point into `.scopeway/runtime/skills/`; a malformed catalog returns an explicit warning and no fabricated availability claim. Content integrity and native discovery remain separate checks.

UI routes prioritize scoped composition during implementation, control semantics and reflow during verification, and rendered journey/state review during review. The task-specific `design brief BRIEF_JSON` packet carries the approved facts, direction, interaction outcomes and negative controls without reopening settled preferences or reading unrelated guidance. It begins with rendered observations unobserved. The [landing comparison](../benchmarks/landing-review.md) exercises the resulting workflow without promoting its chosen palette or one pair's visual preference into a universal design rule or a measured efficiency claim.

This brief view responds to an observed pilot cost: repeated detail lookups and broad process suggestions can add commands and context without improving a bounded coding outcome. Its expected benefit is fewer routing bytes and fewer `rules show` round trips while preserving acceptance and pre-edit guidance. That is an improvement hypothesis, not a measured agent efficiency claim. A paired rerun must establish any model-level saving; the regression fixtures establish only that the packet is smaller and retains its required information.

For each selected source ancestry, explicit toolkit routing prefers a nonempty `AGENTS.override.md` over `AGENTS.md`. It never reads global host instructions. This is an explicit reading route; it does not establish which instruction files a running host automatically loaded. Host-native discovery needs its own adapter checks.

Routing by task uses the ancestry of its file and directory claims. An explicit file or module narrows the instruction paths. The route lists registered checks for the selected scope and prioritizes command IDs bound to required task criteria. It reports unregistered proof commands and missing registered inputs. A command suggestion is registry metadata. Run the applicable check explicitly and inspect the resulting receipt.

An exact file with no module entry remains visible and receives ancestry and ownership checks. All current overlapping owners are retained, including active and review claims. Root-module routes retain every current source owner. Owner labels and claims are cooperative metadata, not authenticated identities or permissions.

The router uses the canonical task engine. Corrupt records or an oversized owner inventory cause an explicit refusal instead of a false unowned result. Its metadata precheck bounds the owner store to 1,000 records and 64 MiB before loading complete records.

A task route carries full criterion outcomes, current status, scope, parent objective, current milestone, release order, latest amendment, dependencies and next action. It omits chronological event history. Required contract and owner information cannot be silently trimmed to fit a budget: the command refuses the undersized packet and explains how to increase the budget. Optional module, rule and skill candidates can be reduced with exact omission counts.

Proof-bound criteria also carry their named command IDs and exact source/test/data inputs in full task routes and compact resume. The context route does not treat a passing claim as execution. `task verify` inspects the bound receipts and current inputs without executing historical commands; the canonical completion gate makes the acceptance decision. Profile and dataset sources in a governed design brief must belong to a required proof-bound criterion. The unfamiliar example's complete packet stays within the ordinary 10,000-byte default budget without dropping instructions.

## Literal source search

Search uses a bounded local literal scan. It needs no shell or external executable, so punctuation such as backticks, dollar signs and semicolons remains ordinary query text. Output names the file, line, column and a bounded snippet near the match.

Result count, output bytes, total read bytes, per-file size and elapsed time are bounded. The packet distinguishes omitted matching lines, files not searched, oversized files, binary input and incomplete inventory. A shortened snippet has `textOmitted: true` and cannot masquerade as full source. A missing selected file is an incomplete result with a reason, rather than a successful empty search.

## Optional graph

The built-in engine is `scopeway-relative-imports-v1`. It approximates literal relative imports in JavaScript and TypeScript. It supports extensionless paths, local index files and common emitted JavaScript to TypeScript source mappings. Other file types can participate in fingerprints and node lookup, but their imports are not parsed. Coverage lists unparsed extensions and unresolved relative imports.

The engine does not resolve package aliases, dependency packages, dynamic framework dispatch or runtime-computed imports. Regex extraction can be approximate, so confirm every relevant edge in current source. A missing static path does not establish that two runtime behaviors are unrelated.

No query builds a graph. Missing, stale, corrupt, incomplete or unavailable graph states return a scoped source-search action. Configuring an external engine without an installed adapter reports unavailable rather than installing it or pretending that the built-in engine matches its behavior.

Explicit indexing fingerprints source bytes and path identities, applicable ancestor manifests and lockfiles, source protection and generation policy, root selection and engine version. It captures the inputs again before publication and refuses a changed or incomplete snapshot. Stored graph integrity covers nodes, edges, input identities, scope and coverage. Freshness detects edits, additions, deletions, policy changes, resolution-input changes and damaged graphs. It is conservative navigation evidence, not a lock against concurrent edits or authenticated proof.

Generated graph data lives at `.scopeway/graph.json` or an explicitly configured JSON path under `.scopeway/graphs/`. Other output locations are refused so graph generation cannot overwrite application source or installation configuration. Identical valid indexes are left unchanged. Graph files are disposable derived views; task acceptance and decisions live elsewhere.

Query and impact matches are bounded with omission counts. A directed path remains complete or requires a larger explicit budget. Symbol names are not invented: this engine navigates source paths, with a basename shortcut only when unambiguous.

## Evidence and limits

The discovery and context tests exercise first-party packages, no source reads during discovery, unexecuted command declarations, protected paths, links, bounds, malformed metadata, native manifests, nested repositories, unmapped ownership, full acceptance, literal punctuation, graph paths, stale inputs, damaged indexes, unsupported languages and output containment.

Those tests validate the local contracts. They do not establish runtime behavior of a target application, automatic registration in a live host, or a measured improvement in agent correctness, cost or persistence. Fresh-agent and paired benchmark evidence remains separate.
