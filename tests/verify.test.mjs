import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { applyInstall } from '../src/install.mjs';
import { packageRoot } from '../src/lib.mjs';
import { verify } from '../src/verify.mjs';
import { execute } from '../src/commands.mjs';

test('public verification detects installed runtime drift, removal and a missing receipt', async t => {
  const scratch = path.join(packageRoot(), '.work', 'verify-tests');
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, 'project-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(scratch));
    assert.match(path.basename(root), /^project-/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'verification-fixture', private: true }));
  applyInstall(root);
  assert.equal((await verify(root)).passed, true);

  const relative = '.scopeway/runtime/src/metrics.mjs';
  const file = path.join(root, relative);
  const original = fs.readFileSync(file);
  fs.appendFileSync(file, '\nexport const unexpectedChange = true;\n');
  let result = await verify(root);
  assert.equal(result.passed, false);
  assert.ok(result.errors.some(error => error.path === relative));

  fs.unlinkSync(file);
  const cli = spawnSync(process.execPath, ['tools/scopeway.mjs', 'verify'], { cwd: root, encoding: 'utf8', windowsHide: true });
  assert.equal(cli.status, 1, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).passed, false);
  assert.ok(JSON.parse(cli.stdout).errors.some(error => error.path === relative));

  fs.writeFileSync(file, original);
  assert.equal((await verify(root)).passed, true);
  fs.unlinkSync(path.join(root, '.scopeway/install.json'));
  result = await verify(root);
  assert.equal(result.passed, false);
  assert.ok(result.errors.some(error => error.name === 'managed installation'));
});

test('installed verification reports broken schema references and forbidden required properties', t => {
  const scratch = path.join(packageRoot(), '.work', 'verify-tests');
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, 'schema-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(scratch));
    assert.match(path.basename(root), /^schema-/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  applyInstall(root);
  const file = path.join(root, '.scopeway/runtime/schemas/task.schema.json');
  const original = fs.readFileSync(file, 'utf8');
  for (const [mutate, expected] of [
    [schema => { delete schema.$defs; }, /Unresolved local schema reference/],
    [schema => { delete schema.properties.createdAt; }, /Required property is forbidden.*createdAt/]
  ]) {
    const schema = JSON.parse(original);
    mutate(schema);
    fs.writeFileSync(file, JSON.stringify(schema));
    const result = spawnSync(process.execPath, ['tools/scopeway.mjs', 'verify'], { cwd: root, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.passed, false);
    assert(report.errors.some(error => error.name === 'JSON Schema structure' && error.file === 'schemas/task.schema.json' && expected.test(error.message)));
  }
  fs.writeFileSync(file, original);
  const restored = spawnSync(process.execPath, ['tools/scopeway.mjs', 'verify'], { cwd: root, encoding: 'utf8', windowsHide: true });
  assert.equal(restored.status, 0, restored.stderr);
  assert(JSON.parse(restored.stdout).checks.some(check => check.name === 'JSON Schema structure' && check.passed));
});

test('the release package ships the logo and useful fixtures without repository-only artifacts', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot(), 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(manifest.dependencies ?? {}), []);
  assert.deepEqual(Object.keys(manifest.optionalDependencies ?? {}), []);
  for (const hook of ['preinstall', 'install', 'postinstall', 'prepare', 'prepack', 'postpack', 'prepublish', 'prepublishOnly', 'publish', 'postpublish']) {
    assert(!Object.hasOwn(manifest.scripts ?? {}, hook), hook);
  }
  const result = await execute('npm', ['pack', '--dry-run', '--offline', '--ignore-scripts', '--json'], {
    cwd: packageRoot(), timeoutMs: 30000, maxOutputBytes: 262144
  });
  assert.equal(result.exitCode, 0, result.errorOutput);
  const [archive] = JSON.parse(result.output);
  const files = new Set(archive.files.map(entry => entry.path));
  for (const expected of ['bin/scopeway.mjs', 'README.md', 'assets/scopeway.svg',
    'bench/fixtures/room-booking/src/bookings.mjs', 'bench/fixtures/dependency-plan/src/plan.mjs',
    'docs/benchmarks/evidence/room-booking-agentrouter-20261204/results.json', 'docs/benchmarks/design-comparison.md', 'docs/skills/design.md',
    'bench/proof-handoff.mjs', 'docs/benchmarks/proof-handoff.md', 'docs/setup/release.md']) {
    assert(files.has(expected), expected);
  }
  assert.deepEqual([...files].filter(file => /(^|\/)(\.work|\.scopeway|__pycache__)\//.test(file) ||
    file.startsWith('tests/') || file.startsWith('scripts/') || file.includes('landing-review') ||
    file.startsWith('docs/benchmarks/evidence/') && /\.(?:png|jpe?g|webp|mp4)$/i.test(file)), []);
  const catalog = JSON.parse(fs.readFileSync(path.join(packageRoot(), 'skills', 'catalog.json'), 'utf8'));
  const skillInventory = ['skills/catalog.json', 'skills/' + catalog.licenseFile, ...catalog.skills.flatMap(entry =>
    ['skills/' + entry.path, ...(entry.files ?? []).map(file => 'skills/' + file.path)])];
  assert.deepEqual([...files].filter(file => file.startsWith('skills/')).sort(), skillInventory.sort());
});
