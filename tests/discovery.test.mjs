import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConfig, loadConfig, saveConfig } from '../src/config.mjs';
import { discover, inventory, readSource } from '../src/discovery.mjs';

function fixture(t) {
  const scratch = fileURLToPath(new URL('../.work/tests/', import.meta.url));
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, 'discovery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(root, relative, body) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
}

test('manifest metadata preserves first-party packages without reading or executing source', t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'public-fixture', workspaces: ['packages/*'], scripts: { test: 'node dangerous-never-run.mjs', 'check:types': 'tsc --noEmit' } });
  write(root, 'packages/api/package.json', { name: '@fixture/api', scripts: { test: 'node test.mjs' }, dependencies: { express: '1' } });
  write(root, 'packages/api/src/index.mjs', 'throw new Error("source must remain unread during discovery");');
  write(root, 'packages/ui/package.json', { name: '@fixture/ui', scripts: { build: 'vite build' }, devDependencies: { typescript: '1' } });
  write(root, 'packages/ui/src/view.tsx', 'export const View = () => <main>Fixture</main>;');
  write(root, 'sdk/local.mjs', 'export const sdk = true;');
  write(root, 'runtime/local.mjs', 'export const runtime = true;');
  write(root, 'AGENTS.md', 'Root guidance');
  write(root, 'packages/ui/AGENTS.md', 'UI guidance');
  write(root, 'node_modules/dep/index.mjs', 'export const thirdParty = true;');
  const originalOpen = fs.openSync;
  let result;
  fs.openSync = (file, ...args) => {
    assert(!String(file).endsWith('.mjs') && !String(file).endsWith('.tsx'), 'discovery read a source body');
    return originalOpen(file, ...args);
  };
  try { result = discover(root); } finally { fs.openSync = originalOpen; }
  assert.equal(result.project.name, 'public-fixture');
  assert(result.sources.includes('packages/api/src/index.mjs'));
  assert(result.sources.includes('packages/ui/src/view.tsx'));
  assert(result.sources.includes('sdk/local.mjs'));
  assert(result.sources.includes('runtime/local.mjs'));
  assert(!result.sources.some(file => file.startsWith('node_modules/')));
  assert.equal(result.modules.find(module => module.path === 'packages/ui').language, 'typescript');
  assert.deepEqual(result.modules.find(module => module.path === 'packages/ui').instructions, ['AGENTS.md', 'packages/ui/AGENTS.md']);
  assert.deepEqual(result.commands['packages-api:test'].args, ['run', 'test']);
  assert.equal(result.commands.test.executable, 'npm');
  assert.equal(result.commands.test.verified, false);
  assert.equal(result.coverage.sourceBodiesRead, false);
  assert.equal(result.coverage.commandsExecuted, false);
  assert.equal(result.coverage.complete, true);
  assert(!fs.existsSync(path.join(root, 'executed')));
  assert.doesNotThrow(() => createConfig(root, result));
});

test('discovery excludes protected data, task history and declared outputs before traversal', t => {
  const root = fixture(t);
  for (const relative of ['secrets/key.mjs', 'sessions/session.md', 'transcripts/chat.md', '.codex/agents/role.toml', '.env', 'credentials.json', 'docs/agent/tasks/task.json', 'build/output.mjs', 'custom-private/source.mjs', 'packages/api/dist/generated.mjs']) write(root, relative, 'must not enter context');
  write(root, 'packages/api/src/index.mjs', 'export const value = true;');
  const config = loadConfig(root);
  config.source.protectedPaths.push('custom-private/');
  config.source.generatedPaths.push('packages/api/dist/');
  saveConfig(root, config);
  const result = discover(root);
  assert.deepEqual(result.sources, ['packages/api/src/index.mjs']);
  assert(result.coverage.skipped.excluded >= 8);
  assert.throws(() => inventory(root, { paths: ['secrets/'] }), /protected/);
  assert.throws(() => inventory(root, { paths: ['../'] }), /Unsafe|escapes/);
});

test('npm discovery preserves script case and avoids root and workspace command collisions', t => {
  const root = fixture(t);
  write(root, 'package.json', { scripts: { 'Test': 'node first.mjs', 'test': 'node second.mjs', 'app:test': 'node third.mjs' } });
  write(root, 'app/package.json', { scripts: { test: 'node fourth.mjs' } });
  const result = discover(root);
  assert.doesNotThrow(() => createConfig(root, result));
  assert.deepEqual(Object.values(result.commands).map(command => [command.cwd, command.args[1]]).sort(),
    [['.', 'Test'], ['.', 'app:test'], ['.', 'test'], ['app', 'test']].sort());
  assert.deepEqual(discover(root).commands, result.commands);
});

test('bounded inventories report incomplete file, depth and oversized-file coverage', t => {
  const root = fixture(t);
  write(root, 'a.mjs', 'export const a = 1;');
  write(root, 'b.mjs', 'export const b = 1;');
  write(root, 'nested/deep/value.mjs', 'export const value = 1;');
  const limited = discover(root, { maxFiles: 1 });
  assert.equal(limited.sources.length, 1);
  assert.equal(limited.coverage.complete, false);
  assert(limited.warnings.some(value => /file limit/.test(value)));
  const shallow = discover(root, { maxDepth: 1 });
  assert.equal(shallow.coverage.complete, false);
  const small = discover(root, { maxFileBytes: 4 });
  assert.equal(small.coverage.complete, false);
  assert.equal(small.coverage.skipped.large, 3);
});

test('linked directories and hard-linked files do not enter source discovery', t => {
  const root = fixture(t);
  write(root, 'source/value.mjs', 'export const value = 1;');
  fs.symlinkSync(path.join(root, 'source'), path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  fs.linkSync(path.join(root, 'source/value.mjs'), path.join(root, 'copy.mjs'));
  const result = discover(root);
  assert.equal(result.sources.length, 0);
  assert(result.coverage.skipped.linked >= 3);
  assert.throws(() => readSource(root, 'copy.mjs'), /ordinary/);
  assert.throws(() => inventory(root, { paths: ['linked'] }), /Linked/);
});

test('nested repositories need explicit root selection and non-Git projects remain usable', t => {
  const root = fixture(t);
  write(root, 'nested/.git', 'gitdir: not-read');
  write(root, 'nested/src/value.py', 'value = 1');
  write(root, 'docs/readme.md', 'Documentation');
  const result = discover(root);
  assert.equal(result.coverage.complete, false);
  assert.equal(result.coverage.skipped.nestedRepositories, 1);
  assert(!result.sources.includes('nested/src/value.py'));
  assert(inventory(root, { paths: ['nested'] }).files.some(file => file.path === 'nested/src/value.py'));
});

test('independent runtime manifests remain metadata and malformed manifests stay unverified', t => {
  const root = fixture(t);
  write(root, 'api/composer.json', { name: 'fixture/api' });
  write(root, 'engine/Cargo.toml', '[package]\nname = "engine"\nversion = "0.1.0"');
  write(root, 'worker/go.mod', 'module example.invalid/worker\ngo 1.24');
  write(root, 'bad/package.json', '{broken');
  const result = discover(root);
  assert.deepEqual(result.modules.map(module => module.language).sort(), ['go', 'javascript', 'php', 'rust']);
  assert.equal(result.coverage.complete, false);
  assert(result.warnings.some(value => value.includes('bad/package.json')));
  assert.deepEqual(result.commands, {});
});

test('long command and colliding module names retain valid unique identifiers', t => {
  const root = fixture(t);
  const script = 'test:' + 'a'.repeat(70);
  write(root, 'packages/with-a-long-module-identity/package.json', { scripts: { [script]: 'node test.mjs' } });
  write(root, 'a-b/package.json', {});
  write(root, 'a/b/package.json', {});
  const result = discover(root);
  assert.equal(new Set(result.modules.map(module => module.id)).size, 3);
  assert(Object.keys(result.commands).every(id => id.length <= 100));
  assert.doesNotThrow(() => createConfig(root, result));
});

test('narrowed source roots retain applicable root manifests while exposing declared script limits', t => {
  const root = fixture(t);
  const scripts = Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`check-${index}`, 'node check.mjs']));
  write(root, 'package.json', { name: 'root-metadata', scripts });
  write(root, 'src/value.mjs', 'export const value = true;');
  const config = loadConfig(root);
  config.source.roots = ['./src'];
  saveConfig(root, config);
  const result = discover(root);
  assert.equal(result.project.name, 'root-metadata');
  assert(result.sources.includes('src/value.mjs'));
  assert(result.sources.includes('package.json'));
  assert.equal(result.coverage.complete, false);
  assert.equal(Object.keys(result.commands).length, 200);
  assert(result.warnings.some(warning => /Script inventory/.test(warning)));
});
