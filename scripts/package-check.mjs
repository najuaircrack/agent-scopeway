import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execute } from '../src/commands.mjs';
import { digest, ensure, packageRoot, parseFlags, readJson, safePath, snapshot, writeAtomic } from '../src/lib.mjs';

const root = packageRoot();
const { flags, positionals } = parseFlags(process.argv.slice(2));
assert(positionals.length === 0 && Object.keys(flags).every(key => key === 'out'), 'Usage: npm run package:check -- [--out <new repository-relative directory>]');
assert(flags.out === undefined || typeof flags.out === 'string', '--out requires a directory');
const output = flags.out && safePath(root, flags.out);
assert(!output || !fs.existsSync(output), 'Choose an output directory that does not exist.');

const parent = safePath(root, '.work/package-check');
ensure(parent);
const scratch = fs.mkdtempSync(path.join(parent, 'run-'));
const artifact = path.join(scratch, 'artifact');
const launcher = path.join(scratch, 'npm launcher');
const target = path.join(scratch, 'existing project');
for (const directory of [artifact, launcher, target]) ensure(directory);
const cache = path.join(scratch, 'npm-cache');

async function command(executable, args, cwd) {
  const result = await execute(executable, args, {
    cwd, timeoutMs: 60000, maxOutputBytes: 1024 * 1024,
    env: { npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false' }
  });
  assert(!result.timedOut && !result.truncated, `${args[0]} did not return complete output in time.`);
  assert.equal(result.exitCode, 0, result.errorOutput || result.output.slice(-2500));
  return JSON.parse(result.output);
}

const manifest = readJson(root, 'package.json');
const [packed] = await command('npm', ['pack', '--offline', '--ignore-scripts', '--json', '--cache', cache, '--pack-destination', artifact], root);
assert.equal(packed.name, manifest.name);
assert.equal(packed.version, manifest.version);
const tarball = safePath(artifact, packed.filename, { allowMissing: false });
const archiveBytes = fs.readFileSync(tarball);
const sha256 = digest(archiveBytes);
const integrity = 'sha512-' + createHash('sha512').update(archiveBytes).digest('base64');
assert.equal(packed.integrity, integrity);

writeAtomic(launcher, 'package.json', { name: 'scopeway-package-launcher', private: true });
writeAtomic(target, 'package.json', { name: 'scopeway-package-fixture', private: true, type: 'module', scripts: { test: 'node --test' } });
writeAtomic(target, 'AGENTS.md', 'Preserve the project-owned instructions.\n');
writeAtomic(target, '.gitignore', 'coverage/\n');
writeAtomic(target, 'total.mjs', 'export const total = (amount, fee = 0) => amount + fee;\n');
writeAtomic(target, 'total.test.mjs', `import test from 'node:test';
import { strictEqual } from 'node:assert';
import { total } from './total.mjs';
test('keeps zero and adds fees', () => {
  strictEqual(total(0), 0);
  strictEqual(total(6, 2), 8);
});
`);

const projectFiles = ['package.json', 'AGENTS.md', '.gitignore', 'total.mjs', 'total.test.mjs'];
const unmanagedFiles = ['package.json', 'total.mjs', 'total.test.mjs'];
const original = snapshot(target, projectFiles);
const fromPackage = (...args) => command('npm', [
  'exec', '--offline', '--ignore-scripts', '--yes', '--cache', cache, `--package=${tarball}`,
  '--', 'scopeway', ...args, '--root', target
], launcher);
const fromProject = (...args) => command(process.execPath, ['tools/scopeway.mjs', ...args], target);

assert.deepEqual(await fromPackage('version'), { name: manifest.name, version: manifest.version });
const plan = await fromPackage('init', '--dry-run');
assert.equal(plan.conflicts.length, 0);
assert(plan.changes.some(change => change.path === 'tools/scopeway.mjs'));
assert.deepEqual(fs.readdirSync(target).sort(), [...projectFiles].sort(), 'An installation preview wrote project files.');
assert.deepEqual(snapshot(target, projectFiles), original);
writeAtomic(target, '.work/reviewed-plan.json', plan);
assert.equal((await fromPackage('init', '--plan', '.work/reviewed-plan.json')).changed, true);
assert.equal((await fromPackage('init', '--dry-run')).changes.length, 0);
assert.equal((await fromPackage('init')).changed, false);

const verification = await fromProject('verify', '--full');
assert.equal(verification.passed, true);
const skills = (await fromProject('skills', 'list')).skills.length;
const designSkills = (await fromProject('skills', 'list', '--category', 'design')).skills.length;
assert(skills > 0 && designSkills > 0, 'Default skills are missing from the installed package.');
for (const id of ['boardui', 'shadcn']) {
  assert.equal((await fromProject('skills', 'show', id)).id, id);
}
assert((await fromProject('route', '--file', 'total.mjs', '--phase', 'verify')).commands.some(check => check.id === 'test'));
const check = await fromProject('run', 'test');
assert.equal(check.exitCode, 0);
assert.equal(readJson(target, check.receipt).exitCode, 0);
assert.deepEqual(snapshot(target, unmanagedFiles), Object.fromEntries(unmanagedFiles.map(file => [file, original[file]])));
assert(!fs.existsSync(path.join(target, 'node_modules')) && !fs.existsSync(path.join(target, 'package-lock.json')));

const configPath = '.scopeway/config.json';
const config = readJson(target, configPath);
const removedSkill = 'motion-design';
assert(config.skills.selected.includes(removedSkill));
config.skills.selected = config.skills.selected.filter(id => id !== removedSkill);
writeAtomic(target, configPath, config);
const selectedConfig = snapshot(target, [configPath]);
const upgrade = await fromPackage('upgrade', '--dry-run');
assert.equal(upgrade.conflicts.length, 0);
assert(upgrade.changes.some(change => change.action === 'delete' && change.path.endsWith(`/${removedSkill}/SKILL.md`)));
assert.equal((await fromPackage('upgrade')).changed, true);
assert.deepEqual(snapshot(target, [configPath]), selectedConfig);
assert.equal((await fromProject('skills', 'list')).skills.length, skills - 1);
assert.equal((await fromProject('verify')).passed, true);

assert.equal((await fromPackage('remove', '--dry-run')).conflicts.length, 0);
assert.equal((await fromPackage('remove')).changed, true);
assert(!fs.existsSync(path.join(target, 'tools/scopeway.mjs')));
assert(!fs.existsSync(path.join(target, '.scopeway/install.json')));
assert.deepEqual(snapshot(target, projectFiles), original);
assert.deepEqual(snapshot(target, [configPath]), selectedConfig);

const results = {
  schemaVersion: 1, name: manifest.name, version: manifest.version, tarball: packed.filename,
  bytes: archiveBytes.length, files: packed.entryCount, sha256, integrity,
  node: process.version, platform: process.platform, skills, designSkills,
  verified: ['npm executable', 'read-only preview', 'reviewed install', 'repeat install', 'runtime verification',
    'scoped route and registered test', 'selection upgrade', 'managed removal and file preservation']
};
writeAtomic(artifact, 'SHA256SUMS', `${sha256}  ${packed.filename}\n`);
writeAtomic(artifact, 'package-check.json', results);
if (output) {
  const destination = safePath(root, flags.out);
  ensure(path.dirname(destination));
  assert(!fs.existsSync(destination), 'Output directory became occupied.');
  fs.renameSync(safePath(scratch, 'artifact', { allowMissing: false }), destination);
}
console.log(JSON.stringify({ ...results, directory: path.relative(root, output || artifact).replaceAll('\\', '/') }, null, 2));
