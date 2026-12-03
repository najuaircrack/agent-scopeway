export async function updateNote(store, sessionId, noteId, text, { beforeCommit = async () => {} } = {}) {
  const session = store.sessions.get(sessionId);
  const note = store.notes.get(noteId);
  if (!session?.active || !note || note.ownerId !== session.userId) throw new Error('Unauthorized note update');
  await beforeCommit();
  note.text = text;
  note.version++;
  return structuredClone(note);
}
