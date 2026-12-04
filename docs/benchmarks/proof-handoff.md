# Proof across a handoff

Use this when a second session needs the original acceptance and needs to know whether the cited test is still current. The synthetic fixture enforces a published room capacity. Its test reads the active limit, so the ordinary test can go green at both 12 and 18. Scopeway can still distinguish proof for the old policy from proof for the new policy.

```sh
npm run bench:handoff
```

The runner installs Scopeway in a fresh local project, uses separate CLI invocations for two work sessions, and changes the policy data after a passing run. It prints the observations as JSON. [Runner](../../bench/proof-handoff.mjs) · [Recorded result](evidence/proof-handoff/results.json)

| Control | Observed |
| --- | --- |
| Resume after handoff | Full resume returned the exact requirement, proof binding, and next action. |
| Missing receipt | The ordinary test passed. Scopeway refused completion until a cited run was supplied. |
| Unrelated receipt | A passing result from a different registered command was refused. |
| Current receipt | The registered capacity run satisfied the requirement. |
| Stale data | The ordinary test passed again after the data change. Scopeway flagged the old receipt as stale and refused closure. |
| Recovery | A new registered capacity run satisfied the requirement and the task completed. |

**6/6 controls passed.** This deterministic experiment uses local CLI processes and synthetic data. It measures handoff and completion behavior. Live-agent quality and efficiency are separate measurements. [Study history](history.md)
