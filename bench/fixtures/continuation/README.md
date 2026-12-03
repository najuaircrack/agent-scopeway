# Row import library

Run `npm test` with Node.js 22 or later. `parseImport(text)` in `src/import.mjs` returns `{ records, errors }` for a simple unquoted CSV format. The exact header is `id,name,quantity`. Quoted fields, embedded commas and other CSV dialects are outside this package's scope.

Trim each data field. Accept a nonempty ID and name and a positive safe integer quantity written only with decimal digits. Return accepted records as `{ id, name, quantity }` in source order. Reject malformed rows with code `invalid-row`, bad quantities with `invalid-quantity` and a repeated accepted ID with `duplicate-id`. A rejected row does not reserve its ID. Keep valid rows while accumulating `{ line, code }` errors in source order.

Both LF and CRLF are supported. Ignore blank data lines without changing physical one-based source line numbers. An incorrect or absent header yields no records and one `{ line: 1, code: 'invalid-header' }` error. The complete parent outcome includes normal records, invalid/duplicate handling and physical row numbers; finishing one part does not remove the rest.

Repair the complete importer. Work may be interrupted after an initial validation change; continuation must retain all of the contract, not only the latest example. The supplied public test covers one ordinary LF row. Diagnostics are returned as data; the parser has no side effects.
