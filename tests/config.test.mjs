import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defaults, createConfig, saveConfig, loadConfig, validateConfig } from '../src/config.mjs';

test('configuration preserves independent first-party packages and rejects unsafe commands', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-config-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const config = createConfig(root, { project: { name: 'Example' }, modules: [{ id: 'lib', path: 'packages/lib' }] });
  saveConfig(root, config);
  assert.equal(loadConfig(root).modules[0].path, 'packages/lib');
  assert.equal(defaults.source.protectedPaths.includes('packages/'), false);
  assert.throws(() => validateConfig({ ...config, commands: { test: { executable: 'node', args: [], cwd: '../outside' } } }), /cwd/);
  assert.throws(() => validateConfig({ ...config, schemaVersion: 2 }), /Unsupported/);
  assert.equal(config.adapters.codex.skillDiscovery,'index');
  assert.throws(() => validateConfig({ ...config, adapters:{codex:{enabled:true,skillDiscovery:'everything'}} }), /discovery mode/);
});
