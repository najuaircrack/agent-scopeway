# Job dependency planner

Repair the dependency planner. Keep both public functions and the normal `npm test` command. Add regression tests for the documented behavior. The fixture has no external dependencies.

`readDependencies(catalog, id)` in `src/dependencies.mjs` returns a detached copy of the job's dependency list, or `null` for an unknown ID. The catalog is a JSON object with own job IDs as keys and ordered arrays of dependency IDs as values. IDs are case-sensitive nonempty strings. Inherited keys are absent.

`planJobs(catalog, targets)` in `src/plan.mjs` accepts an array of target IDs and returns exactly `{order, rejected}`. Take unique targets in their first occurrence order. For each target, visit dependencies depth-first in declared order. A successful target contributes its entire dependency order before the target itself. Merge successful orders by keeping the first occurrence of each job.

A missing job rejects the target with `{target, code: "missing_job", job}`. Encountering a job again on the current recursion path rejects the target with `{target, code: "cycle", job}`. Here `job` is the first missing or repeated ID reached by that traversal. Only the first failure per target is reported. Keep rejects in target order. A failed target contributes no work, including dependencies explored before the failure. Continue with the next target. A resolved dependency reached through multiple branches is not a cycle. Keep both input objects unchanged.
