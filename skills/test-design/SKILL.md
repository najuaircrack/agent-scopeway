---
name: test-design
description: "Design regression and boundary tests from the affected public contract, then check that a relevant faulty implementation would fail; avoid test-count targets."
license: MIT
---

# Contract-derived tests

Start from the affected public contract and actual consumer, not the produced implementation. Use `quality plan` when a structured contract already exists. Keep unknown requirements explicit rather than inventing validation policy.

Choose cases that distinguish the required result: a normal value; accepted boundary; invalid neighbor; missing versus explicit null; empty versus unknown; state transition or retry when relevant. For asynchronous code, control the interleaving so a stale response, revoked authority or delayed writer actually crosses the awaited boundary.

Assert observable output, state and side effects. Check input mutation or detached output when the contract requires it. Do not assert private helper names, formatting, test counts or an expression copied from the implementation.

Show that the original defect fails and the repair passes. For consequential coverage, use a small targeted fault control in owned scratch or an isolated fixture; correct behavior must also pass. Never mutate someone else's working tree. Retain failures and classify unsupported environments separately from a successful test. More assertions alone are not evidence of better coverage.
