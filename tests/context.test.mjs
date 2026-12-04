import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.mjs';
import { createConfig, loadConfig, saveConfig } from '../src/config.mjs';
import { discover } from '../src/discovery.mjs';
import { graphIndex, graphQuery, graphStatus, route, search } from '../src/context.mjs';
import { mutateTask } from '../src/tasks.mjs';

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
