# Independent landing-page comparison

This review retains two original landing pages generated in separate GPT-6.1 Sol sessions at ultra effort. Both received the same settled product facts, editorial direction, prompt and ten-minute allowance. Both independent Git roots and the treatment installation were ready before either timed session. Only the treatment received Scopeway's installed workflow.

Run the local comparison from the toolkit root:

```powershell
node examples/page-review/serve.mjs
```

Open `http://127.0.0.1:4189`. The viewer applies the same desktop, short-laptop or phone dimensions to both frames. Open either original page directly for a full-size interactive review. The original files also work from disk; browser clipboard policy can differ on `file:` URLs.

- [Baseline original](baseline/index.html)
- [Scopeway original](scopeway/index.html)
- [Comparison measurements](results.json)
- [Report and limitations](../../docs/benchmarks/landing-review.md)

The baseline reached its deadline after producing a page. Its normal tests and independent browser behavior can still pass, but the session remains a timeout and missing token usage remains unknown. The stopped baseline was not rerun. The driver resumed only the original untouched treatment workspace with the same settings and deadline.

`results.json` records session outcomes separately from local tests and independent browser observations. It also records SHA-256 identities of all retained site files. The builder verifies those copies against their first generated directories and refuses to replace a changed original with a repair.

## Reproduce the local browser review

With an installed Chrome or Edge browser, run:

```powershell
node examples/page-review/review.mjs
```

Set `CHROME_PATH` if the browser is installed elsewhere. This uses Node built-ins and Chromium's debugging protocol without installing dependencies. It checks the three viewports, clipboard success/denial/unavailability, retained keyboard focus, substantive workflow switching, local documentation return paths, JavaScript exceptions and external asset requests. Clipboard branches use controlled implementations of the browser Clipboard API. A native-button control validates keyboard-event dispatch before any product interaction is graded.

The review is not a physical-device or accessibility certification. Its evolving test implementation and the initial invalid keyboard-automation attempt are retained transparently with the protocol. Human visual preference and a single pair do not establish general quality or efficiency gains.

With the comparison server running, `node examples/page-review/check-viewer.mjs` checks the viewer's keyboard selectors, equal frame dimensions, phone fit and links to the original pages using the locally installed Chrome browser.

To rebuild the viewer and verify original file identity while the raw local comparison directory remains available:

```powershell
node examples/page-review/build.mjs landing-61-ultra-20261204
```
