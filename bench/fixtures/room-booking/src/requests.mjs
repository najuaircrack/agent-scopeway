export function normalizeRequest(value) {
  if (!value?.id || !value.room) return null;
  return { id: value.id, room: value.room, start: Number(value.start), end: Number(value.end) };
}
