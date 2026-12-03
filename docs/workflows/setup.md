# Agent-assisted setup

Read the repository's current instructions, scoped entry points, runtime manifests, current diff, protected paths, and existing workflow before changing it. Use the package CLI's installation dry run against the intended root. Preserve existing edits, independent lockfiles, and meaningful project rules. Include first-party source under `packages/`; exclude dependencies and generated output by their actual roles.

Review the proposed configuration, managed integration, command registry, selected skills, optional adapter, and file ownership. Resolve real policy conflicts or consequential missing decisions before their dependent changes. An already authorized nonconflicting setup proceeds without an extra approval round. Do not replace Git policy, install an unavailable model, add paid services, or broaden permissions.

Apply the reviewed local setup using the current documented CLI. After installation, the repository entry point is `node tools/scopeway.mjs`. Run its `verify`, inspect `skills list`, run `skills verify`, and exercise `resume`. Route a real project file and confirm the correct module/instructions/commands are returned. Repeat setup to check idempotency. Installation checks and application acceptance remain separate.

Register commands from observed project scripts or explicit project instructions using executable, arguments, and working directory. Saved prose and historical commands remain inert. Run an appropriate already authorized project check through the registered entry point, respecting heavy-job limits and preserving failed evidence.

Hand back the preserved policy, installed version and mode, actual check results, unavailable capabilities, update/removal path, and one useful project action. Installing files alone is not complete setup. Deployment, publication, account changes, and external communication retain their actual authorization boundary.
