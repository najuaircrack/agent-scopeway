const requests=`export function normalizeRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      typeof value.id !== 'string' || typeof value.room !== 'string') return null;
  const id = value.id.trim(), room = value.room.trim();
  const { start, end } = value;
  if (!id || !room || !Number.isInteger(start) || !Number.isInteger(end) ||
      start % 15 !== 0 || end % 15 !== 0 || start < 0 || end > 1440 || start >= end) return null;
  return { id, room, start, end };
}
`;
const availability=`export function overlaps(left, right) {
  return left.start < right.end && right.start < left.end;
}
`;
const bookings=`import { normalizeRequest } from './requests.mjs';
import { overlaps } from './availability.mjs';

export function bookBatch(schedule, requests) {
  const updated = Object.fromEntries(Object.entries(schedule).map(([room, rows]) =>
    [room, rows.map(row => ({ ...row }))]));
  const ids = new Set(Object.values(schedule).flatMap(rows => rows.map(row => row.id)));
  const accepted = [], rejected = [];
  for (const [index, raw] of requests.entries()) {
    const request = normalizeRequest(raw);
    const code = rejection(request, ids, updated);
    if (code) { rejected.push({ index, code }); continue; }
    const { id, room, start, end } = request;
    updated[room].push({ id, start, end });
    ids.add(id);
    accepted.push({ index, id, room, start, end });
  }
  return { schedule: updated, accepted, rejected };
}

function rejection(request, ids, schedule) {
  if (!request) return 'invalid_request';
  if (ids.has(request.id)) return 'duplicate_id';
  if (!Object.hasOwn(schedule, request.room)) return 'unknown_room';
  if (schedule[request.room].some(booking => overlaps(booking, request))) return 'overlap';
  return null;
}
`;

const reference={'src/requests.mjs':requests,'src/availability.mjs':availability,'src/bookings.mjs':bookings};
function fault(id,family,file,before,after) {
  const source=reference[file];
  if(source.split(before).length!==2)throw new Error('Ambiguous booking fault '+id);
  return {id,family,files:{[file]:source.replace(before,after)}};
}

export const bookingCase={
  id:'room-booking', language:'javascript',fixture:'bench/fixtures/room-booking',sourceDirectory:'src',testDirectory:'test',testExtension:'.mjs',
  sources:Object.keys(reference), reference, probe:'bench/quality/probe-booking.mjs',
  families:[
    {id:'validation',title:'Strict input, normalized identifiers and day boundaries'},
    {id:'intervals',title:'Half-open and intra-batch overlap semantics'},
    {id:'identity',title:'Global successful IDs and per-row recovery'},
    {id:'precedence',title:'Stable diagnostics and own room keys'},
    {id:'accounting',title:'Complete ordered results and normal integration'},
    {id:'isolation',title:'Detached schedule and unchanged caller input'}
  ],
  mutants:[
    fault('numeric-times-coerced','validation','src/requests.mjs','const { start, end } = value;',
      'const start = Number(value.start), end = Number(value.end);'),
    fault('outer-spaces-kept','validation','src/requests.mjs','const id = value.id.trim(), room = value.room.trim();',
      'const id = value.id, room = value.room;'),
    fault('midnight-boundary-rejected','validation','src/requests.mjs','end > 1440','end >= 1440'),
    fault('adjacent-bookings-conflict','intervals','src/availability.mjs','left.start < right.end && right.start < left.end',
      'left.start <= right.end && right.start <= left.end'),
    fault('same-batch-conflict-ignored','intervals','src/bookings.mjs','rejection(request, ids, updated)','rejection(request, ids, schedule)'),
    fault('existing-identifiers-forgotten','identity','src/bookings.mjs','new Set(Object.values(schedule).flatMap(rows => rows.map(row => row.id)))','new Set()'),
    fault('failed-row-reserves-id','identity','src/bookings.mjs','if (code) { rejected.push({ index, code }); continue; }',
      'if (code) { if (request) ids.add(request.id); rejected.push({ index, code }); continue; }'),
    fault('room-check-precedes-duplicate','precedence','src/bookings.mjs','if (ids.has(request.id))',
      'if (ids.has(request.id) && Object.hasOwn(schedule, request.room))'),
    fault('unknown-room-has-wrong-code','precedence','src/bookings.mjs',"return 'unknown_room';","return 'overlap';"),
    fault('rejected-rows-dropped','accounting','src/bookings.mjs','rejected.push({ index, code });',''),
    fault('accepted-order-reversed','accounting','src/bookings.mjs','return { schedule: updated, accepted, rejected };',
      'return { schedule: updated, accepted: accepted.reverse(), rejected };'),
    fault('unchanged-records-aliased','isolation','src/bookings.mjs','rows.map(row => ({ ...row }))','rows.slice()'),
    fault('booking-arrays-shared','isolation','src/bookings.mjs','rows.map(row => ({ ...row }))','rows')
  ]
};
