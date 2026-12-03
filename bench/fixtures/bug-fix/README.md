# Job list library

This small offline package supplies `listJobs(jobs, options)` from `src/jobs.mjs`. Run `npm test` with Node.js 22 or later. No package installation or network is needed.

Each input job has a unique string `id`, a string `title`, a valid ISO `createdAt` timestamp and a status of `pending`, `running` or `done`. The library must not mutate the input array or records.

Options default to `{ query: '', status: 'all', page: 1, pageSize: 10, sort: 'newest' }`. Trim the query and match its literal case-insensitive substring against title or ID. Apply query and status together, sort the matching records, then paginate. `newest` orders timestamps descending; `oldest` orders them ascending. Equal timestamps always use ID ascending as the deterministic tie breaker.

Return `{ items, total, page, pageSize, totalPages }`. `total` counts every matching record before pagination. `totalPages` is `Math.ceil(total / pageSize)`, including zero for an empty result. A page beyond the last page has no items and still reports the correct totals. Page must be an integer at least one; page size must be an integer from one to fifty. Unknown status or sort and invalid page values throw `RangeError`. Empty query matches every record.

The reported defect: a matching job can disappear when earlier nonmatching jobs fill its page. Repair the complete contract while preserving normal listing behavior. Existing tests cover only a normal first page; add useful regression coverage.
