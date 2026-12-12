import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { usePreset } from './blueprints.mjs';
import { readRates, usageFromEvents } from './analytics.mjs';
import { assert, digest, execute, exists, gitExec, id, nonempty, packageRoot, readJson, readText, writeAtomic } from './lib.mjs';

const judge = fileURLToPath(new URL('./judge.mjs', import.meta.url));
const arms = ['baseline', 'scopeway'];
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function plan(tasks, models, repeats, seed) {
  const next = random(seed);
  const pairs = [];
  for (const model of models) for (const task of tasks) for (let trial = 1; trial <= repeats; trial++) {
    pairs.push({ model, task: task.id, trial, order: next() < 0.5 ? arms : [...arms].reverse() });
  }
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  return pairs;
}

function interval(deltas, seed) {
  if (deltas.length < 2) return null;
  const next = random(seed);
  const samples = Array.from({ length: 2000 }, () =>
    mean(deltas.map(() => deltas[Math.floor(next() * deltas.length)])));
  samples.sort((a, b) => a - b);
  return [samples[49], samples[1949]];
}

export function summarize(pairs, seed) {
  const byTask = new Map();
  let wins = 0, regressions = 0;
  for (const p of pairs) {
    const delta = p.scopeway.score - p.baseline.score;
    if (delta > 0) wins++;
    if (delta < 0) regressions++;
    if (!byTask.has(p.task)) byTask.set(p.task, []);
    byTask.get(p.task).push(delta);
  }
  const deltas = [...byTask.values()].map(mean);
  const summary = { pairs: pairs.length, tasks: byTask.size, wins, regressions, ties: pairs.length - wins - regressions,
    meanDelta: mean(deltas), taskBootstrap95: interval(deltas, seed) };
  for (const arm of arms) {
    const runs = pairs.map(p => p[arm]);
    const total = key => runs.every(r => r.usage?.[key] != null) ? runs.reduce((sum, r) => sum + r.usage[key], 0) : null;
    summary[arm] = { meanScore: mean(runs.map(r => r.score)), completed: runs.filter(r => !r.error).length,
      perfect: runs.filter(r => r.score === 1).length, meanAgentMs: mean(runs.map(r => r.elapsedMs)),
      tokens: total('tokens'), usd: total('usd') };
  }
  for (const key of ['tokens', 'usd']) {
    summary[key + 'Saved'] = arms.every(a => summary[a][key] != null) ? summary.baseline[key] - summary.scopeway[key] : null;
  }
  return summary;
}

function codex() {
  const script = path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
  return process.platform === 'win32' && exists(script) ? [process.execPath, script] : ['codex'];
}

async function runArm({ root, task, arm, model, output, rates, command }) {
  const project = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'scopeway-pair-'));
  try {
    await gitExec(project, ['init', '--quiet']);
    let prompt = 'Write only solution.mjs. Export a named function solve(input) using standard JavaScript. ' + task.prompt;
    if (arm === 'scopeway') {
      const { saved, example } = usePreset(project, task.preset ?? 'typescript-domain');
      prompt += ' First read ' + saved + (example ? ' and ' + example : '') + ' and follow applicable conventions.';
    }
    const [bin, ...prefix] = command;
    const run = await execute(bin, [...prefix, 'exec', '--json', '--sandbox', 'workspace-write',
      ...(model === 'default' ? [] : ['--model', model]), prompt], {
      cwd: project, timeoutMs: 300000, maxOutputBytes: 16 * 1024 * 1024
    });
    const result = { score: 0, elapsedMs: run.elapsedMs, exitCode: run.exitCode, usage: null };
    if (!run.truncated) {
      try { result.usage = usageFromEvents(run.output, rates); }
      catch { result.usageWarning = 'Incomplete or invalid JSONL usage'; }
    }
    if (run.exitCode !== 0 || run.timedOut) return { ...result, error: run.timedOut ? 'timeout' : 'agent failure' };
    try {
      const code = readText(project, 'solution.mjs');
      writeAtomic(root, output + '/' + arm + '.mjs', code);
      const grade = await execute(process.execPath, [judge], { cwd: project, input: JSON.stringify(task.cases), timeoutMs: 10000 });
      assert(grade.exitCode === 0 && !grade.timedOut && !grade.truncated, 'Solution did not execute');
      const checks = JSON.parse(grade.output);
      assert(Array.isArray(checks) && checks.length === task.cases.length && checks.every(v => typeof v === 'boolean'), 'Invalid checks');
      return { ...result, checks, score: mean(checks.map(Number)) };
    } catch (e) {
      return { ...result, error: e.message.slice(0, 200) };
    }
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
}

function format(summary) {
  const lines = ['# Paired behavioral benchmark', '',
    'Scores range from 0 to 1. Failed executions score zero. Intervals resample whole tasks.', '',
    '| Model | Arm | Completed | Mean score | Perfect | Mean ms | Tokens | USD |', '|---|---|---|---|---|---|---|---|'];
  for (const s of summary) for (const arm of arms) {
    const r = s[arm];
    lines.push('| ' + [s.model, arm, r.completed + '/' + s.pairs, r.meanScore.toFixed(4), r.perfect,
      Math.round(r.meanAgentMs), r.tokens ?? 'unknown', r.usd?.toFixed(6) ?? 'unknown'].join(' | ') + ' |');
  }
  lines.push('');
  for (const s of summary) {
    const ci = s.taskBootstrap95?.map(x => x.toFixed(4)).join(', ') ?? 'insufficient tasks';
    lines.push('- ' + s.model + ' — mean difference ' + s.meanDelta.toFixed(4) + ', 95% interval [' + ci + '], ' +
      s.wins + ' wins, ' + s.ties + ' ties, ' + s.regressions + ' regressions.');
  }
  return lines.join('\n') + '\n';
}

export async function benchmark(root, { suite, models = ['default'], repeats = 3, seed = 42, rates, dryRun = false,
  command = codex() } = {}) {
  const tasks = suite ? readJson(root, suite) : readJson(packageRoot(), 'bench/tasks.json');
  assert(Array.isArray(tasks) && tasks.length && tasks.length <= 500, 'Expected 1..500 tasks');
  assert(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Invalid seed');
  assert(Number.isInteger(repeats) && repeats >= 1 && repeats <= 100, 'Expected 1..100 repeats');
  assert(models.length && models.length <= 20 && new Set(models).size === models.length &&
    models.every(m => /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,100}$/.test(m)), 'Invalid or duplicate models');
  const ids = new Set();
  for (const t of tasks) {
    assert(!ids.has(id(t.id)), 'Duplicate task id');
    ids.add(t.id);
    nonempty(t.prompt, 'prompt', 5000);
    if (t.preset) readJson(packageRoot(), 'presets/' + id(t.preset) + '.json');
    assert(Array.isArray(t.cases) && t.cases.length && t.cases.every(c => Array.isArray(c) && c.length === 2), 'Invalid cases');
  }
  const prices = readRates(root, rates);
  assert(!prices || models.length === 1, 'Use one model per priced experiment');
  const schedule = plan(tasks, models, repeats, seed);
  const metadata = { schemaVersion: 2, kind: 'benchmark', seed, repeats, models, suiteSha256: digest(JSON.stringify(tasks)),
    tasks: tasks.length, agentCalls: schedule.length * 2, rates: prices };
  if (dryRun) return { ...metadata, schedule };
  const output = '.work/benchmarks/' + randomUUID();
  const pairs = [];
  writeAtomic(root, output + '/plan.json', { ...metadata, schedule, suite: tasks });
  for (const [index, entry] of schedule.entries()) {
    const pair = { ...entry };
    const task = tasks.find(t => t.id === entry.task);
    for (const arm of entry.order) {
      pair[arm] = await runArm({ root, task, arm, model: entry.model, rates: prices, command, output: output + '/' + index });
    }
    pairs.push(pair);
    writeAtomic(root, output + '/' + index + '/pair.json', pair);
  }
  const summary = models.map(model => ({ model, ...summarize(pairs.filter(p => p.model === model), seed) }));
  const result = { ...metadata, output, summary, complete: summary.every(s => arms.every(a => s[a].completed === s.pairs)) };
  writeAtomic(root, output + '/results.json', { ...result, pairs });
  writeAtomic(root, output + '/report.md', format(summary));
  return result;
}
