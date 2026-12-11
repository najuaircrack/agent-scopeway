import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { matchesGlob, parseFlags, writeAtomic } from '../src/lib.mjs';
import { detectCommands } from '../src/config.mjs';
import { initRepository } from '../src/init.mjs';
import { addBlueprint, listBlueprints, listPresets, matchBlueprints, removeBlueprint, showBlueprint, usePreset } from '../src/blueprints.mjs';
import { scanCodeHygiene, scanWorkspaceHygiene } from '../src/check.mjs';
import { checkUx, initUxContract } from '../src/ux.mjs';
import { compactOutput, runCompact, searchFile, stripAnsi } from '../src/context.mjs';
import { formatVerificationMarkdown, parseContract, parseJunitXml, parseTapOutput } from '../src/verify.mjs';
import { run } from '../src/cli.mjs';
import { createOrderHandler } from '../presets/examples/backend-api-route.mjs';
import { runCli } from '../presets/examples/cli-command.mjs';
import { FrameParseError, parseFrame } from '../presets/examples/binary_parser.mjs';
import { runParitySuite } from '../presets/examples/porting_parity.mjs';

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
    const gitignoreText = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
    assert.match(gitignoreText, /node_modules\//);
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

    writeAtomic(
      root,
      'src/lazy.rs',
      [
        'pub fn handle(x: i32) -> i32 {',
        '  // ... rest of implementation omitted for brevity',
        '  todo!("finish later")',
        '}'
      ].join('\n')
    );
    const lazyReport = scanCodeHygiene(root, ['src/lazy.rs'], { disallowPlaceholders: true });
    assert.equal(lazyReport.passed, false);
    assert.equal(lazyReport.issues.some(i => i.rule === 'lazy-truncation'), true);
    assert.equal(lazyReport.issues.some(i => i.rule === 'placeholder'), true);

    writeAtomic(root, 'public/styles.css', Array.from({ length: 650 }, (_, i) => `.c${i} { color: red; }`).join('\n'));
    writeAtomic(root, 'src/unused.mjs', "import {\n  usedFn,\n  unusedFn\n} from './other.mjs';\nexport const run = () => usedFn();\n");
    writeAtomic(root, '.tmp-debug.png', 'fake-png');

    const extraReport = scanCodeHygiene(root, ['public/styles.css', 'src/unused.mjs'], { maxFileLines: 600 });
    assert.equal(extraReport.issues.some(i => i.file === 'public/styles.css' && i.rule === 'max-file-lines'), true);
    assert.equal(extraReport.issues.some(i => i.file === 'src/unused.mjs' && i.rule === 'unused-import'), true);

    const workspaceIssues = scanWorkspaceHygiene(root);
    assert.equal(workspaceIssues.some(i => i.file === '.tmp-debug.png' && i.rule === 'temp-artifact'), true);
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

    writeAtomic(root, 'src/BloatedCard.tsx', [
      'export function BloatedCard() {',
      '  return (',
      '    <article className="card">',
      '      <h3>Stripe Billing</h3>',
      '      <p>ID: sub_1928374</p>',
      '      <p>Region: us-east-1</p>',
      '      <p>Owner: billing@acme.io</p>',
      '      <span>Active</span><span>PCI-DSS</span><span>Auto-renew</span><span>Webhook v2</span>',
      '      <button>Manage</button><button>Logs</button><button>Delete</button>',
      '    </article>',
      '  );',
      '}'
    ].join('\n'));
    const cardReport = await checkUx(root, { files: ['src/BloatedCard.tsx'], strict: true });
    assert.equal(cardReport.passed, false);
    assert.equal(cardReport.cardWarnings.length, 1);
    assert.equal(cardReport.cardWarnings[0].reasons.length, 3);

    writeAtomic(root, 'src/CleanCard.tsx', [
      'export function CleanCard() {',
      '  return (',
      '    <article className="card">',
      '      <svg aria-hidden="true"></svg>',
      '      <h3>Stripe Billing</h3>',
      '      <p>$48,290</p>',
      '      <button>Manage</button>',
      '      <details><summary>Details</summary><dd>a</dd><dd>b</dd><dd>c</dd><dd>d</dd><dd>e</dd><dd>f</dd></details>',
      '    </article>',
      '  );',
      '}'
    ].join('\n'));
    const cleanCardReport = await checkUx(root, { files: ['src/CleanCard.tsx'], strict: true });
    assert.equal(cleanCardReport.passed, true);
    assert.equal(cleanCardReport.cardWarnings.length, 0);

    writeAtomic(root, 'src/NestedCard.tsx', [
      'export function NestedCard() {',
      '  return (',
      '    <div className="card">',
      '      <div><h3>Nested Title</h3></div>',
      '      <div><p>A</p><p>B</p><p>C</p><p>D</p><span>E</span><span>F</span><span>G</span></div>',
      '      <div><button>One</button><button>Two</button><button>Three</button></div>',
      '    </div>',
      '  );',
      '}'
    ].join('\n'));
    const nestedCardReport = await checkUx(root, { files: ['src/NestedCard.tsx'], strict: true });
    assert.equal(nestedCardReport.passed, false);
    assert.equal(nestedCardReport.cardWarnings.length, 1);
    assert.equal(nestedCardReport.cardWarnings[0].reasons.length, 3);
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
    'ok 3 - retries timeout # SKIP not ready',
    '1..3'
  ].join('\n');
  const tapContract = { requirements: contract.requirements.map(entry => ({ ...entry, test: { name: entry.test.name } })) };
  const tapResult = parseTapOutput(tap, tapContract);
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

test('all built-in blueprint presets are research-backed, install cleanly, and pass checks', async () => {
  const catalog = listPresets();
  assert.equal(catalog.presets.length >= 15, true);
  for (const preset of catalog.presets) {
    assert.equal(preset.sources.length >= 2, true, `Preset ${preset.id} needs >= 2 authoritative sources`);
    for (const source of preset.sources) {
      assert.match(source.url, /^https:\/\//);
    }
  }

  const root = makeTempRepo();
  try {
    const installed = usePreset(root, 'web-ui');
    assert.equal(installed.preset, 'web-ui');
    assert.equal(fs.existsSync(path.join(root, installed.example)), true);

    const rustInstalled = usePreset(root, 'rust-service');
    assert.equal(rustInstalled.preset, 'rust-service');
    assert.equal(matchBlueprints(root, ['src/ledger.rs']).matches[0].id, 'rust-service');

    const portingInstalled = usePreset(root, 'language-porting');
    assert.equal(portingInstalled.preset, 'language-porting');
    assert.equal(matchBlueprints(root, ['migration/parity.mjs']).matches[0].id, 'language-porting');

    const uxReport = await checkUx(root, { files: [installed.example], strict: true });
    assert.equal(uxReport.passed, true);

    const matched = matchBlueprints(root, ['src/components/Dashboard.tsx']);
    assert.equal(matched.matches.length, 1);
    assert.equal(matched.matches[0].id, 'web-ui');
    assert.equal(matched.matches[0].sources.length >= 2, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detectCommands supports Rust, Go, Python, Java, and C# repositories', () => {
  const cases = [
    ['Cargo.toml', 'cargo'],
    ['go.mod', 'go'],
    ['pyproject.toml', 'pytest'],
    ['pom.xml', 'mvn'],
    ['App.csproj', 'dotnet']
  ];
  for (const [manifest, expectedExecutable] of cases) {
    const root = makeTempRepo();
    try {
      writeAtomic(root, manifest, '# manifest\n');
      const commands = detectCommands(root);
      assert.equal(commands.test?.executable, expectedExecutable);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

test('preset JS reference examples and language-porting parity harness execute cleanly', async () => {
  const unauth = await createOrderHandler({ session: null, body: {}, store: { create: async () => ({}) } });
  assert.equal(unauth.status, 401);
  const created = await createOrderHandler({
    session: { userId: 'u-1' },
    body: { itemId: 'sku_1', quantity: 2 },
    store: { create: async order => ({ id: 'ord-1', ...order }) }
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.ownerId, 'u-1');

  let out = '';
  let err = '';
  const codeOk = runCli(['--input', 'data.json', '--json'], {
    stdout: { write: s => { out += s; } },
    stderr: { write: s => { err += s; } }
  });
  assert.equal(codeOk, 0);
  assert.equal(JSON.parse(out).input, 'data.json');
  assert.equal(err, '');

  const validFrame = new Uint8Array([0x53, 0x43, 0x50, 0x57, 1, 0, 0, 0, 0, 3, 0x61, 0x62, 0x63]);
  const parsed = parseFrame(validFrame);
  assert.equal(parsed.version, 1);
  assert.equal(parsed.payloadLength, 3);
  assert.throws(() => parseFrame(new Uint8Array([0x53, 0x43, 0x50, 0x57, 1, 0, 0, 0, 0, 99])), FrameParseError);

  const parityPass = await runParitySuite(
    [{ id: 'sum', input: [2, 3] }, { id: 'zero', input: [0, 0] }],
    { legacy: ([a, b]) => ({ total: a + b, ok: true }), candidate: ([a, b]) => ({ ok: true, total: a + b }) }
  );
  assert.equal(parityPass.passed, true);
  assert.equal(parityPass.matched, 2);

  const parityFail = await runParitySuite(
    [{ id: 'drift', input: [2, 3] }],
    { legacy: ([a, b]) => a + b, candidate: ([a, b]) => a * b }
  );
  assert.equal(parityFail.passed, false);
  assert.equal(parityFail.mismatches.length, 1);
});

test('context run and BM25 search compact noisy output and retrieve buried errors', async () => {
  assert.equal(stripAnsi('\x1B[31mError:\x1B[0m boom'), 'Error: boom');

  const noisy = Array.from({ length: 120 }, (_, i) =>
    i === 64 ? 'TypeError: Cannot read properties of undefined at src/billing.ts:42:11' : `ok ${i + 1} - passing check`
  ).join('\n');
  const compacted = compactOutput(noisy, { maxLines: 20 });
  assert.equal(compacted.totalLines, 120);
  assert.equal(compacted.omittedLines > 90, true);
  assert.equal(compacted.lines.some(line => line.includes('src/billing.ts:42:11')), true);

  const root = makeTempRepo();
  try {
    const script = [
      'for (let i = 1; i <= 100; i++) {',
      '  if (i === 55) console.log("FATAL: payment_gateway_timeout at src/pay.mjs:88:4");',
      '  else console.log("ok " + i + " passing");',
      '}'
    ].join(' ');
    const ran = await runCompact(root, ['node', '-e', script], { maxLines: 20, out: '.work/test-run.log' });
    assert.equal(ran.passed, true);
    assert.equal(ran.totalLines, 100);
    assert.equal(ran.omittedLines > 70, true);
    assert.equal(ran.output.some(line => line.includes('payment_gateway_timeout')), true);
    assert.equal(fs.existsSync(path.join(root, '.work/test-run.log')), true);

    const found = await searchFile(root, { file: '.work/test-run.log', query: 'payment_gateway_timeout pay.mjs', limit: 3 });
    assert.equal(found.results.length >= 1, true);
    assert.equal(found.results[0].snippet.includes('payment_gateway_timeout'), true);
    assert.equal(found.results[0].startLine <= 55 && found.results[0].endLine >= 55, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
