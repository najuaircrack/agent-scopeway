# Matched landing-page review

The requested deliverable is a small Agent Scopeway landing page in two independently generated forms: a baseline and an architecture-guided result. The user chose editorial engineering: warm paper, ink, one signal color, expressive serif headings and compact code details. This choice belongs to this trial and is not a brand default for other repositories.

The shared brief is `bench/fixtures/landing-page/brief.json`. Both arms receive the same brief, documentation, prompts, model, effort and time allowance. Both workspaces and the full treatment installation must be ready before either run starts. Use independent Git roots and fresh sessions. Only treatment receives Scopeway's installed instructions and toolkit; global client configuration remains a possible confound.

The primary visitor needs to understand the toolkit, inspect its local installation method and use a copy control. The workflow selector is explicitly illustrative. Real quickstart and evidence pages provide destinations and a return path. No published npm package, repository URL, adoption claim or measured gain is invented.

Review the actual first viewport and journey at desktop, short-laptop and phone sizes. Exercise copy success and denial, workflow switching, keyboard focus and local navigation. Retain both first outputs. Any later repairs must be labeled and distinguished from the generated result. Human visual preference remains separate from functional acceptance and measured cost; the architecture does not win by completing its own plan.

For the 4 December 2026 trial, the user's latest instruction replaces Astra with GPT-6.1 at ultra effort. Both arms use the installed coding model gpt-6.1-sol with model_reasoning_effort=ultra, the same ten-minute deadline and unchanged global client configuration. Keep any failed run and its usage visible; do not silently substitute another model or repair only one arm.

If a baseline fails or times out with confirmed process termination, the driver can finish only its untouched treatment workspace with `node bench/landing-review.mjs --live --resume --id RUN_ID --model SAME_MODEL --effort SAME_EFFORT`. Resume preserves the failed record, original preparation, prompt, fixture, model, effort and deadline. It refuses an active or completed pair, an unconfirmed process tree, changed shared inputs or a treatment page that already exists. A pair with any failed session is labeled `completed-with-failed-runs`; partial page files and green local tests do not turn a timeout into a completed session.
