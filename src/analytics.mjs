import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { assert, exists, readJson, readText, safePath, writeAtomic } from './lib.mjs';

const count = value => Number.isSafeInteger(value) && value >= 0;
const metrics = '.work/metrics';

export function recordCompaction(root, rawBytes, shownBytes) {
  const rawTokens = Math.ceil(rawBytes / 4);
  const shownTokens = Math.ceil(shownBytes / 4);
  const record = { schemaVersion: 2, recordedAt: new Date().toISOString(), rawBytes, shownBytes, rawTokens, shownTokens };
  writeAtomic(root, metrics + '/' + randomUUID() + '.json', record);
  return { ...record, estimatedTokensSaved: rawTokens - shownTokens };
}

export function readRates(root, file) {
  if (file === undefined) return null;
  const rates = readJson(root, file);
  for (const key of ['input', 'cached', 'output']) {
    assert(Number.isFinite(rates?.[key]) && rates[key] >= 0, 'Expected a non-negative USD rate per million for ' + key);
  }
  return rates;
}

export function usageFromEvents(text, rates = null) {
  let turns = 0, input = 0, cached = 0, output = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.type !== 'turn.completed') continue;
    const { input_tokens: i, output_tokens: o, cached_input_tokens: c = 0 } = event.usage ?? {};
    assert(count(i) && count(o) && count(c) && c <= i, 'Invalid turn usage');
    input += i;
    output += o;
    cached += c;
    turns++;
  }
  if (!turns) return null;
  const usd = rates ? ((input - cached) * rates.input + cached * rates.cached + output * rates.output) / 1e6 : null;
  return { turns, input, cached, output, tokens: input + output, usd };
}

export function analytics(root, { file, baseline, rates: ratesFile } = {}) {
  const rates = readRates(root, ratesFile);
  if (file) {
    const load = name => {
      const usage = usageFromEvents(readText(root, name, 64 * 1024 * 1024), rates);
      assert(usage, 'No completed turns with usage in ' + name);
      return usage;
    };
    const current = load(file);
    const before = baseline ? load(baseline) : null;
    return { schemaVersion: 2, kind: 'reported-usage', current, baseline: before,
      tokensSaved: before ? before.tokens - current.tokens : null,
      usdSaved: before && rates ? before.usd - current.usd : null };
  }
  assert(!baseline, 'Provide --file to compare against a baseline');
  const folder = safePath(root, metrics);
  const files = exists(folder) ? fs.readdirSync(folder).filter(f => f.endsWith('.json')) : [];
  let rawTokens = 0, shownTokens = 0;
  for (const name of files) {
    const record = readJson(root, metrics + '/' + name);
    assert(count(record.rawTokens) && count(record.shownTokens), 'Invalid metric ' + name);
    rawTokens += record.rawTokens;
    shownTokens += record.shownTokens;
  }
  const estimatedTokensSaved = rawTokens - shownTokens;
  return { schemaVersion: 2, kind: 'compaction-estimate', runs: files.length, bytesPerToken: 4,
    rawTokens, shownTokens, estimatedTokensSaved, estimatedUsdSaved: rates ? estimatedTokensSaved * rates.input / 1e6 : null };
}
