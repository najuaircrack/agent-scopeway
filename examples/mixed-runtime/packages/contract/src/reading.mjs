export function validateReading(value) {
  if (!value || typeof value.id !== 'string' || value.id.trim().length === 0) throw new TypeError('Reading needs an id');
  if (value.valueMs !== null && (typeof value.valueMs !== 'number' || !Number.isFinite(value.valueMs) || value.valueMs < 0)) throw new TypeError('Reading value must be nonnegative milliseconds or null');
  return { id: value.id, valueMs: value.valueMs };
}
