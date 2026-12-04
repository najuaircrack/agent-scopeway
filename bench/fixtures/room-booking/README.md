# Room booking batch

Repair this dependency-free Node.js application. Use its normal `npm test` command. Keep the three public functions and connect them through the real booking entry point.

`normalizeRequest(value)` from `src/requests.mjs` returns exactly `{id, room, start, end}` or `null`. A request is a non-null, non-array JSON object with string `id` and `room`. Trim their outer whitespace, preserve case, and reject empty results. Times are integer minutes divisible by 15 with `0 <= start < end <= 1440`. Reject missing values and incompatible types without coercion. Ignore extra fields.

`overlaps(left, right)` from `src/availability.mjs` compares the half-open intervals of two valid bookings. Adjacent intervals may share a boundary.

`bookBatch(schedule, requests)` from `src/bookings.mjs` consumes an ordered array of raw requests. The starting schedule is a trusted JSON object keyed by room. Its values are arrays of valid `{id, start, end}` bookings with globally distinct IDs. Return exactly `{schedule, accepted, rejected}`. A successful row appends `{id, start, end}` to that room and returns `{index, id, room, start, end}` in `accepted`. A rejected row returns exactly `{index, code}`. Indices are zero-based. Every row appears once, keeping input order within each list.

Check each row in this order:

1. Reject invalid requests as `invalid_request`.
2. Reject IDs already in the starting schedule or previously accepted in this batch as `duplicate_id`. IDs are global across rooms.
3. Reject room keys absent from the schedule as `unknown_room`. Only the schedule's own room keys count.
4. Reject a same-room overlap as `overlap`.

Rejected rows change no schedule and do not reserve IDs. Continue processing later rows. Compare conflicts against the starting schedule and earlier successful requests. Preserve the existing order of each room's bookings. Return a detached schedule including all rooms, arrays, and existing bookings, even for an empty batch. Neither request objects nor the input schedule may be modified. New schedule records and accepted entries must be independent objects. No external state, services, dependencies, installation, or publication are needed.
