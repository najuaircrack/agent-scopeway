import { deserialize, serialize } from 'node:v8';

export function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])]));
  }
  return value;
}

export async function runParitySuite(cases, { legacy, candidate }) {
  const results = [];
  for (const testCase of cases) {
    const legacyInput = deserialize(serialize(testCase.input));
    const candidateInput = deserialize(serialize(testCase.input));
    const [expected, actual] = await Promise.all([
      capture(() => legacy(legacyInput)),
      capture(() => candidate(candidateInput))
    ]);
    const matched = JSON.stringify(canonicalJson(expected)) === JSON.stringify(canonicalJson(actual));
    results.push({
      id: testCase.id,
      matched,
      ...(matched ? {} : { expected, actual })
    });
  }
  const mismatches = results.filter(entry => !entry.matched);
  return {
    passed: mismatches.length === 0,
    total: results.length,
    matched: results.length - mismatches.length,
    mismatches
  };
}

async function capture(fn) {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    return { ok: false, error: error?.code ?? error?.name ?? 'Error' };
  }
}
