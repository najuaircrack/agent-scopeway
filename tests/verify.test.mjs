import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { applyInstall } from '../src/install.mjs';
import { packageRoot } from '../src/lib.mjs';
import { verify } from '../src/verify.mjs';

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
