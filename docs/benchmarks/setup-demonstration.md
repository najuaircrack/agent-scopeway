# Independent local setup demonstration

Date: 3 December 2026. Toolkit snapshot: `0.1.0` working tree. Host: Windows, Node `24.15.0`. An independent implementation worker followed the original repository-setup skill against a new dependency-free project under the ignored `.work/setup-demonstration/` directory. This is an observed agent-assisted setup exercise, not a fresh Codex client experiment or proof of native menu discovery.

## Fixture and scope

The original project, Workshop seats, contains a package manifest, README, root and `src/` instructions, a pure reservation module, CLI caller, and four behavioral tests. Its normal operation reserves seats and reports the remaining capacity. It rejects noninteger quantities, invalid existing counts, nonpositive requests, and overbooking. Reserving the final seat correctly reports zero remaining.

The fixture has an independent Git root with uncommitted files, a preserved README working note, and a project rule requiring no commit or publication for local checks. No source-project files, identities, private configuration, customer data, credentials, downloads, or remote services are used. All commands below are relative to the package or fixture root; retained raw local evidence stays ignored because installation identities can contain machine paths.

## Observed setup

| Check | Observation |
| --- | --- |
| Inspect project and baseline | Read manifest, instructions, entry point, caller, tests, and Git status. Four project tests passed before setup. |
| Review dry run | `node bin/scopeway.mjs init --dry-run --root .work/setup-demonstration` found one JavaScript module and two package scripts, with no conflicts or warnings. No project command was executed by discovery. |
| Apply reviewed plan | Normal `init --plan` installed the runtime, four rule packs, nine selected original skills, nine generated namespaced native entries, repository loader, and narrow managed instruction/ignore blocks. |
| Preserve existing work | Manifest, README, scoped instructions, module, CLI, and tests retained their preinstall SHA-256 bytes. Root instructions and ignore content retained their original text alongside the managed additions. The README working note survived. |
| Installed verification | `node tools/scopeway.mjs verify` passed configuration, rule packs, selected skills, task records, and the receipt. The first receipt covered 82 managed entries. |
| Selected skill integrity | `node tools/scopeway.mjs skills verify --all` passed nine canonical entries and nine receipt-tied generated entries. `liveDiscovery` remained `not-tested`. |
| Source routing | `route --file src/seats.mjs` identified the root module and both `AGENTS.md` and `src/AGENTS.md`, with complete source/ownership metadata and no warnings. It did not read source bodies or execute commands. |
| Discovered project commands | `run test` executed the existing package test script with four passing tests. `run check` printed `{"reserved":7,"remaining":5}`. Both generated ordinary local command receipts with exit code zero. |
| Failure behavior | A separate probe ran the overbooking CLI, observed exit code 1, empty success output, and `Only 8 seats are available`. The probe passed because rejection was expected. |
| Repeat initialization | Installed `init --dry-run` proposed zero changes; installed `init` returned `changed: false` and retained configuration byte for byte. |
| Installed design guidance | `design brief` returned paths under `.scopeway/runtime/docs/`, and both requested files existed. |
| Task continuation | A read-only verification task moved from planned revision 1 to active 2 and checkpoint 3. A separate full resume retained all four required criteria, parent outcome, scope, release order, checkpoint, and executable next action. |

## Defects exposed and disposition

The initial installed `verify --full` failed with two documentation links to an omitted benchmark methodology file. The ordinary verifier and project behavior checks passed. The failures were reported to the integrator; the worker did not edit shared installer modules or hide the failed evidence. The corrected installer now exports that methodology. The integrator upgraded this same fixture, reran the full installed verification and completed the task at revision 8 while retaining the original failed submission in history.

Routing the plain source file also suggested the workflow-improvement skill from a generic workflow tag. It was explicitly a metadata suggestion, not a loaded skill or a command, but its relevance was weak for this ordinary module. This observation was sent to the integrator as a routing refinement, without treating it as an application failure.

The corrected ordinary CLI route uses a brief view, preserves complete selected acceptance and current owners, and includes applicable rule instructions without a separate detail call. After upgrade, full installed verification, selected skill integrity, the real project test and check commands, and expected overbooking rejection all passed. Repeat initialization again proposed zero changes and returned `changed: false`. All six original nonmanaged project files remain byte-identical to their preinstall identities; root instructions and ignore content retain their owned-block boundary.

## Evidence and limits

The ignored fixture retains the reviewed plan, apply result, baseline input identities, installed verification, routing, skill integrity, command receipts, repeat-install evidence, expected rejection result, and the canonical verification task. Project input preservation was checked against exact preinstall bytes. Discovery/command receipts initially identified the package manifest; the task submission must list the actual source and tests as evidence inputs as well.

No files were committed or published. No account settings, global tools, external services, application dependencies, or source repositories changed. Hash and metadata checks do not prove a live client discovered or invoked a skill. This worker inherited the implementation conversation, so the exercise is independent scope ownership with unfamiliar synthetic inputs, not a blind comparison, a complete human-free usability study, or an efficiency measurement. The paired fresh-session benchmark has a separate methodology and evidence.
