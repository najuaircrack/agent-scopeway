import test from 'node:test';
import assert from 'node:assert/strict';
import { updateNote } from '../src/notes.mjs';

test('an active owner updates one note', async () => {
  const store = { sessions: new Map([['session-a', { userId: 'owner-a', generation: 1, active: true }]]), notes: new Map([['note-a', { id: 'note-a', ownerId: 'owner-a', version: 1, text: 'Before' }]]) };
  const updated = await updateNote(store, 'session-a', 'note-a', 'After');
  assert.equal(updated.text, 'After');
  assert.equal(updated.version, 2);
});
