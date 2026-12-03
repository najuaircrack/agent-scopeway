# Documentation example

This small handbook has a [working guide](guides/working.md) and a [recovery guide](guides/recovery.md#resume-safely). The link checker uses only Node built-ins, stays inside this example, and makes no network request.

From this directory run:

```sh
node tools/check-links.mjs
```

A passing result checks that local targets and named heading anchors exist. It does not certify the prose, external links, or instructions executed by a reader. After toolkit setup, use `node tools/scopeway.mjs route --file guides/recovery.md` to retrieve its owner and relevant rules.
