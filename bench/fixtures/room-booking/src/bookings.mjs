import { normalizeRequest } from './requests.mjs';
import { overlaps } from './availability.mjs';

export function bookBatch(schedule, requests) {
  const updated = { ...schedule };
  const accepted = [], rejected = [];
  for (const [index, raw] of requests.entries()) {
    const request = normalizeRequest(raw);
    if (!request) { rejected.push({ index, code: 'invalid_request' }); continue; }
    const { id, room, start, end } = request;
    const bookings = updated[room] ?? [];
    if (bookings.some(booking => overlaps(booking, request))) {
      rejected.push({ index, code: 'overlap' });
      continue;
    }
    updated[room] = [...bookings, { id, start, end }];
    accepted.push({ index, id, room, start, end });
  }
  return { schedule: updated, accepted, rejected };
}
