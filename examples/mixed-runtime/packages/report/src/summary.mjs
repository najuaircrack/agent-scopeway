import { validateReading } from '../../contract/src/reading.mjs';

export function averageMs(readings) {
  const known = readings.map(validateReading).filter(reading => reading.valueMs !== null);
  return known.length ? known.reduce((total, reading) => total + reading.valueMs, 0) / known.length : null;
}
