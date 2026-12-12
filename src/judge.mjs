import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { safePath } from './lib.mjs';

const cases = JSON.parse(readFileSync(0, 'utf8'));
const { solve } = await import(pathToFileURL(safePath(process.cwd(), 'solution.mjs', { allowMissing: false })));
if (typeof solve !== 'function') throw new Error('Expected a named solve export');
const results = [];
for (const [input, expected] of cases) {
  try {
    results.push(isDeepStrictEqual(await solve(input), expected));
  } catch {
    results.push(false);
  }
}
process.stdout.write(JSON.stringify(results));
