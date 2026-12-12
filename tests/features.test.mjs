import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { analytics, usageFromEvents } from '../src/analytics.mjs';
import { runCompact } from '../src/context.mjs';
import { extractBlueprints } from '../src/extract.mjs';
import { matchBlueprints } from '../src/blueprints.mjs';
import { checkVerification, runVerification } from '../src/verify.mjs';
import { qualityReport } from '../src/report.mjs';
import { comparePixels } from '../src/visual.mjs';
import { execute, packageRoot, readJson, writeAtomic } from '../src/lib.mjs';

function repo(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sw-features-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const put = (file, data) => writeAtomic(root, file, data);
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.name=Scopeway', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  };
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  git('init', '-q');
  put('.gitignore', '.work/\n');
  return { root, put, commit };
}

test('verification detects modified receipts, wrong pins and tracked edits during tests', async t => {
  const { root, put, commit } = repo(t);
  put('scopeway.acceptance.json', { schemaVersion: 2, requirements: [
    { id: 'add', requirement: 'Adds', test: { file: 'add.test.mjs', name: 'add' } }
  ] });
  put('add.test.mjs', 'import test from "node:test"; test("add", () => {});');
  commit();
  const receipt = await runVerification(root);
  assert.equal((await checkVerification(root, receipt)).passed, true);
  assert.equal((await checkVerification(root, { sha256: '0'.repeat(64) })).passed, false);
  const data = readJson(root, receipt.evidence);
  data.elapsedMs++;
  put(receipt.evidence, data);
  assert.equal((await checkVerification(root)).integrity, false);
  put('add.test.mjs', 'import fs from "node:fs"; fs.writeFileSync("add.test.mjs","");');
  commit();
  await assert.rejects(runVerification(root), /changed tracked files/);
});

test('extraction previews tracked conventions and preserves edited blueprints', async t => {
  const { root, put, commit } = repo(t);
  for (const file of ['a', 'b', 'c']) put('src/' + file + '.js', 'export function run() {\n  return 1;\n}\n');
  put('vendor/file.js', 'export default 0;');
  commit();
  put('src/local.js', 'ignored');
  const { candidates } = await extractBlueprints(root);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].samples, 3);
  assert.ok(candidates[0].spec.rules.includes('Use named exports.'));
  assert.equal(candidates[0].saved, null);
  const { saved } = (await extractBlueprints(root, { write: true })).candidates[0];
  put(saved, { ...readJson(root, saved), title: 'Edited' });
  assert.equal((await extractBlueprints(root, { write: true })).candidates[0].saved, null);
  assert.equal(matchBlueprints(root, ['src/d.js']).matches[0].title, 'Edited');
});

test('analytics separates token estimates and metered cached usage', async t => {
  const { root, put } = repo(t);
  const event = JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 60, output_tokens: 20 } });
  put('a.jsonl', event + '\n' + event);
  put('b.jsonl', event);
  put('prices.json', { input: 2, cached: 1, output: 5 });
  const report = analytics(root, { file: 'b.jsonl', baseline: 'a.jsonl', rates: 'prices.json' });
  assert.equal(report.tokensSaved, 120);
  assert.equal(report.usdSaved, 240 / 1e6);
  assert.equal(usageFromEvents(event).usd, null);
  assert.equal(usageFromEvents('{}'), null);
  assert.throws(() => usageFromEvents(event.replace('60', '200')), /Invalid/);
  await runCompact(root, ['node', '-e', 'process.stdout.write("line of output\\n".repeat(500))']);
  assert.ok(analytics(root).estimatedTokensSaved > 0);
  assert.equal(analytics(root).runs, 1);
});

test('MCP stdio negotiates tools and rejects unsafe arguments without executing commands', async t => {
  const { root } = repo(t);
  const input = ['{', ...[
    { id: 0, method: 'tools/list' },
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'blueprint_match', arguments: { file: 'src/a.js' } } },
    { id: 4, method: 'tools/call', params: { name: 'blueprint_match', arguments: { file: '../outside' } } },
    { id: 5, method: 'tools/call', params: { name: 'run' } },
    { id: 6, method: 'tools/call', params: { name: 'analytics', arguments: { root: '/' } } }
  ].map(m => JSON.stringify({ jsonrpc: '2.0', ...m }))].join('\n');
  const run = await execute('node', [path.join(packageRoot(), 'bin/scopeway.mjs'), 'mcp'], { cwd: root, input });
  assert.equal(run.exitCode, 0, run.errorOutput);
  const replies = run.output.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(replies.length, 8);
  assert.equal(replies[0].error.code, -32700);
  assert.equal(replies[1].error.code, -32002);
  assert.equal(replies[2].result.protocolVersion, '2025-11-25');
  assert.equal(replies[3].result.tools.length, 7);
  assert.deepEqual(JSON.parse(replies[4].result.content[0].text).files, ['src/a.js']);
  assert.equal(replies[5].result.isError, true);
  assert.equal(replies[6].error.code, -32602);
  assert.equal(replies[7].error.code, -32602);
});

test('visual comparisons flag changed pixels and dimensions with explicit tolerance', () => {
  const frame = n => ({ width: 2, height: 1, data: Buffer.from([0,0,0,255,0,n,0,255]) });
  assert.equal(comparePixels(frame(0), frame(0)).changed, 0);
  assert.equal(comparePixels(frame(1), frame(0)).ratio, 0.5);
  assert.equal(comparePixels(frame(1), frame(0), 1).ratio, 0);
  assert.equal(comparePixels(frame(1), { width: 1, height: 2 }).mismatch, 'dimensions');
});

test('quality reports include changed files and fail on missing evidence or failed commands', async t => {
  const { root, put, commit } = repo(t);
  const base = commit();
  put('panel.jsx', 'export function Panel() {return <p>Lorem ipsum</p>}');
  put('scopeway.acceptance.json', { schemaVersion: 2, requirements: [
    { id: 'a', requirement: 'Example', test: { name: 'a' } }
  ] });
  put('.scopeway/config.json', { schemaVersion: 2, commands: { build: { executable: 'node', args: ['-e', 'process.exit(2)'] } } });
  commit();
  const result = await qualityReport(root, { base });
  assert.equal(result.passed, false);
  assert.match(result.markdown, /failed build/);
  assert.match(result.markdown, /panel.jsx/);
  assert.match(result.markdown, /no evidence/);
});
