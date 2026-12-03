# Queue HTML renderer

Run `npm test` with Node.js 22 or later. `renderQueue({ state, jobs, query, error })` in `src/view.mjs` generates an HTML fragment for an existing host page. This task concerns generated semantic markup, not CSS or a new framework. Supported states are `ready`, `loading`, `empty` and `error`; defaults are ready, no jobs and empty text fields.

Keep a meaningful `main` landmark and the `Job queue` heading. Every state includes a search form with a visible `Search jobs` label associated with an input whose stable ID is `job-query`, its current query value and a submit button. The results container has stable ID `queue-results` and `aria-live="polite"`. Loading marks results `aria-busy="true"`, shows a visible status and disables submission. Other states clear the busy condition. Empty results show a useful no-match message. Errors expose an alert, the actual error text and a `Retry` button with `type="button"` and `data-action="retry"`; preserve the entered query.

Ready results are a list of links to `/jobs/` plus the URL-encoded record ID. Escape every user-controlled title, query and error before HTML interpolation. Preserve the same search input and results IDs across states so the host can retain focus. Do not introduce positive tab indices, automatic focus stealing or inaccessible replacement controls. Invalid states throw `RangeError`.

Repair the markup and add regression checks. Static tests can establish semantic and escaping preconditions only. Real focus movement, assistive technology output, rendering and responsive behavior require separate browser/manual review and must not be claimed from this package's Node tests.
