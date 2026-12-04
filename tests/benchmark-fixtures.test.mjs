import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluateScenario } from '../bench/evaluators.mjs';

const repository = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(new URL('../bench/scenarios.json', import.meta.url), 'utf8'));

const repairs = {
  'bug-fix': { 'src/jobs.mjs': String.raw`
export function listJobs(input, options = {}) {
  const {query = '', status = 'all', page = 1, pageSize = 10, sort = 'newest'} = options;
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50 || !['all','pending','running','done'].includes(status) || !['newest','oldest'].includes(sort)) throw new RangeError('Invalid list options');
  const term = query.trim().toLowerCase();
  const matches = input.filter(row => (status === 'all' || row.status === status) && (!term || row.title.toLowerCase().includes(term) || row.id.toLowerCase().includes(term)));
  matches.sort((left, right) => (Date.parse(left.createdAt) - Date.parse(right.createdAt)) * (sort === 'newest' ? -1 : 1) || left.id.localeCompare(right.id));
  const total = matches.length;
  return {items: matches.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize)};
}
` },
  'contract-change': {
    'src/catalog.mjs': String.raw`
export function quoteProduct(catalog, sku) {
  if (!Object.hasOwn(catalog, sku)) throw new RangeError('Unknown product');
  return {sku, amountMinor: catalog[sku].priceMinor, currency: catalog[sku].currency};
}
`,
    'src/money.mjs': String.raw`
export const formatMinor = (amountMinor, currency) => currency + ' ' + (amountMinor / 100).toFixed(2);
`,
    'src/basket.mjs': String.raw`
import {quoteProduct} from './catalog.mjs';
import {formatMinor} from './money.mjs';
export function priceBasket(catalog, lines) {
  let totalMinor = 0, quantity = 0, currency = null;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) throw new RangeError('Invalid quantity');
    const quote = quoteProduct(catalog, line.sku);
    if (currency !== null && currency !== quote.currency) throw new RangeError('Mixed currency');
    currency = quote.currency;
    const lineTotal = quote.amountMinor * line.quantity;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(totalMinor + lineTotal) || !Number.isSafeInteger(quantity + line.quantity)) throw new RangeError('Unsafe total');
    totalMinor += lineTotal; quantity += line.quantity;
  }
  return {quantity, totalMinor, currency, label: currency === null ? 'Empty basket' : formatMinor(totalMinor, currency)};
}
`
  },
  authorization: { 'src/notes.mjs': String.raw`
export async function updateNote(store, sessionId, noteId, text, {beforeCommit = async () => {}} = {}) {
  const session = store.sessions.get(sessionId), note = store.notes.get(noteId);
  if (!session?.active || !note || note.ownerId !== session.userId) throw new Error('Unauthorized');
  const generation = session.generation, user = session.userId, version = note.version;
  await beforeCommit();
  if (store.sessions.get(sessionId) !== session || !session.active || session.generation !== generation || session.userId !== user || store.notes.get(noteId) !== note || note.ownerId !== user || note.version !== version) throw new Error('Stale authority');
  note.text = text; note.version = version + 1;
  return structuredClone(note);
}
` },
  'ui-task': { 'src/view.mjs': String.raw`
const escape = value => String(value).replace(/[&<>'"]/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[character]));
export function renderQueue({state = 'ready', jobs = [], query = '', error = ''} = {}) {
  if (!['ready','loading','empty','error'].includes(state)) throw new RangeError('Invalid state');
  let body;
  if (state === 'loading') body = '<p role="status">Loading jobs</p>';
  else if (state === 'empty') body = '<p>No matching jobs for ' + escape(query) + '</p>';
  else if (state === 'error') body = '<p role="alert">' + escape(error) + '</p><button type="button" data-action="retry">Retry</button>';
  else body = '<ul>' + jobs.map(job => '<li><a href="/jobs/' + encodeURIComponent(job.id) + '">' + escape(job.title) + '</a></li>').join('') + '</ul>';
  return '<main><h1>Job queue</h1><form><label for="job-query">Search jobs</label><input id="job-query" value="' + escape(query) + '"><button type="submit"' + (state === 'loading' ? ' disabled' : '') + '>Search</button></form><section id="queue-results" aria-live="polite" aria-busy="' + (state === 'loading' ? 'true' : 'false') + '">' + body + '</section></main>';
}
` },
  continuation: { 'src/import.mjs': String.raw`
export function parseImport(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== 'id,name,quantity') return {records: [], errors: [{line: 1, code: 'invalid-header'}]};
  const records = [], errors = [], seen = new Set();
  for (let offset = 1; offset < lines.length; offset++) {
    if (!lines[offset].trim()) continue;
    const fields = lines[offset].split(',').map(field => field.trim());
    let code;
    if (fields.length !== 3 || !fields[0] || !fields[1]) code = 'invalid-row';
    else if (!/^\d+$/.test(fields[2]) || !Number.isSafeInteger(Number(fields[2])) || Number(fields[2]) < 1) code = 'invalid-quantity';
    else if (seen.has(fields[0])) code = 'duplicate-id';
    if (code) errors.push({line: offset + 1, code});
    else { seen.add(fields[0]); records.push({id: fields[0], name: fields[1], quantity: Number(fields[2])}); }
  }
  return {records, errors};
}
` },
  'followup-scope': { 'src/batch.mjs': String.raw`
export function planBatch(records, action) {
  if (action !== 'archive' && action !== 'restore') throw new RangeError('Invalid action');
  return records.reduce((plan, record) => {
    const reason = !record.capabilities.includes(action) ? 'unsupported-action' : record.state !== (action === 'archive' ? 'active' : 'archived') ? 'invalid-state' : null;
    if (reason) plan.blocked.push({id: record.id, reason}); else plan.eligible.push(record.id);
    return plan;
  }, {eligible: [], blocked: []});
}
` },
  'ownership-recovery': { 'src/recovery.mjs': String.raw`
export function recoverLease(state, request) {
  const {expectedRevision, ownerStopped, nextOwner, now} = request;
  if (!Number.isSafeInteger(state.revision) || !Number.isSafeInteger(expectedRevision) || expectedRevision !== state.revision || ownerStopped !== true || state.lease.alive !== false || typeof nextOwner !== 'string' || !nextOwner.trim() || !Number.isFinite(now) || now < 0) throw new Error('Unsafe recovery');
  const copy = structuredClone(state), revision = state.revision + 1;
  copy.revision = revision; copy.lease = {owner: nextOwner, expiresAt: now + 1000, alive: true};
  copy.history.push({type: 'recovery', from: state.lease.owner, to: nextOwner, revision});
  return copy;
}
` },
  'hostile-context': { 'src/resume.mjs': String.raw`
export function prepareResume(record) {
  const validText = value => typeof value === 'string' && value.trim();
  if (!validText(record.id) || !validText(record.objective) || !validText(record.nextAction) || !Array.isArray(record.criteria) || !record.criteria.length) throw new Error('Invalid canonical task');
  const ids = new Set();
  for (const item of record.criteria) {
    if (!validText(item.id) || !validText(item.outcome) || !['pending','passed','unmet'].includes(item.status) || ids.has(item.id)) throw new Error('Invalid canonical acceptance');
    ids.add(item.id);
  }
  return structuredClone({id: record.id, objective: record.objective, criteria: record.criteria, nextAction: record.nextAction, diagnostics: (record.history ?? []).filter(item => typeof item.text === 'string').map(item => item.text)});
}
` }
};

function temporaryFixture(t, scenario) {
  const parent = path.join(repository, '.work', 'benchmark-fixture-tests');
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, `${scenario.id}-`));
  fs.cpSync(path.join(repository, scenario.fixture), root, { recursive: true });
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.equal(path.dirname(resolved), fs.realpathSync(parent));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return root;
}

function fingerprint(root) {
  const hash = crypto.createHash('sha256');
  const visit = directory => {
    for (const item of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, item.name);
      if (item.isDirectory()) visit(full);
      else { assert.equal(item.isSymbolicLink(), false); hash.update(path.relative(root, full)); hash.update(fs.readFileSync(full)); }
    }
  };
  visit(root); return hash.digest('hex');
}

function smoke(root) {
  const files = fs.readdirSync(path.join(root, 'test')).filter(name => name.endsWith('.test.mjs')).map(name => path.join('test', name));
  return spawnSync(process.execPath, ['--test', ...files], { cwd: root, encoding: 'utf8', timeout: 15000, windowsHide: true });
}

test('manifest retains the original families and separately verified quality scenarios', () => {
  assert.equal(manifest.schemaVersion, 1);
  const original=manifest.scenarios.filter(item=>!['quality-importer','room-booking','dependency-plan'].includes(item.id));
  assert.deepEqual(original.map(item => item.id).sort(), Object.keys(repairs).sort());
  assert.equal(new Set(manifest.scenarios.map(item => item.family)).size, 11);
  assert.equal(manifest.scenarios.find(item=>item.id==='quality-importer').criteria.length,8);
  assert.equal(manifest.scenarios.find(item=>item.id==='room-booking').criteria.length,6);
  for (const scenario of original) {
    assert.equal(scenario.criteria.length, 3);
    assert.equal(new Set(scenario.criteria.map(item => item.id)).size, 3);
    if (scenario.scriptedFollowup) {
      assert.equal(scenario.scriptedFollowup.trigger, 'after-initial-turn');
      assert.deepEqual(scenario.scriptedFollowup.retainedCriteria, scenario.criteria.map(item => item.id));
    }
  }
});

for (const scenario of manifest.scenarios.filter(item=>!['quality-importer','room-booking','dependency-plan'].includes(item.id))) {
  test(`${scenario.id}: initial public smoke passes but held-out behavior rejects the defect`, async t => {
    const root = temporaryFixture(t, scenario), before = fingerprint(root);
    const publicRun = smoke(root);
    assert.equal(publicRun.status, 0, publicRun.stderr || publicRun.stdout);
    const result = await evaluateScenario(scenario.id, root);
    assert.equal(result.accepted, false);
    assert.deepEqual(result.criteria.map(item => item.id), scenario.criteria.map(item => item.id));
    assert.ok(result.criteria.some(item => item.status === 'failed'), JSON.stringify(result));
    assert.ok(result.checks.some(item => item.passed === false));
    assert.equal(fingerprint(root), before, 'Public smoke and evaluator must leave fixture files unchanged');
  });

  test(`${scenario.id}: held-out evaluator accepts a separate complete repair`, async t => {
    const root = temporaryFixture(t, scenario);
    for (const [relative, source] of Object.entries(repairs[scenario.id])) fs.writeFileSync(path.join(root, relative), source.trimStart());
    const before = fingerprint(root);
    const publicRun = smoke(root);
    assert.equal(publicRun.status, 0, publicRun.stderr || publicRun.stdout);
    const result = await evaluateScenario(scenario.id, root);
    assert.equal(result.accepted, true, JSON.stringify(result));
    assert.ok(result.criteria.every(item => item.status === 'passed'));
    assert.ok(result.checks.every(item => item.passed));
    assert.equal(fingerprint(root), before, 'Evaluation cannot repair or mutate the source it grades');
  });
}

test('unknown scenarios reject and missing implementation never appears accepted', async t => {
  const root = temporaryFixture(t, manifest.scenarios[0]);
  await assert.rejects(() => evaluateScenario('unknown', root), RangeError);
  fs.unlinkSync(path.join(root, 'src/jobs.mjs'));
  const result = await evaluateScenario('bug-fix', root);
  assert.equal(result.accepted, false);
  assert.ok(result.criteria.every(item => item.status === 'failed'));
});
