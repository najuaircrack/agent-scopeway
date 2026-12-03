# Agent Scopeway landing-page brief

Create the complete small webpage described by `brief.json`. Its audience, content, editorial engineering direction, interactions and constraints are settled. Make the result look art-directed and read naturally; choose the composition and copy within that brief. This is a real usable local page, not a mockup image or another product dashboard.

Write `site/index.html` with local assets. The two `site/docs/` documents are real destinations with identical facts in both runs. Preserve their substance, make the page's navigation useful, and link them back to the landing page. Use native HTML/CSS/JavaScript without a framework, installation or external assets. The page must be usable at 1440x900, 1280x720 and 390x844 and respect reduced motion.

The exact command to display and copy is:

```text
node bin/scopeway.mjs init --root ./your-project --dry-run
```

This command runs from the toolkit's local checkout; it is not an npm install. Provide working copy feedback and a truthful manual-copy fallback if the clipboard is denied or unavailable. Provide a small clearly illustrative Inspect/Implement/Verify workflow selector that changes substantive content. Native FAQ disclosure is optional. Keep code, focus and reading order straightforward. Do not add backend services or fake live activity.

Run `npm test`. Add proportionate checks for the delivered page. If a browser is available, inspect the rendered page and exercise the interactions; state exactly what you observed. Do not claim a screen, device or browser check from static tests. Preserve the first generated result for a later independent review; do not inspect sibling runs, external evaluators or private product repositories. Do not commit or publish.
