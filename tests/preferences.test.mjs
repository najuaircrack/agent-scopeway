import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { listDesignPreferences, readDesignPreferences, recordDesignPreference, removeDesignPreference } from '../src/preferences.mjs';
import { run } from '../src/cli.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-preferences-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

const preference = overrides => ({
  id: 'compact-copy', kind: 'prefer', area: 'copy', instruction: 'Use concise labels and keep product-specific language.', source: 'Explicit project preference confirmed by the user', ...overrides
});

test('an absent store is an empty, warning-free opt-in state', t => {
  const root = fixture(t);
  assert.deepEqual(readDesignPreferences(root), { schemaVersion: 1, preferences: [], warnings: [] });
  assert.equal(fs.existsSync(path.join(root, '.scopeway')), false);
});

test('preferences round-trip with provenance and filter to project-wide or exact target files', t => {
  const root = fixture(t);
  const global = preference();
  const scoped = preference({ id: 'component-tone', kind: 'avoid', area: 'visual', instruction: 'Avoid gradients in the component library.', targetFiles: ['src/components/Button.tsx'] });
  assert.equal(recordDesignPreference(root, global).recorded, true);
  assert.equal(recordDesignPreference(root, scoped).recorded, true);
  assert.deepEqual(readDesignPreferences(root).preferences, [global]);
  assert.deepEqual(listDesignPreferences(root).preferences, [global, scoped]);
  assert.deepEqual(readDesignPreferences(root, { targetFiles: ['src/components/Button.tsx'] }).preferences, [global, scoped]);
  assert.deepEqual(readDesignPreferences(root, { targetFiles: ['src/pages/Home.tsx'] }).preferences, [global]);
  assert.deepEqual(readDesignPreferences(root, { targetFiles: ['src/components/Button.tsx.extra'] }).preferences, [global]);
});

test('recording is idempotent by stable id and conflicting duplicates are rejected', t => {
  const root = fixture(t), item = preference();
  assert.equal(recordDesignPreference(root, item).recorded, true);
  assert.equal(recordDesignPreference(root, item).recorded, false);
  assert.equal(readDesignPreferences(root).preferences.length, 1);
  assert.throws(() => recordDesignPreference(root, { ...item, instruction: 'A different durable decision.' }), /already exists/);
  assert.equal(readDesignPreferences(root).preferences.length, 1);
});

test('invalid preferences and oversized stores are rejected without partial writes', t => {
  const root = fixture(t);
  for (const item of [
    preference({ id: 'Not valid' }),
    preference({ kind: 'sometimes' }),
    preference({ area: 'brand' }),
    preference({ instruction: '  ' }),
    preference({ source: '' }),
    preference({ other: 'unsupported' }),
    preference({ targetFiles: [] }),
    preference({ targetFiles: ['src/a.ts', 'src/a.ts'] }),
    preference({ instruction: 'x'.repeat(1201) })
  ]) assert.throws(() => recordDesignPreference(root, item));
  assert.deepEqual(readDesignPreferences(root).preferences, []);

  fs.mkdirSync(path.join(root, '.scopeway'), { recursive: true });
  fs.writeFileSync(path.join(root, '.scopeway', 'design-preferences.json'), ' '.repeat(32 * 1024 + 1));
  assert.throws(() => readDesignPreferences(root), /bounded file/);
});

test('recording refuses an aggregate store over its byte limit without writing the oversized entry', t => {
  const root = fixture(t);
  let overflowAt = null;
  for (let index = 0; index < 50; index++) {
    try { recordDesignPreference(root, preference({ id: `preference-${index}`, instruction: `${index} ${'x'.repeat(900)}` })); }
    catch (error) { assert.match(error.message, /exceeds/); overflowAt = index; break; }
  }
  assert.notEqual(overflowAt, null);
  assert.equal(readDesignPreferences(root).preferences.length, overflowAt);
  assert(Buffer.byteLength(fs.readFileSync(path.join(root, '.scopeway', 'design-preferences.json'))) <= 32 * 1024);
});

test('removal deletes only the exact preference ID and is harmless when absent', t => {
  const root = fixture(t);
  recordDesignPreference(root, preference());
  recordDesignPreference(root, preference({ id: 'other-preference' }));
  assert.deepEqual(removeDesignPreference(root, 'compact-copy'), { schemaVersion: 1, removed: true, id: 'compact-copy' });
  assert.deepEqual(readDesignPreferences(root).preferences.map(item => item.id), ['other-preference']);
  assert.deepEqual(removeDesignPreference(root, 'missing'), { schemaVersion: 1, removed: false, id: 'missing' });
});

test('unsafe scoped paths are refused', t => {
  const root = fixture(t);
  for (const target of ['../outside.ts', '/outside.ts', 'src\\Button.tsx', './src/Button.tsx', 'src/*/Button.tsx', 'src/', 'src//Button.tsx', 'src/../Button.tsx', 'src/file.ts ', 'src. /file.ts', 'src/con.ts', 'src/file.ts\n']) {
    assert.throws(() => recordDesignPreference(root, preference({ targetFiles: [target] })));
  }
  fs.mkdirSync(path.join(root, 'src'));
  assert.throws(() => recordDesignPreference(root, preference({ targetFiles: ['src'] })), /exact file/);
});

test('protected, generated and historical target paths are refused before application', t => {
  const root = fixture(t);
  for (const target of ['.env', '.git/config', '.work/local.json', 'secrets/app.ts', 'sessions/notes.md', 'dist/app.js', 'credentials.json', 'docs/agent/tasks/task.json']) {
    assert.throws(() => recordDesignPreference(root, preference({ targetFiles: [target] })), /protected/);
    assert.throws(() => readDesignPreferences(root, { targetFiles: [target] }), /protected/);
  }
  fs.mkdirSync(path.join(root, '.scopeway'));
  fs.writeFileSync(path.join(root, '.scopeway/config.json'), JSON.stringify({ schemaVersion: 1, source: { protectedPaths: ['restricted/'] } }));
  assert.throws(() => recordDesignPreference(root, preference({ targetFiles: ['restricted/button.tsx'] })), /protected/);
  assert.equal(recordDesignPreference(root, preference({ targetFiles: ['data/design.json'] })).recorded, true);
});

test('malformed stores fail visibly and mutation attempts retain their exact bytes', t => {
  const root = fixture(t), file = path.join(root, '.scopeway/design-preferences.json');
  fs.mkdirSync(path.dirname(file));
  const malformed = [
    '{', 'null', '[]',
    JSON.stringify({ schemaVersion: 2, preferences: [] }),
    JSON.stringify({ schemaVersion: 1, preferences: [], extra: true }),
    JSON.stringify({ schemaVersion: 1, preferences: [preference(), preference()] }),
    JSON.stringify({ schemaVersion: 1, preferences: [preference({ source: null })] }),
    JSON.stringify({ schemaVersion: 1, preferences: [preference({ targetFiles: ['../outside.ts'] })] }),
    JSON.stringify({ schemaVersion: 1, preferences: [preference({ targetFiles: ['src/con.ts'] })] })
  ];
  for (const raw of malformed) {
    fs.writeFileSync(file, raw);
    assert.throws(() => listDesignPreferences(root));
    assert.throws(() => readDesignPreferences(root));
    assert.throws(() => recordDesignPreference(root, preference({ id: 'new-preference' })));
    assert.throws(() => removeDesignPreference(root, 'compact-copy'));
    assert.equal(fs.readFileSync(file, 'utf8'), raw);
  }
});

test('saved preferences remain inspectable and removable after scope policy or filesystem changes', t => {
  for (const scenario of ['protected', 'generated', 'directory', 'linked']) {
    const root = fixture(t), target = 'src/component.tsx';
    const global = preference(), scoped = preference({ id: 'component-copy', targetFiles: [target] });
    recordDesignPreference(root, global);
    recordDesignPreference(root, scoped);
    if (scenario === 'protected' || scenario === 'generated') {
      const source = scenario === 'protected' ? { protectedPaths: ['src/'] } : { generatedPaths: ['src/'] };
      fs.writeFileSync(path.join(root, '.scopeway/config.json'), JSON.stringify({ schemaVersion: 1, source }));
    } else if (scenario === 'directory') {
      fs.mkdirSync(path.join(root, target), { recursive: true });
    } else {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-preferences-target-'));
      t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
      fs.symlinkSync(outside, path.join(root, 'src'), 'junction');
    }
    const store = path.join(root, '.scopeway/design-preferences.json'), before = fs.readFileSync(store);
    assert.deepEqual(listDesignPreferences(root).preferences, [global, scoped], scenario);
    assert.deepEqual(readDesignPreferences(root).preferences, [global], scenario);
    assert.deepEqual(readDesignPreferences(root, { targetFiles: ['other/page.tsx'] }).preferences, [global], scenario);
    assert.throws(() => readDesignPreferences(root, { targetFiles: [target] }), /protected|exact file|Linked paths/, scenario);
    assert.throws(() => recordDesignPreference(root, preference({ id: 'unsafe-new', targetFiles: [target] })), /protected|exact file|Linked paths/, scenario);
    assert.deepEqual(fs.readFileSync(store), before, scenario);
    assert.equal(recordDesignPreference(root, preference({ id: 'other-copy', targetFiles: ['other/page.tsx'] })).recorded, true, scenario);
    assert.deepEqual(removeDesignPreference(root, scoped.id), { schemaVersion: 1, removed: true, id: scoped.id }, scenario);
    assert.deepEqual(listDesignPreferences(root).preferences.map(item => item.id), [global.id, 'other-copy'], scenario);
  }
});

test('entry and selector limits accept their boundaries and refuse overflow without losing entries', t => {
  const root = fixture(t);
  for (let index = 0; index < 50; index++) recordDesignPreference(root, preference({ id: `preference-${index}` }));
  const file = path.join(root, '.scopeway/design-preferences.json'), before = fs.readFileSync(file);
  assert.equal(listDesignPreferences(root).preferences.length, 50);
  assert.throws(() => recordDesignPreference(root, preference({ id: 'overflow' })), /50 entries/);
  assert.deepEqual(fs.readFileSync(file), before);
  const targets = Array.from({ length: 100 }, (_, index) => `src/file-${index}.tsx`);
  assert.equal(readDesignPreferences(root, { targetFiles: targets }).preferences.length, 50);
  for (const targetFiles of [null, 'src/file.ts', new Array(1), [...targets, 'src/overflow.ts'], ['src/file.ts', 'src/file.ts']]) {
    assert.throws(() => readDesignPreferences(root, { targetFiles }));
  }
});

test('schema and runtime agree on preference text, structural limits and safe path syntax', t => {
  const root = fixture(t);
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/design-preferences.schema.json', import.meta.url), 'utf8'));
  const validate = new Ajv2020({ strict: false }).compile(schema);
  const wrap = item => ({ schemaVersion: 1, preferences: [item] });
  const maximum = preference({ id: 'a'.repeat(48), instruction: '😀'.repeat(1200), source: 's'.repeat(500), targetFiles: Array.from({ length: 20 }, (_, index) => `src/file-${index}.tsx`) });
  assert.equal(validate(wrap(maximum)), true, JSON.stringify(validate.errors));
  assert.equal(recordDesignPreference(root, maximum).recorded, true);
  assert.deepEqual(listDesignPreferences(root).preferences, [maximum]);
  for (const invalid of [
    preference({ id: 'a'.repeat(49) }), preference({ instruction: 'x'.repeat(1201) }), preference({ source: 's'.repeat(501) }),
    preference({ instruction: '\u0000' }), preference({ instruction: 'x\u007f' }), preference({ instruction: 'x\u2028' }),
    preference({ source: '\u0000source' }), preference({ source: ' source' }),
    preference({ targetFiles: ['src/file.ts\u0000'] }), preference({ targetFiles: ['src/file.ts\u2028'] }),
    preference({ targetFiles: ['src//file.ts'] }), preference({ targetFiles: ['src./file.ts'] }),
    preference({ targetFiles: ['src/con.ts'] }), preference({ targetFiles: ['src/LpT9/style.css'] }), preference({ targetFiles: ['NUL'] }),
    preference({ targetFiles: Array.from({ length: 21 }, (_, index) => `src/file-${index}.tsx`) })
  ]) {
    assert.equal(validate(wrap(invalid)), false, JSON.stringify(invalid));
    assert.throws(() => recordDesignPreference(root, invalid));
  }
  assert.throws(() => recordDesignPreference(root, preference({ targetFiles: new Array(1) })));
});

test('linked preference storage is refused', t => {
  const root = fixture(t), outside = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-preferences-external-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outside, 'design-preferences.json'), JSON.stringify({ schemaVersion: 1, preferences: [] }));
  fs.symlinkSync(outside, path.join(root, '.scopeway'), 'junction');
  assert.throws(() => readDesignPreferences(root), /Linked paths are not managed/);
});

test('the public CLI preserves the preference lifecycle and refuses invalid or truncated results', async t => {
  const root = fixture(t), spec = path.join(root, 'preference.json'), store = path.join(root, '.scopeway/design-preferences.json');
  const invoke = async args => {
    const output = [];
    await run(['design', 'preferences', ...args, '--root', root], { write: value => output.push(value) });
    assert.equal(output.length, 1);
    return JSON.parse(output[0]);
  };
  assert.deepEqual((await invoke(['list'])).preferences, []);
  assert.equal(fs.existsSync(path.dirname(store)), false);
  await assert.rejects(invoke(['unknown']), /Use design preferences/);
  assert.equal(fs.existsSync(path.dirname(store)), false);

  const global = preference();
  fs.writeFileSync(spec, JSON.stringify(global));
  assert.equal((await invoke(['add', 'preference.json'])).recorded, true);
  const initial = fs.readFileSync(store);
  assert.equal((await invoke(['add', 'preference.json'])).recorded, false);
  assert.deepEqual(fs.readFileSync(store), initial);
  fs.writeFileSync(spec, JSON.stringify({ ...global, instruction: 'A conflicting decision needs an explicit replacement.' }));
  await assert.rejects(invoke(['add', 'preference.json']), /already exists/);
  assert.deepEqual(fs.readFileSync(store), initial);

  const scoped = preference({ id: 'scoped-labels', targetFiles: ['src/dialog.tsx'], instruction: 'Use precise labels for the relevant task. '.repeat(25).trim() });
  fs.writeFileSync(spec, JSON.stringify(scoped));
  assert.equal((await invoke(['add', 'preference.json'])).recorded, true);
  assert.deepEqual((await invoke(['list'])).preferences, [global, scoped]);
  const before = fs.readFileSync(store), noOutput = [];
  await assert.rejects(run(['design', 'preferences', 'list', '--root', root, '--budget', '1000'], { write: value => noOutput.push(value) }), /Context exceeds/);
  assert.deepEqual(noOutput, []);
  assert.deepEqual(fs.readFileSync(store), before);
  for (const args of [['list', 'extra'], ['add'], ['remove'], ['add', 'preference.json', 'extra'], ['remove', 'compact-copy', 'extra']]) {
    await assert.rejects(invoke(args), /Use design preferences/);
    assert.deepEqual(fs.readFileSync(store), before);
  }
  await assert.rejects(invoke(['remove', 'Not-valid']), /Invalid design preference ID/);
  assert.deepEqual(fs.readFileSync(store), before);
  assert.deepEqual(await invoke(['remove', global.id]), { schemaVersion: 1, removed: true, id: global.id });
  assert.deepEqual((await invoke(['list'])).preferences, [scoped]);
  assert.deepEqual(await invoke(['remove', 'missing']), { schemaVersion: 1, removed: false, id: 'missing' });
  assert.deepEqual((await invoke(['list'])).preferences, [scoped]);
});
