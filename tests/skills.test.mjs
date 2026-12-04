import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { digest, packageRoot, within } from '../src/lib.mjs';
import { defaults, saveConfig } from '../src/config.mjs';
import { listSkills, skillSuggestions, verifySkills } from '../src/skills.mjs';

const scratch = path.join(packageRoot(), '.work', 'skills-tests');
const description = 'Inspect a small original fixture.';
const body = `---\nname: sample\ndescription: ${JSON.stringify(description)}\nlicense: MIT\n---\n\nRead the actual changed behavior.\n`;

function fixture(t) {
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, 'case-'));
  t.after(() => {
    within(scratch, root);
    assert.notEqual(root, scratch);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const directory = path.join(root, '.scopeway', 'runtime', 'skills');
  fs.mkdirSync(path.join(directory, 'sample'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'sample', 'SKILL.md'), body);
  fs.writeFileSync(path.join(directory, 'LICENSE'), 'Synthetic fixture license\n');
  const entry = { id: 'sample', path: 'sample/SKILL.md', description, tags: ['review'], sha256: digest(body), license: 'MIT', origin: 'original' };
  const catalog = { schemaVersion: 1, licenseFile: 'LICENSE', licenseSha256: digest('Synthetic fixture license\n'), skills: [entry] };
  const writeCatalog = () => fs.writeFileSync(path.join(directory, 'catalog.json'), JSON.stringify(catalog));
  writeCatalog();
  const config = structuredClone(defaults);
  config.skills.selected = ['sample'];
  saveConfig(root, config);
  return { root, directory, catalog, config, writeCatalog };
}

test('default toolkit exposes fifty-four verified skills with three pinned upstream adaptations', () => {
  const selected = listSkills(packageRoot());
  const all = listSkills(packageRoot(), { all: true });
  assert.equal(selected.skills.length, 54);
  assert.equal(all.skills.length, 54);
  assert.deepEqual(all.skills.filter(entry=>entry.origin!=='original').map(entry=>entry.id).sort(),['boardui','shadcn','skill-inspector']);
  assert.ok(all.skills.filter(entry=>entry.origin==='original').every(entry => entry.license === 'MIT'));
  const inspector=all.skills.find(entry=>entry.id==='skill-inspector');
  assert.equal(inspector.origin,'adapted');
  assert.equal(inspector.license,'Apache-2.0');
  assert.equal(inspector.provenance.revision,'d695bf06922eabf07ba2c4bc0c91d4af932c512a');
  assert.ok(!Object.hasOwn(selected.skills[0], 'body'));
  const result = verifySkills(packageRoot(), { all: true });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.native.liveDiscovery, 'not-tested');
});

test('installed catalog owns selection and suggestions remain bounded', t => {
  const state = fixture(t);
  assert.equal(listSkills(state.root).source, 'installed');
  assert.equal(listSkills(state.root).skills[0].id, 'sample');
  assert.deepEqual(skillSuggestions(state.root), []);
  assert.deepEqual(skillSuggestions(state.root, ['native']), []);
  assert.deepEqual(skillSuggestions(state.root, ['review']).map(entry => entry.id), ['sample']);
  assert.ok(!Object.hasOwn(skillSuggestions(state.root, ['review'])[0], 'sha256'));
});

test('unselected content is not read and an explicit full check detects tampering', t => {
  const state = fixture(t);
  fs.mkdirSync(path.join(state.directory, 'optional'));
  const optional = body.replace('name: sample', 'name: optional');
  fs.writeFileSync(path.join(state.directory, 'optional', 'SKILL.md'), optional + 'changed');
  state.catalog.skills.push({ ...state.catalog.skills[0], id: 'optional', path: 'optional/SKILL.md', sha256: digest(optional) });
  state.writeCatalog();
  assert.equal(verifySkills(state.root).ok, true);
  const all = verifySkills(state.root, { all: true });
  assert.equal(all.ok, false);
  assert.equal(all.errors[0].skill, 'optional');
  assert.equal(listSkills(state.root, { ids: ['optional'] }).skills[0].selected, false);
});

test('changed bytes, missing selected files, and changed licenses fail verification', async t => {
  for (const mutation of ['bytes', 'missing', 'license']) {
    await t.test(mutation, child => {
      const state = fixture(child);
      if (mutation === 'bytes') fs.appendFileSync(path.join(state.directory, 'sample', 'SKILL.md'), 'tampered');
      if (mutation === 'missing') fs.unlinkSync(path.join(state.directory, 'sample', 'SKILL.md'));
      if (mutation === 'license') fs.appendFileSync(path.join(state.directory, 'LICENSE'), 'tampered');
      assert.equal(verifySkills(state.root).ok, false);
    });
  }
});

test('metadata integrity is checked even if the catalog hash is updated', t => {
  const state = fixture(t);
  const changed = body.replace('name: sample', 'name: unrelated');
  fs.writeFileSync(path.join(state.directory, 'sample', 'SKILL.md'), changed);
  state.catalog.skills[0].sha256 = digest(changed);
  state.writeCatalog();
  assert.equal(verifySkills(state.root).ok, false);
});

test('unknown selections, duplicate IDs, future versions, and import without provenance fail', async t => {
  for (const mutation of ['selected', 'duplicate', 'version', 'imported']) {
    await t.test(mutation, child => {
      const state = fixture(child);
      if (mutation === 'selected') {
        state.config.skills.selected = ['unknown'];
        saveConfig(state.root, state.config);
      }
      if (mutation === 'duplicate') state.catalog.skills.push({ ...state.catalog.skills[0] });
      if (mutation === 'version') state.catalog.schemaVersion = 2;
      if (mutation === 'imported') state.catalog.skills[0].origin = 'imported';
      state.writeCatalog();
      assert.equal(verifySkills(state.root).ok, false);
      assert.throws(() => listSkills(state.root));
    });
  }
});

test('path traversal and supporting-file traversal fail without following an outside path', async t => {
  for (const mutation of ['entry', 'support', 'license']) {
    await t.test(mutation, child => {
      const state = fixture(child);
      if (mutation === 'entry') state.catalog.skills[0].path = '../outside/SKILL.md';
      if (mutation === 'support') state.catalog.skills[0].files = [{ path: 'sample/../../../outside.txt', sha256: digest('outside') }];
      if (mutation === 'license') state.catalog.licenseFile = '../outside.txt';
      state.writeCatalog();
      const result = verifySkills(state.root);
      assert.equal(result.ok, false);
      assert.equal(result.checked, 0);
    });
  }
});

test('a missing installed catalog cannot silently select package skills', t => {
  const state = fixture(t);
  fs.unlinkSync(path.join(state.directory, 'catalog.json'));
  assert.equal(verifySkills(state.root).ok, false);
  assert.throws(() => listSkills(state.root));
});

test('native generated metadata and content are tied to their installation receipt', t => {
  const state = fixture(t);
  const relative = '.agents/skills/scopeway-sample/SKILL.md';
  const target = path.join(state.root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const native = `---\nname: scopeway-sample\ndescription: ${JSON.stringify(description)}\n---\n\nRead .scopeway/runtime/skills/sample/SKILL.md.\n`;
  fs.writeFileSync(target, native);
  const receipt = { entries: [{ path: relative, new: { hash: digest(native), content: Buffer.from(native).toString('base64') } }] };
  fs.writeFileSync(path.join(state.root, '.scopeway', 'install.json'), JSON.stringify(receipt));
  const result = verifySkills(state.root);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.native.checked, 1);
  assert.equal(result.native.liveDiscovery, 'not-tested');
  fs.appendFileSync(target, 'changed');
  assert.equal(verifySkills(state.root).ok, false);
});

test('a linked skill file is rejected before reading its target', t => {
  const state = fixture(t);
  const target = path.join(state.directory, 'sample', 'SKILL.md');
  fs.unlinkSync(target);
  try { fs.symlinkSync(path.join(state.directory, 'LICENSE'), target, 'file'); }
  catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return t.skip('File symlinks require a host capability unavailable in this run');
    throw error;
  }
  assert.equal(verifySkills(state.root).ok, false);
});
