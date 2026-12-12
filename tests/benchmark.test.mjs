import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { benchmark, summarize } from '../src/benchmark.mjs';
import { readJson, writeAtomic } from '../src/lib.mjs';

test('benchmark plans reproducible trials and groups uncertainty by task', async () => {
  const options = { dryRun: true, models: ['a', 'b'], repeats: 2, seed: 7 };
  const result = await benchmark(process.cwd(), options);
  assert.equal(result.agentCalls, 240);
  assert.deepEqual(result, await benchmark(process.cwd(), options));
  assert.notDeepEqual(result.schedule, (await benchmark(process.cwd(), { ...options, seed: 9 })).schedule);
  assert.equal(new Set(result.schedule.map(p => p.order[0])).size, 2);
  const pair = (task, a, b) => ({ task, baseline: { score: a, elapsedMs: 20 }, scopeway: { score: b, elapsedMs: 30 } });
  const report = summarize([pair('a', 1, 0), pair('a', 1, 0), pair('b', 0, 1)], 4);
  assert.equal(report.regressions, 2);
  assert.equal(report.meanDelta, 0);
  assert.deepEqual(report.taskBootstrap95, [-1, 1]);
  assert.equal(report.usdSaved, null);
});

test('paired benchmark isolates arms and scores executed solutions with usage', async t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sw-bench-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  writeAtomic(root, 'tasks.json', [{ id: 'square', prompt: 'Square the input', cases: [[2,4], [1,1]] }]);
  writeAtomic(root, 'runner.mjs', [
    'import fs from "node:fs";',
    'if (fs.existsSync("solution.mjs")) process.exit(2);',
    'const x = fs.existsSync(".scopeway") ? "x*x" : "x";',
    'fs.writeFileSync("solution.mjs", "export const solve=x=>"+x);',
    'process.stdout.write(JSON.stringify({type:"turn.completed",usage:{input_tokens:3,output_tokens:7}}));'
  ].join('\n'));
  const options = { suite: 'tasks.json', repeats: 2, command: ['node', path.join(root, 'runner.mjs')] };
  const result = await benchmark(root, options);
  assert.equal(result.complete, true);
  assert.equal(result.summary[0].meanDelta, 0.5);
  assert.equal(result.summary[0].scopeway.tokens, 20);
  assert.equal(result.summary[0].taskBootstrap95, null);
  assert.equal(readJson(root, result.output + '/results.json').pairs.length, 2);
  writeAtomic(root, 'runner.mjs', 'process.exit(2);');
  const failed = await benchmark(root, { ...options, repeats: 1 });
  assert.equal(failed.complete, false);
  assert.equal(failed.summary[0].scopeway.meanScore, 0);
});
