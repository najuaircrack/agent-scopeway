export function parseDuration(input) {
  if (typeof input !== 'string') throw new TypeError('Duration must be text');
  const match = input.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match || !match.slice(1).some(value => value !== undefined)) throw new Error('Use hours, minutes, and seconds in order, such as 1h30m');
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  if (!Number.isSafeInteger(seconds)) throw new RangeError('Duration is too large');
  return seconds;
}
