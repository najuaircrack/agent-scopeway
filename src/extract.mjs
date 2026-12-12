import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, exists, gitExec, matchesGlob, readText, safePath } from './lib.mjs';
import { addBlueprint } from './blueprints.mjs';

const source = /\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|swift|kt|vue|svelte)$/i;
const exclude = /(?:^|\/)(?:\.[^/]+|node_modules|vendor|dist|build|coverage|generated|fixtures|__snapshots__)(?:\/|$)|\.(?:min|generated|d)\./i;

function inspect(root, file) {
  const target = safePath(root, file, { allowMissing: false });
  const stat = fs.statSync(target);
  if (!stat.isFile() || stat.size > 128 * 1024) return null;
  const text = readText(root, file);
  if (!text.trim() || text.includes('\0') || /@generated|auto-generated/i.test(text.slice(0, 500))) return null;
  const lines = text.split(/\r?\n/);
  const widths = lines.filter(line => /^ +\S/.test(line)).map(line => line.search(/\S/));
  const conventions = [];
  if (lines.some(line => /^\t\S/.test(line))) conventions.push('Indent with tabs.');
  else if (widths.length && [2, 4].includes(Math.min(...widths))) conventions.push('Indent with ' + Math.min(...widths) + ' spaces.');
  if (/\.[cm]?[jt]sx?$/.test(file)) {
    if (/^export (?:async )?(?:const|function|class|type|interface) /m.test(text)) conventions.push('Use named exports.');
    if (/^import .+ from '.*';?$/m.test(text)) conventions.push('Use single quotes in import declarations.');
    if (/^import .+ from ".*";?$/m.test(text)) conventions.push('Use double quotes in import declarations.');
  }
  if (text.endsWith('\n')) conventions.push('End the file with a newline.');
  return { file, size: lines.length, conventions };
}

export async function extractBlueprints(root, { pattern = '**/*', minimum = 2, write = false } = {}) {
  assert(Number.isInteger(minimum) && minimum >= 2, 'Minimum group size must be at least two');
  const tracked = await gitExec(root, ['ls-files', '--cached', '-z', '--']);
  const groups = new Map();
  const skipped = [];
  for (const file of new Set(tracked.output.split('\0'))) {
    if (!source.test(file) || exclude.test(file) || !matchesGlob(file, pattern)) continue;
    const dir = path.posix.dirname(file);
    if (/[*?]/.test(dir)) continue;
    const glob = (dir === '.' ? '' : dir + '/') + '*' + path.posix.extname(file);
    let sample;
    try { sample = inspect(root, file); } catch { sample = null; }
    if (!sample) { skipped.push(file); continue; }
    if (!groups.has(glob)) groups.set(glob, []);
    groups.get(glob).push(sample);
  }
  const candidates = [];
  for (const [glob, samples] of groups) {
    if (samples.length < minimum) continue;
    const counts = new Map();
    for (const sample of samples) {
      for (const rule of sample.conventions) counts.set(rule, (counts.get(rule) ?? 0) + 1);
    }
    const rules = [...counts].filter(([, n]) => n >= samples.length * 0.8).map(([rule]) => rule);
    samples.sort((a, b) => a.size - b.size);
    const median = samples[Math.floor(samples.length / 2)].size;
    const rank = s => rules.filter(rule => !s.conventions.includes(rule)).length * 200000 + Math.abs(s.size - median);
    samples.sort((a, b) => rank(a) - rank(b));
    const example = samples[0].file;
    const slug = glob.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 38);
    const id = 'auto-' + slug + '-' + digest(glob).slice(0, 10);
    const spec = { id, title: ('Local conventions for ' + glob).slice(0, 160), files: [glob], example, rules,
      why: 'Observed in at least 80% of ' + samples.length + ' tracked source files. Review before adoption.' };
    const existing = exists(safePath(root, '.scopeway/blueprints/' + id + '.json'));
    const saved = write && !existing ? addBlueprint(root, spec).saved : null;
    candidates.push({ spec, samples: samples.length, existing, saved });
  }
  return { schemaVersion: 2, kind: 'blueprint-extraction', candidates, skipped };
}
