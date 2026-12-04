import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { packageRoot, writeAtomic } from '../src/lib.mjs';

const contractFile = 'scopeway.acceptance.json';
const evidenceFile = '.work/pr-evidence.json';
const testFile = 'rules.test.mjs';
const inputFile = 'policy.json';

function git(root, ...args) {
  return execFileSync('git', ['-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Scopeway fixture', ...args], {
    cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  }).trim();
}

function commit(root) {
  git(root, 'add', '--all');
  git(root, 'commit', '--no-verify', '-qm', 'Update fixture');
  return git(root, 'rev-parse', 'HEAD');
}

function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'scopeway-pr-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  git(root, 'init', '-q');
  writeAtomic(root, '.gitignore', '.work/\n');
  writeAtomic(root, inputFile, { limit: 12 });
  return root;
}

function requirement(id, name = id) {
  return { id, requirement: 'Verify ' + id, test: { file: testFile, name }, inputs: [inputFile] };
}

function contract(root, requirements) {
  writeAtomic(root, contractFile, { schemaVersion: 1, source: 'Issue #42', requirements });
}

function invoke(root, ...args) {
  const result = spawnSync(process.execPath, [path.join(packageRoot(), 'bin/scopeway.mjs'), 'pr', ...args], {
    cwd: root, encoding: 'utf8', timeout: 20000, windowsHide: true,
    env: { ...process.env, NODE_TEST_CONTEXT: undefined }
  });
  assert.ifError(result.error);
  return result;
}

function record(root) {
  const run = invoke(root, 'run', contractFile, '--out', evidenceFile);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  return JSON.parse(run.stdout);
}

function check(root, ...flags) {
  const result = invoke(root, 'check', contractFile, evidenceFile, ...flags);
  assert.equal(result.status, flags.includes('--require') ? 1 : 0, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
}

test('the public PR report distinguishes named tests from skips, console output and unrelated results', t => {
  const root = fixture(t);
  writeAtomic(root, testFile, [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "test('green', () => {});",
    "test('skip', {skip: true}, () => {});",
    "test('todo', {todo: 'not implemented'}, () => {});",
    "test('red', () => assert.fail('failed behavior'));",
    "test('duplicate', () => {});",
    "test('duplicate', () => {});",
    "console.log(JSON.stringify({file:'rules.test.mjs', name:'absent', status:'passed'}));",
  ].join('\n'));
  const rows = ['green', 'skip', 'todo', 'red', 'duplicate', 'absent'].map(id => requirement(id));
  rows[0].requirement = 'Pass | <img src="bad"> [click](https://example.invalid)';
  contract(root, rows);
  commit(root);

  assert(check(root).requirements.every(row => row.status === 'missing'));
  assert.equal(record(root).suitePassed, false);
  const report = check(root);
  assert.deepEqual(Object.fromEntries(report.requirements.map(row => [row.id, row.status])), {
    green: 'passed', skip: 'skipped', todo: 'skipped', red: 'failed', duplicate: 'ambiguous', absent: 'missing'
  });
  assert.equal(report.passed, false);
  assert.equal(check(root, '--require').passed, false);
  const markdown = invoke(root, 'check', contractFile, evidenceFile, '--format', 'markdown');
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, /\| skip .* \| skipped \|/);
  assert.doesNotMatch(markdown.stdout, /<img|\[click\]/);
});

test('a passing test is bound to the committed inputs and the reviewed version of the contract', t => {
  const root = fixture(t);
  writeAtomic(root, testFile, [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import fs from 'node:fs';",
    "test('passes', () => assert.equal(JSON.parse(fs.readFileSync('policy.json')).limit, 12));"
  ].join('\n'));
  const keep = requirement('capacity', 'passes');
  contract(root, [keep, requirement('removed', 'passes')]);
  const base = commit(root);
  assert.equal(record(root).revision, base);
  const required = invoke(root, 'check', contractFile, evidenceFile, '--require');
  assert.equal(required.status, 0, required.stderr + required.stdout);
  assert.equal(JSON.parse(required.stdout).passed, true);

  writeAtomic(root, inputFile, { limit: 18 });
  const dirty = check(root);
  assert(dirty.requirements.every(row => row.status === 'stale'));
  assert.match(invoke(root, 'run', contractFile, '--out', evidenceFile).stderr, /clean committed checkout/);
  writeAtomic(root, inputFile, { limit: 12 });
  const amended = { ...keep, requirement: 'Enforce the approved capacity of 12.' };
  contract(root, [amended, requirement('added', 'passes')]);
  const revision = commit(root);
  const stale = check(root, '--base', base);
  assert.equal(stale.revision, revision);
  assert(stale.requirements.every(row => row.status === 'stale'));
  assert.deepEqual(stale.changes, { base, added: ['added'], changed: ['capacity'], removed: ['removed'] });
  assert.equal(record(root).revision, revision);
  assert.equal(check(root, '--base', base).passed, true);
});

test('a green suite with a missing required selector remains incomplete', t => {
  const root = fixture(t);
  writeAtomic(root, testFile, "import test from 'node:test'; test('unrelated', () => {});\n");
  contract(root, [requirement('named-test')]);
  commit(root);
  assert.equal(record(root).suitePassed, true);
  const report = check(root, '--require');
  assert.equal(report.requirements[0].status, 'missing');
  assert.equal(report.passed, false);
});
