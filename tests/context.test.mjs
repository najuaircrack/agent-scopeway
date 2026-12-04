import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { run } from '../src/cli.mjs';
import { createConfig, loadConfig, saveConfig } from '../src/config.mjs';
import { discover } from '../src/discovery.mjs';
import { graphIndex, graphQuery, graphStatus, route, search } from '../src/context.mjs';
import { mutateTask } from '../src/tasks.mjs';
import { recordDesignPreference } from '../src/preferences.mjs';
import { applyInstall, applyRemove, applyUpgrade } from '../src/install.mjs';

function fixture(t) {
  const scratch = fileURLToPath(new URL('../.work/tests/', import.meta.url));
  fs.mkdirSync(scratch, { recursive: true });
  const root = fs.mkdtempSync(path.join(scratch, 'context-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(root, relative, body) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
}

function start(root, taskId, owns, extra = {}) {
  const spec = { title: 'Repair a bounded module', objective: 'Retain all requested behavior', authorization: 'Current fixture user request', owns, criteria: [{ id: 'C1', outcome: 'The requested behavior remains observable' }], ...extra };
  mutateTask(root, 'start', taskId, spec, { actor: 'owner', expect: 0 });
  return mutateTask(root, 'claim', taskId, {}, { actor: 'owner', expect: 1 });
}

test('routing ranks module metadata, selects nearer overrides and does not write', async t => {
  const root = fixture(t);
  write(root, 'AGENTS.md', 'Root instruction');
  write(root, 'packages/api/package.json', { name: 'service', scripts: { test: 'node test.mjs' } });
  write(root, 'packages/api/AGENTS.md', 'API instruction');
  write(root, 'packages/api/AGENTS.override.md', 'Current API instruction');
  write(root, 'packages/api/src/value.mjs', 'export const value = 1;');
  write(root, 'packages/ui/package.json', { name: 'ui', dependencies: { react: '1' } });
  const found = discover(root);
  saveConfig(root, createConfig(root, found));
  const before = fs.readFileSync(path.join(root, '.scopeway/config.json'));
  const packet = await route(root, { file: 'packages/api/src/value.mjs', budget: 16000 });
  assert.equal(packet.modules[0].id, 'packages-api');
  assert.deepEqual(packet.instructions, ['AGENTS.md', 'packages/api/AGENTS.override.md']);
  assert(!packet.modules.some(module => module.path === 'packages/ui'));
  assert(packet.rules.length + packet.omitted.rules > 0);
  assert(packet.rules.every(rule => rule.pack && rule.show && rule.instruction === undefined));
  assert.equal(packet.ownership.complete, true);
  assert.deepEqual(fs.readFileSync(path.join(root, '.scopeway/config.json')), before);
  assert.equal(fs.existsSync(path.join(root, '.scopeway/graph.json')), false);
  const query = await route(root, { query: 'react ui', limit: 1, budget: 16000 });
  assert.equal(query.modules[0].id, 'packages-ui');
});

test('UI routing supplies composition then rendered review while ordinary code keeps its fast path', async t => {
  const root=fixture(t);
  write(root,'index.html','<!doctype html><title>Unfamiliar library</title><main>Room reservations</main>');
  write(root,'src/value.mjs','export const value=1;');
  const select={file:'index.html',compact:true,budget:16000};
  assert.deepEqual((await route(root,select)).rules.map(rule=>rule.id),['ENG-001','DES-001','DES-045']);
  const landing=await route(root,{query:'Redesign the landing page',compact:true,budget:12000});
  assert.equal(landing.design.command,'node tools/scopeway.mjs design brief');
  assert.equal(landing.design.principles,'docs/design/principles.md');
  assert.deepEqual((await route(root,{...select,file:'new.html'})).rules.map(rule=>rule.id),['ENG-001','DES-002','DES-045']);
  assert.deepEqual((await route(root,{...select,phase:'verify'})).rules.map(rule=>rule.id),['ENG-001','DES-038','DES-035']);
  const review=await route(root,{...select,phase:'review'});
  assert.deepEqual(review.rules.map(rule=>rule.id),['ENG-001','DES-059','DES-060']);
  assert(review.rules.find(rule=>rule.id==='DES-059').instruction.includes('actual'));
  assert.deepEqual((await route(root,{file:'src/value.mjs',compact:true,budget:16000})).rules.map(rule=>rule.id),['ENG-001','ENG-002','ENG-003']);
  const backend = await route(root,{file:'src/value.mjs',query:'Design regression tests for invalid neighboring inputs',compact:true,budget:16000});
  assert(!backend.tags.includes('frontend')&&backend.rules.every(rule=>rule.pack!=='design'));
  assert.equal(backend.design,undefined);
  const config=loadConfig(root);config.rules.selected=['engineering'];saveConfig(root,config);
  const selected=await route(root,select);
  assert(selected.rules.every(rule=>rule.pack==='engineering'));
  assert.equal(selected.rules[0].id,'ENG-001');
});

test('unmapped exact paths retain all current overlapping owners', async t => {
  const root = fixture(t);
  write(root, 'AGENTS.md', 'Root instruction');
  write(root, 'mapped/package.json', {});
  write(root, 'other/feature.mjs', 'export const feature = true;');
  saveConfig(root, createConfig(root, discover(root)));
  start(root, 'one', ['other/']);
  const packet = await route(root, { file: 'other/feature.mjs', budget: 20000 });
  assert.deepEqual(packet.unmapped, ['other/feature.mjs']);
  assert.equal(packet.owners[0].task, 'one');
  assert.deepEqual(packet.owners[0].claims, ['other/']);
  assert.deepEqual(packet.instructions, ['AGENTS.md']);
  assert.equal(packet.ownership.complete, true);
  assert(packet.warnings.some(warning => /no module mapping/.test(warning)));
});

test('a root module route retains every active owner and corrupt ownership records refuse routing', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'root-module' });
  write(root, 'src/one.mjs', 'export const one = 1;');
  write(root, 'src/two.mjs', 'export const two = 2;');
  start(root, 'one', ['src/one.mjs']);
  start(root, 'two', ['src/two.mjs']);
  const packet = await route(root, { module: 'root', budget: 20000 });
  assert.deepEqual(packet.owners.map(owner => owner.task), ['one', 'two']);
  write(root, 'docs/agent/tasks/corrupt.json', '{broken');
  await assert.rejects(route(root, { file: 'src/one.mjs' }), /Invalid JSON/);
});

test('task routing preserves complete outcomes and parent scope or explicitly refuses a small budget', async t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = 1;');
  const criteria = Array.from({ length: 25 }, (_, index) => ({ id: `C${index + 1}`, outcome: `Outcome ${index + 1}: ` + 'full acceptance detail '.repeat(12) }));
  start(root, 'large', ['src/'], { criteria, parentObjective: 'Deliver every module', currentMilestone: 'Source routing', releaseOrder: ['Source routing', 'Verification'], nextParentMilestone: 'Verification' });
  const packet = await route(root, { task: 'large', budget: 50000 });
  assert.deepEqual(packet.task.criteria.map(criterion => criterion.id), criteria.map(criterion => criterion.id));
  assert.equal(packet.task.criteria.at(-1).outcome, criteria.at(-1).outcome.trim());
  assert.equal(packet.task.parentObjective, 'Deliver every module');
  assert.equal(packet.task.nextParentMilestone, 'Verification');
  await assert.rejects(route(root, { task: 'large', budget: 2000 }), /Context exceeds/);
  for (const selector of [['context', 'large'], ['resume', 'large', '--full']]) {
    const written = [];
    await run([...selector, '--root', root], { write: value => written.push(value) });
    const full = JSON.parse(written.join(''));
    assert(written[0].length > 10000);
    assert.equal(full.task.criteria.at(-1).outcome, criteria.at(-1).outcome.trim());
    assert(full.task.history.length > 0);
    await assert.rejects(run([...selector, '--root', root, '--budget', '10000'], { write: () => assert.fail('Partial output') }), /Context exceeds/);
  }
});

test('task routes include the instructions for exact and directory claims and rank the actual registered checks', async testContext => {
  const root = fixture(testContext);
  const source = 'packages/importer/src/dispatch/entry.mjs';
  const testFile = 'packages/importer/test/dispatch.test.mjs';
  write(root, 'AGENTS.md', 'Root instructions');
  write(root, 'packages/importer/package.json', {});
  write(root, 'packages/billing/package.json', {});
  write(root, 'packages/importer/src/dispatch/AGENTS.md', 'Dispatch instructions');
  write(root, 'packages/importer/workers/AGENTS.override.md', 'Worker instructions');
  write(root, 'packages/billing/AGENTS.md', 'Unrelated instructions');
  write(root, source, 'export const dispatched = true;');
  write(root, testFile, 'export const testFile = true;');
  const config = createConfig(root, discover(root));
  const command = { executable: 'node', args: ['--test'], cwd: 'packages/importer', inputs: ['.scopeway/config.json', source] };
  config.commands = {
    'dispatch-proof': command, 'importer:tests': command, 'publish': command,
    'billing:tests': { ...command, cwd: 'packages/billing', inputs: [] }
  };
  saveConfig(root, config);
  start(root, 'dispatch', [source, 'packages/importer/workers/'], {
    criteria: [{ id: 'C1', outcome: 'Dispatches the selected records', proof: { commands: ['dispatch-proof', 'missing-proof'], inputs: [source, testFile] } }]
  });
  const packet = await route(root, { task: 'dispatch', phase: 'verify', compact: true, budget: 16000 });
  assert.deepEqual(packet.instructions, ['AGENTS.md', 'packages/importer/workers/AGENTS.override.md', 'packages/importer/src/dispatch/AGENTS.md']);
  assert.deepEqual(packet.commands, [
    { id: 'dispatch-proof', cwd: 'packages/importer', requiredByTask: true, missingInputs: [testFile] },
    { id: 'importer:tests', cwd: 'packages/importer' }
  ]);
  assert.deepEqual(packet.unregisteredProofCommands, ['missing-proof']);
  const exact = await route(root, { task: 'dispatch', file: source, phase: 'verify', compact: true });
  assert.deepEqual(exact.instructions, ['AGENTS.md', 'packages/importer/src/dispatch/AGENTS.md']);
});

test('routing reports candidate omissions and rejects private or unsafe exact paths', async t => {
  const root = fixture(t);
  for (let index = 0; index < 8; index++) write(root, `packages/module-${index}/package.json`, {});
  const packet = await route(root, { limit: 1, budget: 12000 });
  assert.equal(packet.modules.length, 1);
  assert.equal(packet.omitted.modules, 7);
  assert(Buffer.byteLength(JSON.stringify(packet, null, 2) + '\n') <= 12000);
  await assert.rejects(route(root, { file: '.env' }), /protected/);
  await assert.rejects(route(root, { file: '../outside.mjs' }), /Unsafe|escapes/);
});

test('routing uses canonical matched skill metadata and package rules independently of target rules', async t => {
  const root = fixture(t);
  write(root, 'source.mjs', 'export const value = 1;');
  write(root, 'rules/business.json', { business: 'unrelated target data' });
  write(root, '.scopeway/runtime/skills/catalog.json', fs.readFileSync(new URL('../skills/catalog.json', import.meta.url), 'utf8'));
  const packet = await route(root, { file: 'source.mjs', query: 'debugging failure', budget: 18000 });
  assert(packet.rules.length > 0);
  const debugging = packet.skills.find(skill => skill.id === 'systematic-debugging');
  assert(debugging);
  assert.equal(debugging.reference, '.scopeway/runtime/skills/systematic-debugging/SKILL.md');
  assert(debugging.matchedTags.includes('failure'));
  assert.equal(debugging.content, 'unverified metadata');
  assert(!packet.skills.some(skill => skill.id === 'repository-setup'));
  write(root, '.scopeway/runtime/skills/catalog.json', '{broken');
  const invalid = await route(root, { file: 'source.mjs', query: 'debugging failure', budget: 18000 });
  assert.deepEqual(invalid.skills, []);
  assert(invalid.warnings.some(warning => /skill catalog/.test(warning)));
});

test('brief code routing carries engineering instructions without unrelated skill or rule lookups', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'plain-fixture' });
  write(root, 'src/value.mjs', 'export const value = true;');
  const compact = await route(root, { file: 'src/value.mjs', compact: true, budget: 12000 });
  const full = await route(root, { file: 'src/value.mjs', budget: 12000 });
  assert.equal(compact.view, 'brief');
  assert(compact.tags.includes('code-change'));
  assert.equal(compact.rules.length, 3);
  assert.equal(compact.rules[0].id, 'ENG-001');
  assert(compact.rules.every(rule => rule.pack === 'engineering' && rule.instruction && rule.verify && !rule.show));
  assert.deepEqual(compact.skills, []);
  assert(compact.omitted.rules > 0);
  assert(compact.expand.includes('--full'));
  assert.equal(compact.coverage.limits, undefined);
  assert.equal(compact.modules[0].keywords, undefined);
  assert.equal(full.view, undefined);
  assert(full.modules[0].keywords);
  assert(full.coverage.limits);
  assert(full.rules.every(rule => rule.show && rule.instruction === undefined));
  assert(Buffer.byteLength(JSON.stringify(compact)) < Buffer.byteLength(JSON.stringify(full)));
  await assert.rejects(route(root, { file: 'src/value.mjs', compact: true, budget: 1000 }), /Context exceeds/);
});

test('verification routing prioritizes contract boundaries and negative controls without changing ordinary routing', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'phase-fixture' });
  write(root, 'src/value.mjs', 'export const value = true;');
  const selectors = { file: 'src/value.mjs', compact: true, budget: 16000 };
  const ordinary = await route(root, selectors);
  const implementation = await route(root, { ...selectors, phase: 'implement' });
  const inspection = await route(root, { ...selectors, phase: 'inspect' });
  assert.equal(ordinary.phase, 'implement');
  assert.deepEqual(ordinary, implementation);
  assert.deepEqual(ordinary.rules.map(rule => rule.id), ['ENG-001', 'ENG-002', 'ENG-003']);
  assert.deepEqual(inspection.rules, ordinary.rules);
  assert.deepEqual(inspection.tags, ordinary.tags);
  const verification = await route(root, { ...selectors, phase: 'verify' });
  assert.equal(verification.phase, 'verify');
  assert(verification.tags.includes('testing') && verification.tags.includes('verification'));
  assert.deepEqual(verification.rulePriority, ['ENG-001', 'ENG-041', 'ENG-037']);
  assert.deepEqual(verification.rules.map(rule => rule.id), verification.rulePriority);
  const boundary = verification.rules.find(rule => rule.id === 'ENG-041');
  const negative = verification.rules.find(rule => rule.id === 'ENG-037');
  assert(boundary.instruction && boundary.verify && !boundary.show);
  assert.match(boundary.instruction, /contract|public input/i);
  assert.match(negative.instruction, /broken condition fails/);
  assert.match(negative.instruction, /valid case.*remain allowed/);
  const full = await route(root, { ...selectors, phase: 'verify', full: true });
  assert.equal(full.phase, 'verify');
  assert.deepEqual(full.rulePriority, verification.rulePriority);
  assert.deepEqual(full.rules.slice(0, 3).map(rule => rule.id), verification.rulePriority);
  assert(full.rules.every(rule => rule.show && !rule.instruction));
});

test('phase priorities respect selected packs and review targets the explicit security boundary', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'selected-rule-fixture' });
  write(root, 'src/value.mjs', 'export const value = true;');
  const selectors = { file: 'src/value.mjs', compact: true, budget: 16000 };
  const review = await route(root, { ...selectors, phase: 'review' });
  assert.deepEqual(review.rulePriority, ['ENG-001', 'ENG-047', 'ENG-041']);
  assert.deepEqual(review.rules.map(rule => rule.id), review.rulePriority);
  assert(review.tags.includes('review'));
  const authorized = await route(root, { ...selectors, phase: 'review', query: 'authorization' });
  assert.deepEqual(authorized.rulePriority, ['ENG-001', 'ENG-047', 'SEC-013']);
  assert.deepEqual(authorized.rules.map(rule => rule.id), authorized.rulePriority);
  assert.match(authorized.rules[2].instruction, /object ownership, tenant and role/);
  const security = await route(root, { ...selectors, phase: 'review', query: 'security' });
  assert.equal(security.rulePriority[2], 'SEC-044');
  const config = loadConfig(root);
  config.rules.selected = ['engineering'];
  saveConfig(root, config);
  const engineeringOnly = await route(root, { ...selectors, phase: 'review', query: 'authorization' });
  assert.deepEqual(engineeringOnly.rulePriority, ['ENG-001', 'ENG-047', 'ENG-041']);
  assert(engineeringOnly.rules.every(rule => rule.pack === 'engineering'));
  config.rules.selected = ['security'];
  saveConfig(root, config);
  const securityOnly = await route(root, { ...selectors, phase: 'review', query: 'authorization' });
  assert.deepEqual(securityOnly.rulePriority, ['SEC-013']);
  assert.equal(securityOnly.rules[0].id, 'SEC-013');
  assert(securityOnly.rules.every(rule => rule.pack === 'security'));
  const verifySecurityOnly = await route(root, { ...selectors, phase: 'verify' });
  assert.deepEqual(verifySecurityOnly.rulePriority, []);
  assert(verifySecurityOnly.rules.every(rule => rule.pack === 'security'));
  config.rules.selected = [];
  saveConfig(root, config);
  const disabled = await route(root, { ...selectors, phase: 'verify' });
  assert.deepEqual(disabled.rules, []);
  assert.deepEqual(disabled.rulePriority, []);
});

test('verification and review phases preserve every acceptance criterion owners and budget refusal', async t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = true;');
  const criteria = Array.from({ length: 18 }, (_, index) => ({ id: `C${index + 1}`, outcome: `Requested behavior ${index + 1}: ` + 'retain the complete public contract '.repeat(4).trim() }));
  start(root, 'phase-task', ['src/'], { criteria, parentObjective: 'Deliver the complete release', nextParentMilestone: 'Final integration' });
  const selectors = { file: 'src/value.mjs', task: 'phase-task', compact: true, budget: 30000 };
  const ordinary = await route(root, selectors);
  for (const phase of ['verify', 'review']) {
    const packet = await route(root, { ...selectors, phase });
    assert.deepEqual(packet.task, ordinary.task);
    assert.deepEqual(packet.task.criteria.map(({ id, outcome }) => ({ id, outcome })), criteria);
    assert.deepEqual(packet.owners, ordinary.owners);
    assert.deepEqual(packet.owners.map(({ task, claims }) => ({ task, claims })), [{ task: 'phase-task', claims: ['src/'] }]);
    assert.deepEqual(packet.ownership, ordinary.ownership);
    assert.deepEqual(packet.instructions, ordinary.instructions);
    await assert.rejects(route(root, { ...selectors, phase, budget: 2000 }), /Context exceeds/);
  }
});

test('invalid routing phases fail before inspecting repository configuration or source', async t => {
  const root = fixture(t);
  write(root, '.scopeway/config.json', '{malformed configuration');
  for (const phase of ['verification', '', 'VERIFY', null, 0]) await assert.rejects(route(root, { phase, file: 'src/value.mjs' }), /Route phase must be/);
  await assert.rejects(route(path.join(root, 'does-not-exist'), { phase: 'invalid' }), /Route phase must be/);
});

test('brief task routing preserves exact owners every criterion and complete parent scope', async t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = true;');
  const criteria = Array.from({ length: 15 }, (_, index) => ({ id: `C${index + 1}`, outcome: `Required outcome ${index + 1}` }));
  start(root, 'brief-task', ['src/'], { criteria, parentObjective: 'Complete the parent release', nextParentMilestone: 'Verification' });
  const brief = await route(root, { file: 'src/value.mjs', task: 'brief-task', brief: true, budget: 20000 });
  assert.equal(brief.owners[0].task, 'brief-task');
  assert.deepEqual(brief.owners[0].claims, ['src/']);
  assert.deepEqual(brief.task.criteria.map(({ id, outcome }) => ({ id, outcome })), criteria);
  assert.equal(brief.task.parentObjective, 'Complete the parent release');
  assert.equal(brief.task.nextParentMilestone, 'Verification');
  const expanded = await route(root, { file: 'src/value.mjs', task: 'brief-task', compact: true, full: true, budget: 20000 });
  assert.equal(expanded.view, undefined);
});

test('ordinary CLI routes inline the required rules while full diagnostics remain available', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'cli-route-fixture' });
  write(root, 'src/value.mjs', 'export const value = true;');
  start(root, 'cli-task', ['src/'], { parentObjective: 'Keep the whole acceptance contract' });
  let output = '';
  await run(['route', '--root', root, '--file', 'src/value.mjs', '--task', 'cli-task'], { write: value => { output += value; } });
  const brief = JSON.parse(output);
  output = '';
  await run(['route', '--root', root, '--file', 'src/value.mjs', '--task', 'cli-task', '--full'], { write: value => { output += value; } });
  const full = JSON.parse(output);
  assert.equal(brief.view, 'brief');
  assert.equal(brief.rules[0].id, 'ENG-001');
  assert(brief.rules.every(rule => rule.instruction && rule.verify));
  assert.deepEqual(brief.task, full.task);
  assert.deepEqual(brief.owners, full.owners);
  assert(full.rules.every(rule => rule.show));
  assert(Buffer.byteLength(JSON.stringify(brief)) < Buffer.byteLength(JSON.stringify(full)));
});

test('change-set routes retain every selected module instruction owner check and exact preference at limit one', async t => {
  const root = fixture(t);
  const api = 'packages/api/src/value.mjs', ui = 'packages/ui/src/View.tsx', unmapped = 'other/new.mjs';
  write(root, 'AGENTS.md', 'Shared instructions');
  for (const name of ['api', 'ui', 'unrelated']) {
    write(root, `packages/${name}/package.json`, { name });
    write(root, `packages/${name}/AGENTS.md`, `${name} instructions`);
  }
  write(root, 'packages/ui/AGENTS.override.md', 'Current UI instructions');
  write(root, api, 'export const value = true;');
  write(root, ui, 'export const View = () => null;');
  const config = createConfig(root, discover(root));
  config.commands = Object.fromEntries(['api', 'ui', 'unrelated'].map(name => [`${name}:tests`, {
    executable: 'node', args: ['--test'], cwd: `packages/${name}`, inputs: ['.scopeway/config.json']
  }]));
  saveConfig(root, config);
  start(root, 'api-owner', [api]);
  start(root, 'ui-owner', ['packages/ui/']);
  start(root, 'unmapped-owner', ['other/']);
  const global = { id: 'clear-labels', kind: 'prefer', area: 'copy', instruction: 'Use concrete product labels.', source: 'Explicit fixture user preference' };
  const apiPreference = { ...global, id: 'api-code', area: 'code', targetFiles: [api] };
  const uiPreference = { ...global, id: 'ui-copy', targetFiles: [ui] };
  for (const item of [global, apiPreference, uiPreference, { ...global, id: 'unrelated-copy', targetFiles: ['packages/unrelated/src/Page.tsx'] }]) recordDesignPreference(root, item);
  const beforeConfig = fs.readFileSync(path.join(root, '.scopeway/config.json'));
  const beforePreferences = fs.readFileSync(path.join(root, '.scopeway/design-preferences.json'));
  const files = [api, ui, unmapped];
  for (const compact of [true, false]) {
    const packet = await route(root, { files, compact, limit: 1, budget: 30000 });
    assert.deepEqual(packet.selection.files, files);
    assert.equal(packet.selection.file, undefined);
    assert.deepEqual(packet.navigation.source.paths, files);
    assert.deepEqual(packet.modules.map(module => module.path).sort(), ['packages/api', 'packages/ui']);
    assert.equal(packet.omitted.modules, 0);
    assert.deepEqual(packet.instructions, ['AGENTS.md', 'packages/api/AGENTS.md', 'packages/ui/AGENTS.override.md']);
    assert.deepEqual(packet.owners.map(owner => owner.task).sort(), ['api-owner', 'ui-owner', 'unmapped-owner']);
    assert.equal(packet.ownership.complete, true);
    assert.deepEqual(packet.unmapped, [unmapped]);
    assert(packet.warnings.some(warning => /no module mapping/.test(warning)));
    assert(packet.warnings.some(warning => /does not exist yet/.test(warning)));
    assert.deepEqual(packet.commands.map(command => command.id).sort(), ['api:tests', 'ui:tests']);
    assert.equal(packet.omitted.commands, 0);
    assert.deepEqual(packet.recordedPreferences, [global, apiPreference, uiPreference]);
    assert(packet.tags.includes('frontend'));
  }
  assert.deepEqual(fs.readFileSync(path.join(root, '.scopeway/config.json')), beforeConfig);
  assert.deepEqual(fs.readFileSync(path.join(root, '.scopeway/design-preferences.json')), beforePreferences);
  assert.equal(fs.existsSync(path.join(root, '.scopeway/graph.json')), false);
});

test('route preferences use exact file and task claims without inferring directory or module matches', async t => {
  const root = fixture(t);
  const api = 'packages/api/src/value.mjs', ui = 'packages/ui/src/View.tsx';
  write(root, 'packages/api/package.json', { name: 'api' });
  write(root, 'packages/ui/package.json', { name: 'ui' });
  write(root, api, 'export const value = true;');
  write(root, ui, 'export const View = () => null;');
  const global = { id: 'concrete-copy', kind: 'prefer', area: 'copy', instruction: 'Use concrete action labels.', source: 'Explicit fixture user decision' };
  const scoped = { ...global, id: 'api-style', area: 'code', targetFiles: [api] };
  const unrelated = { ...global, id: 'ui-style', area: 'visual', targetFiles: [ui] };
  for (const item of [global, scoped, unrelated]) recordDesignPreference(root, item);
  assert.deepEqual((await route(root, { file: api, budget: 20000 })).recordedPreferences, [global, scoped]);
  assert.deepEqual((await route(root, { files: [api, ui], budget: 20000 })).recordedPreferences, [global, scoped, unrelated]);
  start(root, 'exact-target', [api, 'packages/ui/']);
  assert.deepEqual((await route(root, { task: 'exact-target', budget: 20000 })).recordedPreferences, [global, scoped]);
  assert.deepEqual((await route(root, { module: 'packages-ui', budget: 20000 })).recordedPreferences, [global]);
});

test('change-set routing normalizes duplicate selectors and accepts all one hundred exact files', async t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'many-files' });
  write(root, 'src/value.mjs', 'export const value = true;');
  const duplicate = await route(root, { files: ['src/value.mjs', './src/value.mjs', 'src\\value.mjs'], compact: true, budget: 16000 });
  assert.deepEqual(duplicate.selection.files, ['src/value.mjs']);
  assert.deepEqual(duplicate.navigation.source.paths, ['src/value.mjs']);
  const files = Array.from({ length: 100 }, (_, index) => `src/new-${index}.mjs`);
  const maximum = await route(root, { files, compact: true, budget: 64000 });
  assert.deepEqual(maximum.selection.files, files);
  assert.deepEqual(maximum.navigation.source.paths, files);
  assert.equal(maximum.omitted.modules, 0);
});

test('invalid change-set selections reject the whole route before returning a partial packet', async t => {
  const root = fixture(t);
  write(root, 'packages/api/package.json', { name: 'api' });
  write(root, 'packages/api/src/value.mjs', 'export const value = true;');
  write(root, 'packages/ui/package.json', { name: 'ui' });
  write(root, 'packages/ui/src/View.tsx', 'export const View = () => null;');
  const api = 'packages/api/src/value.mjs';
  const cases = [
    { files: [] }, { files: null }, { files: api }, { files: true },
    { files: Array.from({ length: 101 }, () => api) },
    { files: [api, null] }, { files: [api, ''] }, { files: [api, 3] },
    { files: [api, '../outside.mjs'] }, { files: [api, '/outside.mjs'] },
    { files: [api, '.env'] }, { files: [api, 'secrets/private.mjs'] },
    { files: [api, 'dist/generated.mjs'] }, { files: [api, 'docs/agent/tasks/old.mjs'] },
    { files: [api, 'packages/ui/'] }, { files: [api, 'packages/ui'] },
    { files: [api], file: api },
    { files: [api, 'packages/ui/src/View.tsx'], module: 'packages-api' }
  ];
  for (const options of cases) await assert.rejects(route(root, options), undefined, JSON.stringify(options));
  assert.equal(fs.existsSync(path.join(root, '.scopeway')), false);
});

test('a change-set budget cannot discard selected modules registered checks preferences or task acceptance', async t => {
  const root = fixture(t);
  const files = ['packages/one/src/value.mjs', 'packages/two/src/value.mjs'];
  for (const name of ['one', 'two']) {
    write(root, `packages/${name}/package.json`, { name });
    write(root, `packages/${name}/src/value.mjs`, 'export const value = true;');
  }
  const config = createConfig(root, discover(root));
  config.commands = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`selected-${index}:tests`, {
    executable: 'node', args: ['--test'], cwd: `packages/${index % 2 ? 'one' : 'two'}`, inputs: files
  }]));
  saveConfig(root, config);
  const preference = { id: 'detailed-style', kind: 'avoid', area: 'visual', instruction: 'Avoid decorative layout. '.repeat(40).trim(), source: 'Explicit fixture user decision', targetFiles: files };
  recordDesignPreference(root, preference);
  const criteria = [{ id: 'complete', outcome: 'Retain all meaningful selected context. '.repeat(30).trim() }];
  start(root, 'selected-task', files, { criteria });
  const options = { files, task: 'selected-task', compact: true, limit: 1 };
  const packet = await route(root, { ...options, budget: 30000 });
  assert.equal(packet.modules.length, 2);
  assert.equal(packet.commands.length, 12);
  assert.deepEqual(packet.recordedPreferences, [preference]);
  assert.equal(packet.task.criteria[0].outcome, criteria[0].outcome);
  await assert.rejects(route(root, { ...options, budget: 3000 }), /Context exceeds/);
});

test('the CLI accepts change-set lists and repeated file options with equivalent complete output', async t => {
  const root = fixture(t);
  const files = ['src/value.mjs', 'src/other.mjs'];
  write(root, 'package.json', { name: 'cli-change-set' });
  for (const file of files) write(root, file, 'export const value = true;');
  const selections = [
    ['--files', ...files],
    ['--file', files[0], '--file', files[1]],
    [`--file=${files[0]}`, `--file=${files[1]}`]
  ];
  let expected;
  for (const selection of selections) {
    let output = '';
    await run(['route', '--root', root, ...selection, '--budget', '16000'], { write: value => { output += value; } });
    const packet = JSON.parse(output);
    assert.deepEqual(packet.selection.files, files);
    assert.deepEqual(packet.navigation.source.paths, files);
    if (expected) assert.deepEqual(packet, expected);
    else expected = packet;
  }
  for (const selection of [
    ['--files'], ['--file'], ['--files', files[0], '--file', files[1]],
    ['--files', files[0], '.env'], ['--files', files[0], '--files', files[1]]
  ]) await assert.rejects(run(['route', '--root', root, ...selection], { write: () => assert.fail('Partial route output') }));
  await assert.rejects(run(['route', '--root', root, '--files', ...files, '--budget', '1000'], { write: () => assert.fail('Partial budget output') }), /Context exceeds/);
  assert.equal(fs.existsSync(path.join(root, '.scopeway')), false);
});

test('installed public commands carry explicit preferences into briefs and change sets and preserve them through lifecycle changes', t => {
  const root = fixture(t), target = 'src/View.tsx', other = 'src/Other.tsx';
  write(root, 'package.json', { name: 'installed-preferences', type: 'module' });
  write(root, target, 'export const View = () => null;');
  write(root, other, 'export const Other = () => null;');
  applyInstall(root);
  const invoke = (...args) => {
    const result = spawnSync(process.execPath, ['tools/scopeway.mjs', ...args], {
      cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1048576
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const item = { id: 'product-labels', kind: 'prefer', area: 'copy', instruction: 'Use concrete room labels.', source: 'Explicit fixture user preference', targetFiles: [target] };
  write(root, '.work/preference.json', item);
  assert.deepEqual(invoke('design', 'preferences', 'list').preferences, []);
  assert.equal(invoke('design', 'preferences', 'add', '.work/preference.json').recorded, true);
  assert.equal(invoke('design', 'preferences', 'add', '.work/preference.json').recorded, false);
  assert.deepEqual(invoke('design', 'preferences', 'list').preferences, [item]);
  assert.deepEqual(invoke('route', '--files', target, other, '--budget', '20000').recordedPreferences, [item]);
  assert.equal(invoke('route', '--file', other, '--budget', '20000').recordedPreferences, undefined);
  assert.equal(invoke('design', 'brief').recordedPreferences, undefined);
  const spec = {
    schemaVersion: 1, audience: 'Library visitors', question: 'Which room has a seat?', primaryAction: 'Find seats',
    returnPath: 'Return to rooms', direction: 'Existing library identity', facts: ['Availability is fixture data'],
    constraints: ['Do not imply a live reservation'], targetFiles: [target],
    interactions: [{ id: 'room', action: 'Choose a room', expected: 'Show available seats', failure: 'A full room reports no seats' }]
  };
  write(root, '.work/brief.json', spec);
  const brief = invoke('design', 'brief', '.work/brief.json');
  assert.deepEqual(brief.recordedPreferences, [item]);
  assert.deepEqual(brief.brief.targetFiles, [target]);
  const store = path.join(root, '.scopeway/design-preferences.json'), before = fs.readFileSync(store);
  applyUpgrade(root);
  assert.deepEqual(fs.readFileSync(store), before);
  const invalid = { ...item, instruction: 'A conflicting replacement' };
  write(root, '.work/invalid-preference.json', invalid);
  const refused = spawnSync(process.execPath, ['tools/scopeway.mjs', 'design', 'preferences', 'add', '.work/invalid-preference.json'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000
  });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stdout + refused.stderr, /already exists/);
  assert.deepEqual(fs.readFileSync(store), before);
  assert.equal(invoke('design', 'preferences', 'remove', item.id).removed, true);
  assert.deepEqual(invoke('design', 'preferences', 'list').preferences, []);
  assert.equal(invoke('design', 'preferences', 'add', '.work/preference.json').recorded, true);
  const retained = fs.readFileSync(store);
  applyRemove(root);
  assert.deepEqual(fs.readFileSync(store), retained);
  assert.equal(fs.existsSync(path.join(root, '.scopeway/runtime')), false);
});

test('mixed change sets keep both new composition and existing UI inspection guidance', async t => {
  const root = fixture(t);
  write(root, 'src/server.mjs', 'export const ready = true;');
  const newPage = await route(root, { files: ['src/server.mjs', 'site/new.html'], compact: true, budget: 16000 });
  assert(newPage.rules.some(rule => rule.id === 'DES-002'));
  assert(!newPage.rules.some(rule => rule.id === 'DES-001'));
  write(root, 'site/current.html', '<main>Existing journey</main>');
  const mixedUI = await route(root, { files: ['site/current.html', 'site/new.html'], compact: true, budget: 16000 });
  assert(mixedUI.rules.some(rule => rule.id === 'DES-001'));
  assert(mixedUI.rules.some(rule => rule.id === 'DES-002'));
  assert.equal(new Set(mixedUI.rules.map(rule => rule.id)).size, mixedUI.rules.length);
});

test('literal search preserves packages and reports bounded results without executing input', t => {
  const root = fixture(t);
  const literal = '$(never-execute); `literal`';
  for (let index = 0; index < 7; index++) write(root, `packages/api/source-${index}.mjs`, `export const value = ${JSON.stringify(literal)};\n`);
  write(root, 'secrets/private.mjs', literal);
  const packet = search(root, { path: 'packages/api', text: literal, limit: 2, budget: 2500 });
  assert.equal(packet.matches.length, 2);
  assert.equal(packet.omitted.matches, 5);
  assert.equal(packet.complete, false);
  assert.equal(packet.matches[0].line, 1);
  assert(packet.matches.every(match => match.path.startsWith('packages/api/')));
  assert(Buffer.byteLength(JSON.stringify(packet, null, 2) + '\n') <= 2500);
  const complete = search(root, { path: 'packages/api/source-0.mjs', text: literal });
  assert.equal(complete.complete, true);
  assert.throws(() => search(root, { path: 'secrets', text: literal }), /protected/);
  assert.throws(() => search(root, { text: '' }), /literal/);
});

test('a truncated long line is visible and a missing source is not a false empty result', t => {
  const root = fixture(t);
  write(root, 'value.mjs', 'x'.repeat(2000) + 'needle' + 'y'.repeat(2000));
  const packet = search(root, { path: 'value.mjs', text: 'needle' });
  assert.equal(packet.matches[0].column, 2001);
  assert.equal(packet.matches[0].textOmitted, true);
  assert(packet.matches[0].text.includes('needle'));
  const missing = search(root, { path: 'missing.mjs', text: 'needle' });
  assert.equal(missing.complete, false);
  assert.match(missing.reason, /missing/);
});

test('graphs are explicit, approximate and usable offline through relative import paths', t => {
  const root = fixture(t);
  write(root, 'packages/api/package.json', { name: 'api' });
  write(root, 'packages/api/src/a.mjs', 'import { b } from "./b.mjs";\nexport const a = b;');
  write(root, 'packages/api/src/b.mjs', 'export { c as b } from "./c.mjs";');
  write(root, 'packages/api/src/c.mjs', 'export const c = 1;');
  write(root, 'worker/job.py', 'value = 1');
  const missing = graphQuery(root, { query: 'api' });
  assert.equal(missing.status, 'missing');
  assert(missing.fallback.command.includes('search'));
  assert.equal(fs.existsSync(path.join(root, '.scopeway/graph.json')), false);
  const index = graphIndex(root);
  assert.equal(index.status, 'current');
  assert.equal(index.edges, 2);
  assert(index.coverage.unsupportedExtensions.includes('.py'));
  const bytes = fs.readFileSync(path.join(root, '.scopeway/graph.json'));
  assert.equal(graphIndex(root).changed, false);
  assert.deepEqual(fs.readFileSync(path.join(root, '.scopeway/graph.json')), bytes);
  const found = graphQuery(root, { from: 'packages/api/src/a.mjs', to: 'packages/api/src/c.mjs' });
  assert.deepEqual(found.path, ['packages/api/src/a.mjs', 'packages/api/src/b.mjs', 'packages/api/src/c.mjs']);
  const affected = graphQuery(root, { operation: 'affected', from: 'packages/api/src/c.mjs' });
  assert.equal(affected.matches.length, 3);
  assert.equal(graphQuery(root, { from: 'worker/job.py', to: 'packages/api/src/c.mjs' }).path, null);
});

test('source edits additions deletions resolution inputs and policy changes invalidate graphs', t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = 1;');
  write(root, 'package-lock.json', { lockfileVersion: 3 });
  graphIndex(root);
  write(root, 'src/value.mjs', 'export const value = 2;');
  assert.equal(graphStatus(root).status, 'stale');
  assert.equal(graphQuery(root, { query: 'value' }).status, 'stale');
  graphIndex(root);
  write(root, 'src/added.mjs', 'export const added = true;');
  assert.equal(graphStatus(root).status, 'stale');
  graphIndex(root);
  fs.unlinkSync(path.join(root, 'src/added.mjs'));
  assert.equal(graphStatus(root).status, 'stale');
  graphIndex(root);
  write(root, 'package-lock.json', { lockfileVersion: 3, packages: {} });
  assert.equal(graphStatus(root).status, 'stale');
  graphIndex(root);
  const config = loadConfig(root);
  config.source.generatedPaths.push('src/');
  saveConfig(root, config);
  assert.equal(graphStatus(root).status, 'stale');
});

test('damaged graphs and unavailable engines return fallback without surprise mutation', t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = 1;');
  graphIndex(root);
  const file = path.join(root, '.scopeway/graph.json');
  const graph = JSON.parse(fs.readFileSync(file));
  graph.nodes.push({ path: 'invented.mjs', parsed: true });
  fs.writeFileSync(file, JSON.stringify(graph));
  const before = fs.readFileSync(file);
  assert.equal(graphStatus(root).status, 'invalid');
  assert.equal(graphQuery(root, { query: 'value' }).status, 'invalid');
  assert.deepEqual(fs.readFileSync(file), before);
  const config = loadConfig(root);
  config.graph.engine = 'uninstalled-optional-engine';
  saveConfig(root, config);
  assert.equal(graphStatus(root).status, 'unavailable');
  assert.throws(() => graphIndex(root), /unavailable/);
  assert.deepEqual(fs.readFileSync(file), before);
});

test('a scoped graph fingerprints ancestor resolution inputs and source-root policy', t => {
  const root = fixture(t);
  write(root, 'package.json', { name: 'ancestor-inputs' });
  write(root, 'package-lock.json', { lockfileVersion: 3 });
  write(root, 'src/value.mjs', 'export const value = true;');
  const config = loadConfig(root);
  config.source.roots = ['src'];
  saveConfig(root, config);
  graphIndex(root);
  write(root, 'package-lock.json', { lockfileVersion: 3, packages: {} });
  assert.equal(graphStatus(root).status, 'stale');
  graphIndex(root);
  config.source.roots = ['.'];
  saveConfig(root, config);
  assert.equal(graphStatus(root).status, 'stale');
});

test('graph queries disclose bounded omissions and preserve supported operation boundaries', t => {
  const root = fixture(t);
  for (let index = 0; index < 30; index++) write(root, `src/module-${index}.mjs`, `export const value = ${index};`);
  graphIndex(root);
  const packet = graphQuery(root, { query: 'module', budget: 2500 });
  assert(packet.omitted.matches >= 10);
  assert(Buffer.byteLength(JSON.stringify(packet, null, 2) + '\n') <= 2500);
  assert.throws(() => graphQuery(root, { operation: 'unknown' }), /operation/);
  assert.throws(() => graphQuery(root, { operation: 'path', from: 'value' }), /requires/);
});

test('configured graph output cannot overwrite application source or toolkit configuration', t => {
  const root = fixture(t);
  write(root, 'src/value.mjs', 'export const value = true;');
  const original = fs.readFileSync(path.join(root, 'src/value.mjs'));
  const config = loadConfig(root);
  config.graph.file = 'src/value.mjs';
  saveConfig(root, config);
  assert.throws(() => graphIndex(root), /Graph output/);
  assert.deepEqual(fs.readFileSync(path.join(root, 'src/value.mjs')), original);
  config.graph.file = '.scopeway/config.json';
  saveConfig(root, config);
  const configBefore = fs.readFileSync(path.join(root, '.scopeway/config.json'));
  assert.throws(() => graphIndex(root), /Graph output/);
  assert.deepEqual(fs.readFileSync(path.join(root, '.scopeway/config.json')), configBefore);
});

test('module-scoped indexing works before installation and rejects invalid operations without an index', t => {
  const root = fixture(t);
  write(root, 'packages/api/package.json', { name: 'api' });
  write(root, 'packages/api/src/value.mjs', 'export const value = true;');
  write(root, 'other/source.py', 'value = 1');
  assert.throws(() => graphQuery(root, { operation: 'unknown' }), /operation/);
  assert.deepEqual(graphIndex(root, { scope: 'packages-api' }).scope, ['packages/api']);
  const graph = JSON.parse(fs.readFileSync(path.join(root, '.scopeway/graph.json')));
  assert(!graph.nodes.some(node => node.path === 'other/source.py'));
});

test('the CLI routes context and queries generated graphs through their public entry points', async t => {
  const root = fixture(t);
  write(root, 'packages/api/package.json', { name: 'api' });
  write(root, 'packages/api/src/start.mjs', 'export { value } from "./value.mjs";');
  write(root, 'packages/api/src/value.mjs', 'export const value = true;');
  const { run } = await import('../src/cli.mjs');
  let output = '';
  const io = { write: value => { output += value; } };
  await run(['route', '--root', root, '--file', 'packages/api/src/start.mjs', '--budget', '12000'], io);
  assert.equal(JSON.parse(output).modules[0].id, 'packages-api');
  output = '';
  await run(['graph', 'index', '--root', root, '--scope', 'packages-api'], io);
  assert.equal(JSON.parse(output).status, 'current');
  output = '';
  await run(['graph', 'path', '--root', root, '--from', 'packages/api/src/start.mjs', '--to', 'packages/api/src/value.mjs'], io);
  assert.deepEqual(JSON.parse(output).path, ['packages/api/src/start.mjs', 'packages/api/src/value.mjs']);
});
