import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { matchesGlob, parseFlags, writeAtomic } from '../src/lib.mjs';
import { detectCommands } from '../src/config.mjs';
import { initRepository } from '../src/init.mjs';
import { addBlueprint, listBlueprints, matchBlueprints, removeBlueprint, showBlueprint } from '../src/blueprints.mjs';
import { scanCodeHygiene } from '../src/check.mjs';
import { checkUx, initUxContract } from '../src/ux.mjs';
import { formatVerificationMarkdown, parseContract, parseJunitXml, parseTapOutput } from '../src/verify.mjs';
import { run } from '../src/cli.mjs';

function makeTempRepo() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-v2-'));
}

test('parseFlags treats --require and other boolean flags correctly before positionals', () => {
  const parsed = parseFlags(['verify', 'check', '--require', 'scopeway.acceptance.json', '--format', 'markdown']);
  assert.equal(parsed.flags.require, true);
  assert.equal(parsed.flags.format, 'markdown');
  assert.deepEqual(parsed.positionals, ['verify', 'check', 'scopeway.acceptance.json']);
});

test('matchesGlob matches nested directories, wildcards, and exact paths', () => {
  assert.equal(matchesGlob('src/routes/orders.ts', 'src/routes/**'), true);
  assert.equal(matchesGlob('src/routes/v1/orders.ts', 'src/routes/**'), true);
  assert.equal(matchesGlob('src/utils/math.ts', 'src/routes/**'), false);
  assert.equal(matchesGlob('src/a.mjs', 'src/*.mjs'), true);
});

test('initRepository creates config, blueprints dir, AGENTS.md block, and .gitignore entry without vendoring runtime', () => {
  const root = makeTempRepo();
  try {
    writeAtomic(root, 'package.json', { name: 'demo-app', scripts: { test: 'node --test', lint: 'eslint .' } });
    const dry = initRepository(root, { dryRun: true, claude: true });
    assert.equal(dry.dryRun, true);
    assert.equal(fs.existsSync(path.join(root, '.scopeway/config.json')), false);

    const applied = initRepository(root, { claude: true });
    assert.equal(applied.dryRun, false);
    assert.equal(fs.existsSync(path.join(root, '.scopeway/config.json')), true);
    assert.equal(fs.existsSync(path.join(root, '.scopeway/runtime')), false);
    assert.equal(fs.existsSync(path.join(root, 'AGENTS.md')), true);
    assert.equal(fs.existsSync(path.join(root, 'CLAUDE.md')), true);
    const agentsText = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.match(agentsText, /Reference Blueprints First/);
    assert.match(agentsText, /Mermaid flowchart/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('blueprints add, match by glob, and show golden example code', () => {
  const root = makeTempRepo();
  try {
    writeAtomic(root, 'src/routes/users.mjs', 'export function listUsers() {\n  return { data: [], error: null };\n}\n');
    addBlueprint(root, {
      id: 'api-route',
      title: 'REST API Route',
      files: ['src/routes/**'],
      example: 'src/routes/users.mjs',
      why: 'Keep response shapes consistent across all routes.',
      rules: ['Return { data, error }'],
      avoid: ['Silent empty catch blocks']
    });

    const listed = listBlueprints(root);
    assert.equal(listed.blueprints.length, 1);
    assert.equal(listed.blueprints[0].id, 'api-route');

    const matched = matchBlueprints(root, ['src/routes/orders.mjs']);
    assert.equal(matched.matches.length, 1);
    assert.equal(matched.matches[0].example, 'src/routes/users.mjs');

    const shown = showBlueprint(root, 'api-route');
    assert.match(shown.exampleCode, /export function listUsers/);

    const removed = removeBlueprint(root, 'api-route');
    assert.equal(removed.removed, true);
    assert.equal(listBlueprints(root).blueprints.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detectCommands skips recursive scopeway scripts and build', () => {
  const root = makeTempRepo();
  try {
    writeAtomic(root, 'package.json', {
      name: 'demo-app',
      scripts: {
        test: 'node --test',
        lint: 'eslint .',
        check: 'npx scopeway check',
        build: 'tsc'
      }
    });
    const commands = detectCommands(root);
    assert.deepEqual(Object.keys(commands).sort(), ['lint', 'test']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('hygiene scanner flags placeholders and obvious narrating comments', () => {
  const root = makeTempRepo();
  try {
    writeAtomic(
      root,
      'src/messy.mjs',
      [
        '// import something',
        '// Return early because Safari throws on empty ranges',
        '// @ts-expect-error legacy browser signature',
        'export function add(a, b) {',
        '  // return the sum',
        '  // TODO: handle overflow',
        '  console.log(a, b);',
        '  return a + b;',
        '}'
      ].join('\n')
    );

    const report = scanCodeHygiene(root, ['src/messy.mjs'], {
      disallowPlaceholders: true,
      disallowConsoleLog: true
    });
    assert.equal(report.passed, false);
    assert.equal(report.issues.some(i => i.rule === 'placeholder'), true);
    assert.equal(report.issues.some(i => i.rule === 'debug-log'), true);
    const narrating = report.issues.filter(i => i.rule === 'narrating-comment');
    assert.equal(narrating.length, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('ux check catches banned UI patterns, allows HTML placeholders, and warns on missing states', async () => {
  const root = makeTempRepo();
  try {
    initUxContract(root);
    const lines = [
      'export function Hero() {',
      '  const [items, setItems] = useState([]);',
      '  const handleClick = () => alert("hi");',
      '  return (',
      '    <section className="bg-gradient-to-r from-purple-500 to-indigo-600">',
      '      <h1>Lorem ipsum dolor sit amet</h1>',
      '      <input type="search" placeholder="Search items..." />',
      ...Array.from({ length: 24 }, (_, i) => `      <p>Row ${i}</p>`),
      '    </section>',
      '  );',
      '}'
    ];
    writeAtomic(root, 'src/Hero.tsx', lines.join('\n'));
    writeAtomic(root, 'src/Footer.tsx', '<form><input placeholder="Email" /></form>\n' + Array.from({ length: 30 }, (_, i) => `<p>Link ${i}</p>`).join('\n'));

    const report = await checkUx(root, { files: ['src/Hero.tsx', 'src/Footer.tsx'] });
    assert.equal(report.passed, false);
    assert.equal(report.violations.some(v => v.rule === 'generic-purple-gradient'), true);
    assert.equal(report.violations.some(v => v.rule === 'lorem-ipsum'), true);
    assert.equal(report.violations.some(v => v.rule === 'browser-alert'), true);
    assert.equal(report.violations.some(v => v.file === 'src/Footer.tsx'), false);
    assert.equal(report.stateWarnings.length, 1);
    assert.equal(report.stateWarnings[0].file, 'src/Hero.tsx');
    assert.deepEqual(report.stateWarnings[0].missingStates.sort(), ['empty', 'error', 'loading', 'mobile']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('verify parses JUnit XML and TAP test results accurately', () => {
  const contract = parseContract({
    schemaVersion: 2,
    requirements: [
      { id: 'req-pass', requirement: 'Passing test', test: { file: 'tests/a.test.js', name: 'handles valid input' } },
      { id: 'req-fail', requirement: 'Failing test', test: { file: 'tests/a.test.js', name: 'rejects negative' } },
      { id: 'req-skip', requirement: 'Skipped test', test: { file: 'tests/a.test.js', name: 'retries timeout' } }
    ]
  });

  const junit = `<?xml version="1.0"?>
  <testsuite>
    <testcase file="tests/a.test.js" name="handles valid input" />
    <testcase file="tests/a.test.js" name="rejects negative"><failure message="boom"/></testcase>
    <testcase file="tests/a.test.js" name="retries timeout"><skipped/></testcase>
  </testsuite>`;
  const junitResult = parseJunitXml(junit, contract);
  assert.equal(junitResult.suitePassed, false);
  assert.deepEqual(junitResult.tests.map(t => t.status), ['passed', 'failed', 'skipped']);

  const tap = [
    'TAP version 13',
    'ok 1 - handles valid input',
    'not ok 2 - rejects negative',
    'ok 3 - retries timeout # SKIP not ready'
  ].join('\n');
  const tapResult = parseTapOutput(tap, contract);
  assert.equal(tapResult.suitePassed, false);
  assert.deepEqual(tapResult.tests.map(t => t.status), ['passed', 'failed', 'skipped']);

  const markdown = formatVerificationMarkdown({
    passed: false,
    revision: '0123456789abcdef0123456789abcdef01234567',
    clean: true,
    source: 'spec.md',
    changes: { base: 'fedcba9876543210fedcba9876543210fedcba98', added: ['req-pass'], changed: [], removed: [] },
    requirements: [
      { id: 'req-pass', requirement: 'Passing test', test: { file: 'tests/a.test.js', name: 'handles valid input' }, status: 'passed', nextAction: 'Passed on current commit.' }
    ]
  });
  assert.match(markdown, /Scopeway Verification Report/);
  assert.match(markdown, /handles valid input/);
});

test('CLI help and version commands work cleanly', async () => {
  let output = '';
  await run(['help'], { write: chunk => { output += chunk; } });
  assert.match(output, /Agent Scopeway 0\.2\.0/);
  assert.match(output, /blueprint/);
  assert.match(output, /explain/);

  let versionOut = '';
  await run(['version'], { write: chunk => { versionOut += chunk; } });
  const parsed = JSON.parse(versionOut);
  assert.equal(parsed.name, 'agent-scopeway');
  assert.equal(parsed.version, '0.2.0');
});
