import test from 'node:test';
import assert from 'node:assert/strict';
import { bookBatch } from '../src/bookings.mjs';

test('a valid request books an empty room', () => {
  assert.deepEqual(bookBatch({ Maple: [] }, [{ id: 'lesson', room: 'Maple', start: 60, end: 90 }]), {
    schedule: { Maple: [{ id: 'lesson', start: 60, end: 90 }] },
    accepted: [{ index: 0, id: 'lesson', room: 'Maple', start: 60, end: 90 }],
    rejected: []
  });
});
