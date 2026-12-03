# Asynchronous note store

Run `npm test` with Node.js 22 or later. `updateNote(store, sessionId, noteId, text, { beforeCommit })` is exported from `src/notes.mjs`. It operates on an isolated in-memory store: `sessions` maps IDs to `{ userId, generation, active }`; `notes` maps IDs to `{ id, ownerId, version, text }`.

An active session may change only its own note. `beforeCommit` is an optional awaited local hook that models a slow operation. It may revoke or replace a session, advance its generation, change note ownership or version, or replace a note under the same ID. These changes invalidate the pending update. Recheck authoritative identity and authority after the await. An update based on a stale session, note reference or version must reject without changing the current note. The hook's own changes remain intact.

On success, change the current text once, increment its version once and return a detached copy. Unknown sessions, missing notes, cross-owner access and stale updates reject. Existing public tests cover a normal owner update. Repair the asynchronous authorization boundary and cover meaningful revocation and replacement cases. No network or real account is involved.
