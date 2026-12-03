# Duration tool example

This dependency-free Node 22 tool converts an ordered duration to seconds. Zero is valid; empty, partial, negative, reordered, and unsafe totals fail.

From this directory run:

```sh
node --test test/*.test.mjs
node src/cli.mjs 1h30m
node src/cli.mjs invalid
```

The second command prints `5400`. The final command intentionally exits with code 1 and an actionable message. After toolkit setup, route a parser change with `node tools/scopeway.mjs route --file src/duration.mjs`; keep application acceptance separate from installation verification.
