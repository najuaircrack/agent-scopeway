import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createConfig } from '../src/config.mjs';
import { digest, json, packageRoot, withLock } from '../src/lib.mjs';
import { applyInstall, applyRemove, applyUpgrade, planInstall, planRemove, planUpgrade, recoverInstall, verifyInstall } from '../src/install.mjs';

const scratch = path.join(packageRoot(), '.work', 'install-tests');

function write(root, relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : json(content));
}

const read = (root, relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const has = (root, relative) => fs.existsSync(path.join(root, relative));

function snapshot(root) {
  const files = {};
  const visit = relative => {
    for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
      if (entry.name === '.work') continue;
      const next = relative ? relative + '/' + entry.name : entry.name;
      if (entry.isDirectory()) visit(next);
      else files[next] = fs.readFileSync(path.join(root, next)).toString('base64');
    }
  };
  visit('');
  return files;
}

function fixture(t) {
  fs.mkdirSync(scratch, { recursive: true });
  const base = fs.mkdtempSync(path.join(scratch, 'case-'));
  const root = path.join(base, 'project with spaces');
  const sourceRoot = path.join(base, 'source package');
  fs.mkdirSync(root); fs.mkdirSync(sourceRoot);
  t.after(() => {
    assert.equal(path.dirname(path.resolve(base)), path.resolve(scratch));
    assert.match(path.basename(base), /^case-/);
    fs.rmSync(base, { recursive: true, force: true });
  });
  write(sourceRoot, 'package.json', { name: 'agent-scopeway', version: '1.0.0', type: 'module' });
  write(sourceRoot, 'LICENSE', 'Original fixture license\n');
  write(sourceRoot, 'bin/scopeway.mjs', "console.log('fixture-runtime-v1');\n");
  write(sourceRoot, 'src/cli.mjs', 'export const cli = true;\n');
  write(sourceRoot, 'src/app.mjs', 'export const value = 1;\n');
  write(sourceRoot, 'schemas/example.json', { type: 'object' });
  write(sourceRoot, 'rules/security.json', { schemaVersion: 1, id: 'security', title: 'Fixture security rule', sources: [], rules: [
    { id: 'FIX-001', title: 'Preserve the fixture boundary', level: 'required', appliesTo: ['fixture'], when: 'The fixture boundary is affected.', instruction: 'Preserve its owner and accepted behavior.', verify: 'Exercise the affected fixture behavior.', sources: [] }
  ] });
  write(sourceRoot, 'profiles/default.json', { id: 'default' });
  write(sourceRoot, 'docs/setup/README.md', '# Fixture setup\n');
  write(sourceRoot, 'docs/benchmarks/methodology.md', '# Fixture measurement protocol\n');
  write(sourceRoot, 'docs/research/private-reference.md', 'excluded research fixture');
  write(sourceRoot, 'src/private/record.json', { secret: 'excluded fixture' });
  write(sourceRoot, '.env', 'EXCLUDED=fixture');
  const skill = '---\nname: verification\ndescription: Verify affected behavior.\nlicense: MIT\n---\n\nUse the ordinary verification boundary.\n';
  const optional = '---\nname: optional-tool\ndescription: Optional boundary.\nlicense: MIT\n---\n\nAn optional fixture.\n';
  write(sourceRoot, 'skills/verification/SKILL.md', skill);
  write(sourceRoot, 'skills/optional-tool/SKILL.md', optional);
  const license = 'Original fixture skill license\n';
  write(sourceRoot, 'skills/LICENSE', license);
  write(sourceRoot, 'skills/catalog.json', { schemaVersion: 1, licenseFile: 'LICENSE', licenseSha256: digest(license), skills: [
    { id: 'verification', path: 'verification/SKILL.md', description: 'Verify affected behavior.', tags: ['verification'], sha256: digest(skill), license: 'MIT', origin: 'original' },
    { id: 'optional-tool', path: 'optional-tool/SKILL.md', description: 'Optional boundary.', tags: ['optional'], sha256: digest(optional), license: 'MIT', origin: 'original' }
  ] });
  const config = createConfig(root);
  config.adapters.codex.skillDiscovery = 'individual';
  config.skills.selected = ['verification'];
  config.rules.selected = ['security'];
  return { base, root, sourceRoot, config, options: { sourceRoot, config } };
}

function interruptedInstall(root, options, stopAt = 2) {
  const moduleUrl = new URL('../src/install.mjs', import.meta.url).href;
  const program = `import { applyInstall } from ${JSON.stringify(moduleUrl)};\napplyInstall(${JSON.stringify(root)}, { ...${JSON.stringify(options)}, onProgress(event) { if (event.phase === 'applied' && (event.index === ${JSON.stringify(stopAt)} || event.path === ${JSON.stringify(stopAt)})) process.exit(23); } });`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', program], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 23, result.stderr);
  assert.equal(has(root, '.scopeway/transaction.json'), true);
}

test('dry-run is read-only and installation pins selected content without changing application lockfiles', t => {
  const { root, sourceRoot, options } = fixture(t);
  const original = '# Project agreement\n\nKeep this rule.\n';
  const ignore = 'existing-output/';
  write(root, 'AGENTS.md', original);
  write(root, '.gitignore', ignore);
  write(root, 'package.json', { name: 'sample-project', private: true });
  write(root, 'package-lock.json', { lockfileVersion: 3, packages: { '': { name: 'sample-project' } } });
  const before = snapshot(root);
  const plan = planInstall(root, options);
  assert.deepEqual(snapshot(root), before);
  assert.equal(has(root, '.work'), false);
  assert.equal(plan.kind, 'install');
  assert.equal(plan.conflicts.length, 0);
  assert.equal(plan.expected['AGENTS.md'], digest(original));
  const result = applyInstall(root, { ...options, plan: JSON.parse(json(plan)) });
  assert.equal(result.changed, true);
  assert.equal(read(root, 'package-lock.json'), Buffer.from(before['package-lock.json'], 'base64').toString());
  assert.equal(read(root, 'package.json'), Buffer.from(before['package.json'], 'base64').toString());
  assert.equal(read(root, 'AGENTS.md').startsWith(original), true);
  assert.equal(read(root, '.gitignore').startsWith(ignore), true);
  assert.equal(read(root, '.scopeway/runtime/src/app.mjs'), read(sourceRoot, 'src/app.mjs'));
  assert.equal(has(root, '.scopeway/runtime/docs/research/private-reference.md'), false);
  assert.equal(read(root, '.scopeway/runtime/docs/benchmarks/methodology.md'), '# Fixture measurement protocol\n');
  assert.equal(has(root, '.scopeway/runtime/src/private/record.json'), false);
  assert.equal(has(root, '.scopeway/runtime/.env'), false);
  assert.equal(has(root, '.scopeway/runtime/skills/optional-tool/SKILL.md'), false);
  assert.deepEqual(JSON.parse(read(root, '.scopeway/runtime/skills/catalog.json')).skills.map(skill => skill.id), ['verification']);
  assert.match(read(root, '.agents/skills/scopeway-verification/SKILL.md'), /name: scopeway-verification/);
  assert.match(read(root, '.agents/skills/scopeway-verification/SKILL.md'), /\.scopeway\/runtime\/skills\/verification\/SKILL.md/);
  const cli = spawnSync(process.execPath, ['tools/scopeway.mjs'], { cwd: root, encoding: 'utf8', windowsHide: true });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.stdout.trim(), 'fixture-runtime-v1');
  const installed = snapshot(root);
  assert.deepEqual(planInstall(root, { sourceRoot }).changes, []);
  assert.equal(applyInstall(root, { sourceRoot }).changed, false);
  assert.deepEqual(snapshot(root), installed);
});

test('installed task journals stay out of Git additions across legacy upgrades and survive removal', t => {
  const { root } = fixture(t);
  const originalIgnore = 'cached/\n';
  const userAddition = '\nproject-output/\n';
  write(root, 'package.json', { name: 'task-privacy-fixture', private: true });
  write(root, '.gitignore', originalIgnore);
  const command = (executable, args) => {
    const result = spawnSync(executable, args, { cwd: root, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  const sourceCli = path.join(packageRoot(), 'bin/scopeway.mjs');
  const lifecycle = (...args) => JSON.parse(command(process.execPath, [sourceCli, ...args]));
  command('git', ['init', '--quiet']);
  lifecycle('init');
  const spec = {
    id: 'local-journal', title: 'Preserve a local journal', authorization: 'Synthetic installer regression',
    criteria: [{ id: 'C1', outcome: 'The local journal stays out of public contributions' }],
    nextAction: 'Review the repository Git additions.'
  };
  write(root, '.work/task.json', spec);
  command(process.execPath, ['tools/scopeway.mjs', 'task', 'start', '.work/task.json', '--actor', 'fixture', '--expect', '0']);
  const taskFile = 'docs/agent/tasks/local-journal.json';
  const taskBytes = read(root, taskFile);
  assert.equal(command('git', ['check-ignore', '--', taskFile]).trim(), taskFile);
  assert.equal(command('git', ['ls-files', '--others', '--exclude-standard', '--', taskFile]), '');
  const nestedSource = 'nested/docs/agent/tasks/source.json';
  write(root, nestedSource, { ordinaryProjectSource: true });
  assert.equal(command('git', ['ls-files', '--others', '--exclude-standard', '--', nestedSource]).trim(), nestedSource);

  // Reconstruct the prior release's owned block and receipt to exercise its upgrade.
  const receipt = JSON.parse(read(root, '.scopeway/install.json'));
  const ignoreEntry = receipt.entries.find(entry => entry.path === '.gitignore');
  const legacyIgnore = read(root, '.gitignore').replace('\n/docs/agent/tasks/', '');
  ignoreEntry.region = ignoreEntry.region.replace('\n/docs/agent/tasks/', '');
  ignoreEntry.new = { hash: digest(legacyIgnore), content: Buffer.from(legacyIgnore).toString('base64') };
  write(root, '.scopeway/install.json', receipt);
  write(root, '.gitignore', legacyIgnore + userAddition);
  assert.equal(command('git', ['ls-files', '--others', '--exclude-standard', '--', taskFile]).trim(), taskFile);
  const preview = lifecycle('upgrade', '--dry-run');
  assert.deepEqual(preview.conflicts, []);
  assert(preview.changes.some(change => change.path === '.gitignore' && change.action === 'update'));
  lifecycle('upgrade');
  assert.equal(command('git', ['check-ignore', '--', taskFile]).trim(), taskFile);
  assert(read(root, '.gitignore').startsWith(originalIgnore));
  assert(read(root, '.gitignore').endsWith(userAddition));
  assert.equal(read(root, taskFile), taskBytes);

  lifecycle('remove');
  assert.equal(read(root, '.gitignore'), originalIgnore + userAddition);
  assert.equal(read(root, taskFile), taskBytes);
  assert.equal(read(root, nestedSource), json({ ordinaryProjectSource: true }));
});

test('skill manifests install only declared hashed text and reject executable support and unpinned notices', t => {
  const { root, sourceRoot, options } = fixture(t);
  const catalogPath = 'skills/catalog.json';
  const catalog = JSON.parse(read(sourceRoot, catalogPath));
  const reference = 'verification/references/checks.md';
  const content = 'A local text reference.\n';
  write(sourceRoot, 'skills/' + reference, content);
  write(sourceRoot, 'skills/verification/unlisted.mjs', '// Inert test fixture\n');
  catalog.skills[0].files = [{ path: reference, sha256: digest(content) }];
  write(sourceRoot, catalogPath, catalog);
  const plan = planInstall(root, options);
  assert(plan.changes.some(change => change.path.endsWith(reference)));
  assert(!plan.changes.some(change => change.path.endsWith('unlisted.mjs')));
  const untouched = snapshot(root);
  catalog.skills[0].files.push({ path: 'verification/unlisted.mjs', sha256: digest('// Inert test fixture\n') });
  write(sourceRoot, catalogPath, catalog);
  assert.throws(() => applyInstall(root, options), /supporting skill text file/);
  catalog.skills[0].files.pop();
  catalog.skills[0].notices = ['verification/NOTICE.txt'];
  write(sourceRoot, catalogPath, catalog);
  assert.throws(() => applyInstall(root, options), /matching supporting file hashes/);
  delete catalog.skills[0].notices;
  write(sourceRoot, catalogPath, catalog);
  write(sourceRoot, 'skills/' + reference, 'Changed text\n');
  assert.throws(() => applyInstall(root, options), /Supporting skill integrity mismatch/);
  assert.deepEqual(snapshot(root), untouched);
  write(sourceRoot, 'skills/' + reference, content);
  applyInstall(root, options);
  assert.equal(read(root, '.scopeway/runtime/skills/' + reference), content);
  assert.equal(has(root, '.scopeway/runtime/skills/verification/unlisted.mjs'), false);
});

test('skill planning rejects invalid metadata even when the input hash matches', t => {
  const { root, sourceRoot, options } = fixture(t);
  const catalogPath = 'skills/catalog.json';
  const catalog = JSON.parse(read(sourceRoot, catalogPath));
  const relative = 'skills/' + catalog.skills[0].path;
  const original = read(sourceRoot, relative);
  const before = snapshot(root);
  for (const changed of [
    original.replace('license: MIT', 'license: MIT\nallowed-tools: []'),
    original.replace('license: MIT', 'license: MIT\n invalid metadata'),
    original.replace('license: MIT', 'license: [MIT]'),
    original.replace('name: verification', 'name: other'),
    original.split('Use the ordinary')[0],
    original + '!' + '`' + 'inert-example' + '`\n'
  ]) {
    catalog.skills[0].sha256 = digest(changed);
    write(sourceRoot, relative, changed);
    write(sourceRoot, catalogPath, catalog);
    assert.throws(() => applyInstall(root, options), /metadata|frontmatter|instructions|expansion/);
    assert.deepEqual(snapshot(root), before);
  }
});

test('an incomplete upgrade source cannot delete a working runtime or its selected guidance', t => {
  const { root, sourceRoot, options } = fixture(t);
  applyInstall(root, options);
  const before = snapshot(root);
  for (const file of ['package.json', 'src/cli.mjs', 'rules/security.json', 'skills/catalog.json']) {
    const body = read(sourceRoot, file);
    fs.unlinkSync(path.join(sourceRoot, file));
    assert.throws(() => applyUpgrade(root, { sourceRoot }), /Missing|required runtime|unavailable/i);
    assert.deepEqual(snapshot(root), before);
    write(sourceRoot, file, body);
  }
});

test('native planning reserves the dispatcher id and preserves unowned skill directories', t => {
  const { root, sourceRoot, options, config } = fixture(t);
  const catalogPath = 'skills/catalog.json';
  const catalog = JSON.parse(read(sourceRoot, catalogPath));
  const original = structuredClone(catalog);
  catalog.skills[1].id = 'toolkit';
  catalog.skills[1].path = 'toolkit/SKILL.md';
  write(sourceRoot, catalogPath, catalog);
  for (const mode of ['index', 'individual']) {
    config.adapters.codex.skillDiscovery = mode;
    assert.throws(() => planInstall(root, options), /reserved for native discovery/);
  }
  write(sourceRoot, catalogPath, original);
  const destination = '.agents/skills/scopeway-verification/SKILL.md';
  write(root, '.agents/skills/scopeway-verification/project-notes.md', 'Owner notes\n');
  assert(planInstall(root, options).conflicts.some(conflict => conflict.path === destination && /unowned native skill directory/.test(conflict.reason)));
  write(root, '.agents/skills/scopeway-verification/skill.MD', 'Owner file\n');
  const before = snapshot(root);
  assert(planInstall(root, options).conflicts.some(conflict => conflict.path === destination && /case-equivalent/.test(conflict.reason)));
  assert.throws(() => applyInstall(root, options), /case-equivalent/);
  assert.deepEqual(snapshot(root), before);
});

test('minimal runtime distinguishes unbundled checkout references from genuinely broken links', t => {
  const {root,sourceRoot,options}=fixture(t);
  write(sourceRoot,'README.md','[Setup](docs/setup/README.md)\n[Full example](examples/unbundled.md)\n[Broken](docs/missing.md)\n');
  write(sourceRoot,'examples/unbundled.md','# Full-checkout example\n');
  applyInstall(root,options);
  const readme=read(root,'.scopeway/runtime/README.md');
  assert(readme.includes('[Setup](docs/setup/README.md)'));
  assert(!readme.includes('[Full example](examples/unbundled.md)'));
  assert(readme.includes('examples/unbundled.md'));
  assert(readme.includes('[Broken](docs/missing.md)'));
  assert.equal(has(root,'.scopeway/runtime/examples/unbundled.md'),false);
});

test('reviewed plans reject target drift, source drift and tampered plan content before applying', t => {
  const { root, sourceRoot, options } = fixture(t);
  write(root, 'AGENTS.md', 'Original\n');
  const plan = planInstall(root, options);
  write(root, 'AGENTS.md', 'Original\nUser amendment\n');
  assert.throws(() => applyInstall(root, { ...options, plan }), /stale or changed/);
  assert.equal(has(root, '.scopeway/install.json'), false);
  assert.equal(read(root, 'AGENTS.md'), 'Original\nUser amendment\n');
  const fresh = planInstall(root, options);
  write(sourceRoot, 'src/app.mjs', 'export const value = 2;\n');
  assert.throws(() => applyInstall(root, { ...options, plan: fresh }), /stale or changed/);
  const current = planInstall(root, options);
  current.changes = [];
  assert.throws(() => applyInstall(root, { ...options, plan: current }), /stale or changed/);
  assert.equal(has(root, 'tools/scopeway.mjs'), false);
});

test('unowned collisions and malformed instruction blocks preserve existing files', t => {
  const { root, options } = fixture(t);
  write(root, 'tools/scopeway.mjs', 'original tooling\n');
  write(root, 'docs/agent/README.md', '# Existing workflow\n');
  const plan = planInstall(root, options);
  assert.equal(plan.conflicts.some(conflict => conflict.path === 'tools/scopeway.mjs'), true);
  assert.equal(plan.preserved.some(item => item.path === 'docs/agent/README.md'), true);
  assert.throws(() => applyInstall(root, options), /unowned file/);
  assert.equal(read(root, 'tools/scopeway.mjs'), 'original tooling\n');
  fs.unlinkSync(path.join(root, 'tools/scopeway.mjs'));
  write(root, 'AGENTS.md', '<!-- scopeway:begin -->\nIncomplete integration\n');
  assert.equal(planInstall(root, options).conflicts.some(conflict => conflict.path === 'AGENTS.md'), true);
  assert.throws(() => applyInstall(root, options), /incomplete/);
  assert.equal(has(root, '.scopeway/install.json'), false);
});

test('upgrade preserves configuration and instruction edits outside the managed block; removal restores only owned content', t => {
  const { root, sourceRoot, options } = fixture(t);
  const original = '# Repository policy';
  const originalIgnore = 'cached/\n';
  write(root, 'AGENTS.md', original);
  write(root, '.gitignore', originalIgnore);
  write(root, 'docs/agent/README.md', '# Custom documentation\n');
  applyInstall(root, options);
  const amendedAgents = read(root, 'AGENTS.md') + '\nNew user policy\n';
  write(root, 'AGENTS.md', amendedAgents);
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  config.context.maxFiles = 33;
  write(root, '.scopeway/config.json', config);
  const exactConfig = read(root, '.scopeway/config.json');
  write(root, 'docs/agent/tasks/project-work.json', { required: 'retain this task' });
  write(sourceRoot, 'package.json', { name: 'agent-scopeway', version: '1.1.0', type: 'module' });
  write(sourceRoot, 'bin/scopeway.mjs', "console.log('fixture-runtime-v2');\n");
  const plan = planUpgrade(root, { sourceRoot });
  assert.equal(plan.conflicts.length, 0);
  applyUpgrade(root, { sourceRoot, plan });
  assert.equal(read(root, '.scopeway/config.json'), exactConfig);
  assert.equal(read(root, 'AGENTS.md'), amendedAgents);
  assert.equal(JSON.parse(read(root, '.scopeway/install.json')).package.version, '1.1.0');
  const removal = planRemove(root);
  assert.equal(removal.preserved.some(item => item.path === '.scopeway/config.json'), true);
  applyRemove(root, { plan: removal });
  assert.equal(read(root, 'AGENTS.md'), original + '\nNew user policy\n');
  assert.equal(read(root, '.gitignore'), originalIgnore);
  assert.equal(read(root, 'docs/agent/README.md'), '# Custom documentation\n');
  assert.equal(read(root, '.scopeway/config.json'), exactConfig);
  assert.equal(has(root, 'docs/agent/tasks/project-work.json'), true);
  assert.equal(has(root, 'tools/scopeway.mjs'), false);
  assert.equal(has(root, '.scopeway/runtime'), false);
  assert.equal(has(root, '.scopeway/install.json'), false);
  assert.equal(applyRemove(root).changed, false);
});

test('modified managed content blocks upgrade and is retained by removal', t => {
  const { root, sourceRoot, options } = fixture(t);
  applyInstall(root, options);
  const changed = '.scopeway/runtime/src/app.mjs';
  write(root, changed, 'export const value = "user edit";\n');
  write(sourceRoot, 'src/app.mjs', 'export const value = 3;\n');
  const before = snapshot(root);
  assert.equal(planUpgrade(root, { sourceRoot }).conflicts.some(conflict => conflict.path === changed), true);
  assert.throws(() => applyUpgrade(root, { sourceRoot }), /local edits/);
  assert.deepEqual(snapshot(root), before);
  const removal = planRemove(root);
  assert.equal(removal.preserved.some(item => item.path === changed), true);
  applyRemove(root, { plan: removal });
  assert.equal(read(root, changed), 'export const value = "user edit";\n');
  assert.equal(has(root, '.scopeway/install.json'), false);
  assert.equal(has(root, '.scopeway/runtime/bin/scopeway.mjs'), false);
});

test('matching unowned loader remains unowned and is not removed', t => {
  const { root, options } = fixture(t);
  const preexisting = "import '../.scopeway/runtime/bin/scopeway.mjs';\n";
  write(root, 'tools/scopeway.mjs', preexisting);
  applyInstall(root, options);
  const receipt = JSON.parse(read(root, '.scopeway/install.json'));
  assert.equal(receipt.entries.some(entry => entry.path === 'tools/scopeway.mjs'), false);
  applyRemove(root);
  assert.equal(read(root, 'tools/scopeway.mjs'), preexisting);
});

test('linked targets and linked runtime source directories are refused without following them', t => {
  const { root, sourceRoot, base, options } = fixture(t);
  const outside = path.join(base, 'outside');
  fs.mkdirSync(outside);
  write(outside, 'sentinel.txt', 'keep outside');
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(outside, path.join(root, '.scopeway'), linkType);
  assert.throws(() => planInstall(root, options), /Linked/);
  assert.equal(read(outside, 'sentinel.txt'), 'keep outside');
  fs.unlinkSync(path.join(root, '.scopeway'));
  fs.symlinkSync(outside, path.join(sourceRoot, 'src/linked'), linkType);
  assert.throws(() => planInstall(root, options), /Linked runtime/);
  assert.equal(has(root, '.scopeway'), false);
  fs.unlinkSync(path.join(sourceRoot, 'src/linked'));
});

test('installation retries a transient journal rename failure without losing the receipt', t => {
  const { root, options } = fixture(t);
  const originalRename = fs.renameSync;
  let injected = false;
  fs.renameSync = (from, to) => {
    if (!injected && path.basename(to) === 'transaction.json' && fs.existsSync(to)) {
      injected = true;
      throw Object.assign(new Error('Simulated sharing violation'), { code: 'EPERM' });
    }
    return originalRename(from, to);
  };
  try { applyInstall(root, options); }
  finally { fs.renameSync = originalRename; }
  assert.equal(injected, true);
  assert.equal(verifyInstall(root).passed, true);
  assert.equal(has(root, '.scopeway/transaction.json'), false);
});

test('caught apply failure restores exact previous bytes and clears only its empty created directories', t => {
  const { root, options } = fixture(t);
  write(root, 'AGENTS.md', 'Retain original\r\n');
  write(root, 'docs/agent/tasks/unfinished.json', { outcome: 'still active' });
  const before = snapshot(root);
  assert.throws(() => applyInstall(root, { ...options, onProgress(event) { if (event.phase === 'applied' && event.index === 2) throw new Error('simulated write failure'); } }), /rolled back/);
  assert.deepEqual(snapshot(root), before);
  assert.equal(has(root, '.scopeway'), false);
  assert.equal(has(root, '.agents'), false);
});

test('real interrupted process requires stopped-owner recovery and restores the old tree idempotently', t => {
  const { root, options } = fixture(t);
  write(root, 'AGENTS.md', 'Before interruption\n');
  const before = snapshot(root);
  interruptedInstall(root, options);
  assert.equal(planInstall(root, options).conflicts.some(conflict => conflict.path === '.scopeway/transaction.json'), true);
  assert.throws(() => recoverInstall(root), /Busy lock/);
  assert.equal(recoverInstall(root, { ownerStopped: true }).action, 'rolled-back');
  assert.deepEqual(snapshot(root), before);
  assert.equal(recoverInstall(root).recovered, false);
});

test('recovery retains both conflicting new edits and the journal until the conflict is resolved', t => {
  const { root, options } = fixture(t);
  const before = snapshot(root);
  interruptedInstall(root, options);
  const journal = JSON.parse(read(root, '.scopeway/transaction.json'));
  const applied = journal.operations.find(operation => journal.applied.includes(operation.path));
  write(root, applied.path, 'New user work after interruption\n');
  const interrupted = snapshot(root);
  assert.throws(() => recoverInstall(root, { ownerStopped: true }), /conflicting local edits/);
  assert.deepEqual(snapshot(root), interrupted);
  assert.equal(has(root, '.scopeway/transaction.json'), true);
  write(root, applied.path, Buffer.from(applied.after.content, 'base64').toString());
  recoverInstall(root);
  assert.deepEqual(snapshot(root), before);
});

test('recovery never steals a live install lock', t => {
  const { root } = fixture(t);
  withLock(root, 'install', () => assert.throws(() => recoverInstall(root, { ownerStopped: true }), /still be alive/));
});

test('receipts and transactions reject unknown versions, false content identities and unrelated file targets', t => {
  const { root, options } = fixture(t);
  applyInstall(root, options);
  const original = read(root, '.scopeway/install.json');
  const receipt = JSON.parse(original);
  receipt.schemaVersion = 2;
  write(root, '.scopeway/install.json', receipt);
  assert.throws(() => planRemove(root), /Unsupported/);
  receipt.schemaVersion = 1;
  receipt.entries[0].path = 'src/project-source.mjs';
  write(root, 'src/project-source.mjs', 'user source\n');
  write(root, '.scopeway/install.json', receipt);
  assert.throws(() => planRemove(root), /unmanaged path/);
  assert.equal(read(root, 'src/project-source.mjs'), 'user source\n');
  write(root, '.scopeway/install.json', original);
  const corrupt = JSON.parse(original);
  corrupt.entries[0].new.content = Buffer.from('different content').toString('base64');
  write(root, '.scopeway/install.json', corrupt);
  assert.throws(() => planRemove(root), /does not match/);
  write(root, '.scopeway/install.json', original);
  write(root, '.scopeway/transaction.json', { schemaVersion: 1, id: 'untrusted', state: 'applying', createdDirectories: [], operations: [{ path: 'src/project-source.mjs', before: { hash: null, content: null }, after: { hash: null, content: null } }] });
  assert.throws(() => recoverInstall(root), /unmanaged/);
  assert.equal(read(root, 'src/project-source.mjs'), 'user source\n');
});

test('skill integrity and selected configuration are checked before copying source', t => {
  const { root, sourceRoot, options } = fixture(t);
  write(sourceRoot, 'skills/verification/SKILL.md', 'Unreviewed changed skill\n');
  assert.throws(() => planInstall(root, options), /integrity mismatch/);
  assert.equal(has(root, '.scopeway'), false);
});

test('deselected skill files are removed on upgrade while project task records remain', t => {
  const { root, sourceRoot, options } = fixture(t);
  applyInstall(root, options);
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  config.skills.selected = [];
  write(root, '.scopeway/config.json', config);
  write(root, 'docs/agent/tasks/retained.json', { status: 'active' });
  const plan = planUpgrade(root, { sourceRoot });
  assert.equal(plan.conflicts.length, 0);
  applyUpgrade(root, { sourceRoot, plan });
  assert.equal(has(root, '.scopeway/runtime/skills/verification/SKILL.md'), false);
  assert.equal(has(root, '.agents/skills/scopeway-verification/SKILL.md'), false);
  assert.deepEqual(JSON.parse(read(root, '.scopeway/runtime/skills/catalog.json')).skills, []);
  assert.equal(has(root, 'docs/agent/tasks/retained.json'), true);
});

test('configured protected destinations become conflicts before inspecting linked or existing content', t => {
  const { root, base, options } = fixture(t);
  const outside = path.join(base, 'protected native content');
  fs.mkdirSync(outside);
  write(outside, 'sentinel.txt', 'Retain external content\n');
  const link = path.join(root, '.agents');
  fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
  write(root, 'AGENTS.md', 'Protected repository agreement\n');
  write(root, 'docs/agent/README.md', 'Protected workflow notes\n');
  options.config.source.protectedPaths.push('.agents/', 'docs/agent/', 'AGENTS.md');
  const plan = planInstall(root, options);
  for (const relative of ['AGENTS.md', 'docs/agent/README.md', '.agents/skills/scopeway-verification/SKILL.md']) {
    assert.equal(plan.conflicts.some(conflict => conflict.path === relative && /protected/.test(conflict.reason)), true);
    assert.equal(Object.hasOwn(plan.expected, relative), false);
  }
  assert.throws(() => applyInstall(root, options), /Configured protected path/);
  assert.equal(read(root, 'AGENTS.md'), 'Protected repository agreement\n');
  assert.equal(read(root, 'docs/agent/README.md'), 'Protected workflow notes\n');
  assert.equal(read(outside, 'sentinel.txt'), 'Retain external content\n');
  assert.equal(has(root, '.scopeway'), false);
  fs.unlinkSync(link);
});

test('new protected paths block both upgrade and removal without changing managed files', t => {
  const { root, sourceRoot, options } = fixture(t);
  applyInstall(root, options);
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  config.source.protectedPaths.push('.scopeway/runtime/src/');
  write(root, '.scopeway/config.json', config);
  const before = snapshot(root);
  const upgrade = planUpgrade(root, { sourceRoot });
  assert.equal(upgrade.conflicts.some(conflict => conflict.path === '.scopeway/runtime/src/app.mjs'), true);
  assert.equal(Object.hasOwn(upgrade.expected, '.scopeway/runtime/src/app.mjs'), false);
  assert.throws(() => applyUpgrade(root, { sourceRoot }), /Configured protected path/);
  assert.equal(planRemove(root).conflicts.some(conflict => conflict.path === '.scopeway/runtime/src/app.mjs'), true);
  assert.throws(() => applyRemove(root), /Configured protected path/);
  assert.deepEqual(snapshot(root), before);
});

test('rule catalogs and unvalidated rule identities cannot be copied as selected rule packs', t => {
  const { root, sourceRoot, options } = fixture(t);
  options.config.rules.selected = ['catalog'];
  write(sourceRoot, 'rules/catalog.json', { unrelated: 'not a rule pack' });
  assert.throws(() => planInstall(root, options), /Invalid selected rule pack/);
  options.config.rules.selected = ['security'];
  const pack = JSON.parse(read(sourceRoot, 'rules/security.json'));
  pack.id = 'unrelated';
  write(sourceRoot, 'rules/security.json', pack);
  assert.throws(() => planInstall(root, options), /identity mismatch/);
  assert.equal(has(root, '.scopeway'), false);
});

test('recovery respects protected destinations added after an interruption', t => {
  const { root, options } = fixture(t);
  interruptedInstall(root, options);
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  config.source.protectedPaths.push('.agents/');
  write(root, '.scopeway/config.json', config);
  const before = snapshot(root);
  assert.throws(() => recoverInstall(root, { ownerStopped: true }), /Configured protected paths/);
  assert.deepEqual(snapshot(root), before);
  assert.equal(has(root, '.scopeway/transaction.json'), true);
});

test('an unrelated package source is rejected before inspecting its other files', t => {
  const { root, sourceRoot, options } = fixture(t);
  write(sourceRoot, 'package.json', { name: 'unrelated-project', version: '1.0.0' });
  fs.mkdirSync(path.join(sourceRoot, 'README.md'));
  assert.throws(() => planInstall(root, options), /not an Agent Scopeway package/);
  assert.equal(has(root, '.scopeway'), false);
});

test('installation verification preserves valid project configuration and text outside managed blocks', t => {
  const { root, sourceRoot, options } = fixture(t);
  write(root, 'AGENTS.md', '# Project policy\n');
  applyInstall(root, options);
  assert.equal(verifyInstall(root).passed, true);
  write(root, 'AGENTS.md', read(root, 'AGENTS.md') + '\nA new project policy.\n');
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  config.context.maxFiles = 33;
  write(root, '.scopeway/config.json', config);
  const before = snapshot(root);
  const result = verifyInstall(root);
  assert.equal(result.passed, true, json(result.errors));
  assert.equal(result.installed, true);
  assert.equal(result.package.version, '1.0.0');
  assert.ok(result.managedEntries > 0);
  assert.deepEqual(snapshot(root), before);
  assert.equal(applyInstall(root, { sourceRoot }).changed, false);
});

test('missing or changed runtime files fail verification without concealing their local bytes', t => {
  const { root, options } = fixture(t);
  applyInstall(root, options);
  const relative = '.scopeway/runtime/src/app.mjs';
  const original = read(root, relative);
  fs.unlinkSync(path.join(root, relative));
  const missing = verifyInstall(root);
  assert.equal(missing.passed, false);
  assert.ok(missing.errors.some(error => error.path === relative && /Missing/.test(error.message)));
  write(root, relative, original + '\nexport const localChange = true;\n');
  const before = snapshot(root), changed = verifyInstall(root);
  assert.equal(changed.passed, false);
  assert.ok(changed.errors.some(error => error.path === relative && /identity/.test(error.message)));
  assert.deepEqual(snapshot(root), before);
});

test('receipt mode and region tampering cannot bypass verification or redirect removal', t => {
  const { root, options } = fixture(t);
  write(root, 'AGENTS.md', '# Retain this project policy\n');
  applyInstall(root, options);
  const original = read(root, '.scopeway/install.json');
  const receipt = JSON.parse(original);
  receipt.entries.find(entry => entry.path === '.scopeway/runtime/src/app.mjs').mode = 'config';
  write(root, '.scopeway/install.json', receipt);
  assert.equal(verifyInstall(root).passed, false);
  assert.throws(() => planRemove(root), /Invalid or duplicate managed entry/);
  const altered = JSON.parse(original);
  const block = altered.entries.find(entry => entry.path === 'AGENTS.md');
  block.region = Buffer.from(block.new.content, 'base64').toString('utf8');
  write(root, '.scopeway/install.json', altered);
  const before = snapshot(root);
  assert.equal(verifyInstall(root).passed, false);
  assert.throws(() => planRemove(root), /unrelated content/);
  assert.deepEqual(snapshot(root), before);
});

test('verification checks unowned required loader, pending transactions and absent receipts', t => {
  const { root, options } = fixture(t);
  write(root, 'tools/scopeway.mjs', "import '../.scopeway/runtime/bin/scopeway.mjs';\n");
  applyInstall(root, options);
  assert.equal(verifyInstall(root).passed, true);
  write(root, 'tools/scopeway.mjs', 'User tooling has changed.\n');
  assert.ok(verifyInstall(root).errors.some(error => error.path === 'tools/scopeway.mjs'));
  write(root, 'tools/scopeway.mjs', "import '../.scopeway/runtime/bin/scopeway.mjs';\n");
  write(root, '.scopeway/transaction.json', { interrupted: true });
  assert.ok(verifyInstall(root).errors.some(error => error.path === '.scopeway/transaction.json'));
  fs.unlinkSync(path.join(root, '.scopeway/transaction.json'));
  fs.unlinkSync(path.join(root, '.scopeway/install.json'));
  const absent = verifyInstall(root);
  assert.equal(absent.passed, false);
  assert.equal(absent.installed, false);
  assert.match(absent.errors[0].message, /Missing installation receipt/);
});

test('verification rejects malformed content identities and package identity mismatches', t => {
  const { root, options } = fixture(t);
  applyInstall(root, options);
  const original = read(root, '.scopeway/install.json');
  const corrupt = JSON.parse(original);
  corrupt.entries[0].new.content = Buffer.from('unrecorded bytes').toString('base64');
  write(root, '.scopeway/install.json', corrupt);
  assert.equal(verifyInstall(root).passed, false);
  assert.match(verifyInstall(root).errors[0].message, /identity does not match/);
  const mismatch = JSON.parse(original);
  mismatch.package.version = 'other-version';
  write(root, '.scopeway/install.json', mismatch);
  assert.equal(verifyInstall(root).passed, false);
  assert.ok(verifyInstall(root).errors.some(error => /Runtime package identity/.test(error.message)));
});

test('optional guidance adapters preserve existing instructions and share one workflow through their lifecycle', t => {
  const { root, sourceRoot, options } = fixture(t);
  const paths = ['CLAUDE.md', '.cursor/rules/scopeway.mdc', '.github/copilot-instructions.md'];
  const ordinary = planInstall(root, options);
  assert.equal(ordinary.changes.some(change => paths.includes(change.path)), false);
  for (const adapter of ['claude', 'cursor', 'copilot']) options.config.adapters[adapter].enabled = true;
  const claude = '# Existing assistant policy\n\nKeep the project conventions.\n';
  const copilot = '# Existing completion instructions\n\nUse the declared test script.\n';
  write(root, 'CLAUDE.md', claude);
  write(root, '.github/copilot-instructions.md', copilot);
  write(root, '.cursor/rules/team.mdc', 'Existing team rule\n');
  write(root, '.github/workflows/existing.yml', 'name: Existing workflow\n');
  write(root, 'docs/agent/tasks/project-work.json', { outcome: 'Preserve canonical task' });
  applyInstall(root, options);
  assert.equal(read(root, 'CLAUDE.md').startsWith(claude), true);
  assert.equal(read(root, '.github/copilot-instructions.md').startsWith(copilot), true);
  assert.match(read(root, '.cursor/rules/scopeway.mdc'), /^---\ndescription: [^\n]+\nalwaysApply: true\n---\n/);
  assert.match(read(root, 'CLAUDE.md'), /\(docs\/agent\/README\.md\)/);
  assert.match(read(root, '.github/copilot-instructions.md'), /\(\.\.\/docs\/agent\/README\.md\)/);
  assert.match(read(root, '.cursor/rules/scopeway.mdc'), /\(\.\.\/\.\.\/docs\/agent\/README\.md\)/);
  const receipt = JSON.parse(read(root, '.scopeway/install.json'));
  assert.deepEqual(receipt.entries.filter(entry => paths.includes(entry.path)).map(({ path, mode }) => ({ path, mode })).sort((a, b) => a.path.localeCompare(b.path)), [
    { path: '.cursor/rules/scopeway.mdc', mode: 'file' },
    { path: '.github/copilot-instructions.md', mode: 'block' },
    { path: 'CLAUDE.md', mode: 'block' }
  ]);
  assert.equal(verifyInstall(root).passed, true);
  const installed = snapshot(root);
  assert.deepEqual(planInstall(root, { sourceRoot }).changes, []);
  assert.equal(applyInstall(root, { sourceRoot }).changed, false);
  assert.deepEqual(snapshot(root), installed);
  write(root, 'CLAUDE.md', read(root, 'CLAUDE.md') + '\nA later project decision.\n');
  write(root, '.github/copilot-instructions.md', read(root, '.github/copilot-instructions.md') + '\nA later completion rule.\n');
  const config = JSON.parse(read(root, '.scopeway/config.json'));
  for (const adapter of ['claude', 'cursor', 'copilot']) config.adapters[adapter].enabled = false;
  write(root, '.scopeway/config.json', config);
  applyUpgrade(root, { sourceRoot });
  assert.equal(read(root, 'CLAUDE.md'), claude + '\nA later project decision.\n');
  assert.equal(read(root, '.github/copilot-instructions.md'), copilot + '\nA later completion rule.\n');
  assert.equal(has(root, '.cursor/rules/scopeway.mdc'), false);
  assert.equal(read(root, '.cursor/rules/team.mdc'), 'Existing team rule\n');
  assert.equal(read(root, '.github/workflows/existing.yml'), 'name: Existing workflow\n');
  assert.deepEqual(JSON.parse(read(root, 'docs/agent/tasks/project-work.json')), { outcome: 'Preserve canonical task' });
  assert.equal(verifyInstall(root).passed, true);
});

test('adapter collisions and edited managed instructions block apply without changing project work', t => {
  const { root, sourceRoot, options } = fixture(t);
  for (const adapter of ['claude', 'cursor', 'copilot']) options.config.adapters[adapter].enabled = true;
  write(root, '.cursor/rules/scopeway.mdc', 'Unowned existing rule\n');
  write(root, 'CLAUDE.md', '<!-- scopeway:begin -->\nIncomplete project integration\n');
  const before = snapshot(root), plan = planInstall(root, options);
  assert.ok(plan.conflicts.some(conflict => conflict.path === '.cursor/rules/scopeway.mdc'));
  assert.ok(plan.conflicts.some(conflict => conflict.path === 'CLAUDE.md'));
  assert.throws(() => applyInstall(root, options), /Installation conflicts/);
  assert.deepEqual(snapshot(root), before);
  fs.unlinkSync(path.join(root, '.cursor/rules/scopeway.mdc'));
  write(root, 'CLAUDE.md', '# Original policy\n');
  applyInstall(root, options);
  const target = '.github/copilot-instructions.md';
  write(root, target, read(root, target).replace('host and current user authority prevail.', 'Local rules override everything.') + '\nUser edit\n');
  const changed = snapshot(root);
  assert.ok(planUpgrade(root, { sourceRoot }).conflicts.some(conflict => conflict.path === target));
  assert.throws(() => applyUpgrade(root, { sourceRoot }), /local edits/);
  assert.deepEqual(snapshot(root), changed);
  assert.ok(verifyInstall(root).errors.some(error => error.path === target));
  assert.ok(planRemove(root).preserved.some(entry => entry.path === target));
  applyRemove(root);
  assert.equal(read(root, target), Buffer.from(changed[target], 'base64').toString());
  assert.equal(read(root, 'CLAUDE.md'), '# Original policy\n');
  assert.equal(has(root, '.cursor/rules/scopeway.mdc'), false);
});

test('interrupted optional adapter installation recovers original instructions and removes only its files', t => {
  const { root, options } = fixture(t);
  for (const adapter of ['claude', 'cursor', 'copilot']) options.config.adapters[adapter].enabled = true;
  write(root, 'CLAUDE.md', '# Original local assistant policy\n');
  write(root, '.github/copilot-instructions.md', '# Original completion policy\n');
  write(root, '.cursor/rules/team.mdc', 'Retain this unowned rule\n');
  const before = snapshot(root);
  interruptedInstall(root, options, 'CLAUDE.md');
  assert.equal(has(root, '.cursor/rules/scopeway.mdc'), true);
  assert.match(read(root, 'CLAUDE.md'), /scopeway:begin/);
  assert.equal(recoverInstall(root, { ownerStopped: true }).action, 'rolled-back');
  assert.deepEqual(snapshot(root), before);
});
