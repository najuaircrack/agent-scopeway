import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { usePreset } from '../src/blueprints.mjs';
import { runCheck, scanCodeHygiene } from '../src/check.mjs';
import { runCompact, searchFile } from '../src/context.mjs';
import { generateExplain } from '../src/explain.mjs';
import { checkUx } from '../src/ux.mjs';
import { checkVerification, parseContract, parseJunitXml, parseTapOutput, runVerification } from '../src/verify.mjs';
import { runParitySuite } from '../presets/examples/porting_parity.mjs';

function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'scopeway-test-'));
  const put = (file, text) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  };
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = message => {
    git('add', '--all');
    git('-c', 'user.name=Scopeway', '-c', 'user.email=scopeway@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, put, git, commit };
}

const requirement = (file = 'tests/count.test.mjs') => ({
  schemaVersion: 2,
  requirements: [{ id: 'count', requirement: 'The default count is one', test: { name: 'default count', ...(file ? { file } : {}) } }]
});
const tap = 'TAP version 13\nok 1 - default count\n1..1\n';

test('verification runs committed tests without local files and rejects stale receipts', async t => {
  const { root, put, git, commit } = fixture(t);
  git('init', '-q');
  put('.gitignore', '.work/\n');
  put('scopeway.acceptance.json', JSON.stringify(requirement()));
  put('tests/count.test.mjs', [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { count } from '../settings.mjs';",
    "test('default count', () => assert.equal(count, 1));"
  ].join('\n'));
  commit('Add acceptance test');
  put('settings.mjs', 'export const count = 1;\n');
  assert.equal((await runVerification(root)).suitePassed, false);
  assert.equal((await checkVerification(root)).passed, false);
  const passing = commit('Add committed settings');
  assert.equal((await runVerification(root)).suitePassed, true);
  assert.equal((await checkVerification(root)).revision, passing);
  assert.equal((await checkVerification(root)).passed, true);
  put('settings.mjs', 'export const count = 2;\n');
  commit('Change the settings');
  assert.equal((await checkVerification(root)).requirements[0].status, 'stale');
  assert.equal((await runVerification(root)).suitePassed, false);
  assert.equal((await checkVerification(root)).passed, false);
  assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
});

test('verification requires a fresh external report and a successful runner', async t => {
  const { root, put, git, commit } = fixture(t);
  git('init', '-q');
  put('.gitignore', '.work/\n');
  put('scopeway.acceptance.json', JSON.stringify(requirement(null)));
  put('tracked.tap', tap);
  put('runner.mjs', 'process.stdout.write(' + JSON.stringify(tap) + ');');
  commit('Add external runner');
  put('.work/previous.tap', tap);
  const imported = await runVerification(root, { tap: '.work/previous.tap' });
  assert.equal(imported.suitePassed, true);
  assert.equal(imported.provenance, 'external-import');
  assert.equal((await checkVerification(root)).passed, false);
  const options = { tap: '-', runnerCommand: ['node', 'runner.mjs'] };
  assert.equal((await runVerification(root, options)).provenance, 'commit-checkout');
  assert.equal((await checkVerification(root)).passed, true);
  await assert.rejects(
    runVerification(root, { ...options, tap: 'tracked.tap' }),
    /report path absent from the commit/
  );

  put('runner.mjs', 'process.stdout.write(' + JSON.stringify(tap) + '); process.exitCode = 1;');
  commit('Runner exits with an error');
  assert.equal((await runVerification(root, options)).suitePassed, false);
  assert.equal((await checkVerification(root)).passed, false);

  put('scopeway.acceptance.json', JSON.stringify(requirement('tests/count.test.mjs')));
  put('runner.mjs', [
    "import { writeFileSync } from 'node:fs';",
    "import path from 'node:path';",
    "const file = path.resolve('tests/count.test.mjs').replaceAll(path.sep, '/');",
    "writeFileSync('fresh.xml', '<testsuite tests=\"1\"><testcase name=\"default count\" file=\"' + file + '\"/></testsuite>');"
  ].join('\n'));
  commit('Add fresh JUnit reporter');
  const junit = await runVerification(root, { junit: 'fresh.xml', runnerCommand: ['node', 'runner.mjs'] });
  assert.equal(junit.suitePassed, true);
  assert.equal((await checkVerification(root)).passed, true);
});

test('report parsers require complete suites and exact file selectors', () => {
  const named = parseContract(requirement(null));
  const withFile = parseContract(requirement());
  assert.equal(parseTapOutput(tap, named).suitePassed, true);
  assert.equal(parseTapOutput(tap, withFile).tests[0].status, 'missing');
  assert.equal(parseTapOutput(tap + 'Bail out! test process crashed\n', named).suitePassed, false);
  assert.equal(parseTapOutput(tap.replace('1..1', '1..2'), named).suitePassed, false);
  assert.equal(parseTapOutput(tap.replace('1..1', ''), named).suitePassed, false);
  assert.equal(parseTapOutput('TAP version 13\n# Subtest: suite\n    ok 1 - default count\n    1..1\nok 1 - suite\n1..1\n', named).suitePassed, true);
  assert.equal(parseTapOutput('TAP version 13\n# Subtest: suite\n    ok 1 - default count\nok 1 - suite\n1..1\n', named).suitePassed, false);

  const suite = inner => '<testsuite>' + inner + '</testsuite>';
  const record = file => "<testcase name='default count' " + (file ? "file='" + file + "'" : '') + '/>';
  assert.equal(parseJunitXml(suite(record('./tests/count.test.mjs')), withFile).tests[0].status, 'passed');
  assert.equal(parseJunitXml(suite(record('other-tests/count.test.mjs')), withFile).tests[0].status, 'missing');
  assert.equal(parseJunitXml(suite(record()), withFile).tests[0].status, 'missing');
  assert.equal(parseJunitXml(suite(record('tests/count.test.mjs')).replace('</testsuite>', ''), withFile).suitePassed, false);
  assert.equal(parseJunitXml("<testsuite failures='1'>" + record('tests/count.test.mjs') + '</testsuite>', withFile).suitePassed, false);
  assert.equal(parseJunitXml("<testsuite tests='2'>" + record('tests/count.test.mjs') + '</testsuite>', withFile).suitePassed, false);
  assert.equal(parseJunitXml(suite('<testcase name="default count" file="tests/count.test.mjs"><system-out><![CDATA[<failure/>]]></system-out></testcase>'), withFile).suitePassed, true);
});

test('changed-file checks handle the first commit, Unicode paths, renames and invalid refs', async t => {
  const { root, put, git, commit } = fixture(t);
  git('init', '-q');
  git('config', 'core.quotePath', 'true');
  put('staged.mjs', '// TODO: initial feature\n');
  git('add', 'staged.mjs');
  const initial = await runCheck(root, { strict: true });
  assert.deepEqual(initial.hygiene.checkedFiles, ['staged.mjs']);
  assert.equal(initial.passed, false);
  assert.equal((await generateExplain(root)).totalFiles, 1);
  const before = commit('First commit');
  put('café.mjs', '// TODO: next feature\n');
  git('add', 'café.mjs');
  const unicode = await runCheck(root, { strict: true });
  assert.deepEqual(unicode.hygiene.checkedFiles, ['café.mjs']);
  assert.equal(unicode.passed, false);
  await assert.rejects(runCheck(root, { base: 'unknown-ref' }), /git rev-parse failed/);
  await assert.rejects(generateExplain(root, { base: 'unknown-ref' }), /git rev-parse failed/);
  git('mv', 'staged.mjs', 'renamed.mjs');
  const explain = await generateExplain(root, { base: before });
  assert.deepEqual(explain.areas[0].files.map(entry => [entry.status, entry.file, entry.added]), [
    ['A', 'café.mjs', 1], ['R', 'renamed.mjs', 0]
  ]);
});

test('strict hygiene and UX catch inline comments and short interactive views', async t => {
  const { root, put } = fixture(t);
  put('widget.mjs', [
    'const documentation = "https://example.invalid/TODO";',
    'const example = "/* TODO */";',
    'const count = 1; // TODO: handle updates',
    'const rows = []; /* FIXME: add data */'
  ].join('\n'));
  const issues = scanCodeHygiene(root, ['widget.mjs']).issues;
  assert.deepEqual(issues.map(issue => [issue.rule, issue.line]), [['placeholder', 3], ['placeholder', 4]]);
  put('widget.tsx', "import { useEffect } from 'react';\nexport function Widget({ load }) {\n  useEffect(() => load(), [load]);\n  return <div>Ready</div>;\n}");
  const ux = await checkUx(root, { files: ['widget.tsx'], strict: true });
  assert.equal(ux.passed, false);
  assert.deepEqual(ux.stateWarnings[0].missingStates, ['empty', 'loading', 'error', 'mobile']);
});

test('compact logs retain and search large outputs and replace stale launch logs', async t => {
  const { root } = fixture(t);
  const script = [
    "process.stdout.write('beginningmarker\\n');",
    "process.stderr.write('stderrmarker\\n');",
    "process.stdout.write(('x'.repeat(850)+'\\n').repeat(6200));",
    "process.stdout.write('endingmarker\\n');"
  ].join(' ');
  const run = await runCompact(root, ['node', '-e', script]);
  assert.equal(run.passed, true);
  assert.equal(run.totalLines, 6203);
  const log = fs.readFileSync(path.join(root, run.logFile), 'utf8');
  assert.ok(log.startsWith('beginningmarker\nstderrmarker\n'));
  assert.ok(log.endsWith('endingmarker\n'));
  assert.ok(Buffer.byteLength(log) > 4 * 1024 * 1024);
  assert.equal((await searchFile(root, { query: 'beginningmarker endingmarker' })).results.length, 2);
  const failed = await runCompact(root, ['scopeway-missing-fixture-executable']);
  assert.equal(failed.passed, false);
  assert.match(failed.launchError, /ENOENT/);
  assert.equal((await searchFile(root, { query: 'endingmarker' })).matchedChunks, 0);
});

test('UI presets install their shared stylesheet and parity cases receive independent inputs', async t => {
  const { root } = fixture(t);
  for (const name of ['web-ui', 'ui-primitives', 'content-hierarchy']) {
    const { example, blueprint } = usePreset(root, name);
    assert.match(fs.readFileSync(path.join(root, example), 'utf8'), /import '\.\/web-ui-tokens.css'/);
    assert.deepEqual(blueprint.companions, ['.scopeway/blueprints/examples/web-ui-tokens.css']);
    assert.ok(fs.statSync(path.join(root, blueprint.companions[0])).size > 0);
  }
  const input = { quantity: 1 };
  const result = await runParitySuite([{ id: 'quantity', input }], {
    legacy: value => ++value.quantity,
    candidate: value => value.quantity
  });
  assert.equal(result.passed, false);
  assert.equal(input.quantity, 1);
  const binary = Buffer.from([21]);
  const bits = await runParitySuite([{ id: 'binary', input: binary }], {
    legacy: value => { value[0] = 9; return value.readUInt8(0); },
    candidate: value => value.readUInt8(0)
  });
  assert.equal(bits.passed, false);
  assert.equal(bits.mismatches[0].actual.value, 21);
  assert.equal(binary[0], 21);
});
