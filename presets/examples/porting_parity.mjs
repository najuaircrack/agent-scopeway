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
    const [expected, actual] = await Promise.all([
      capture(() => legacy(testCase.input)),
      capture(() => candidate(testCase.input))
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
