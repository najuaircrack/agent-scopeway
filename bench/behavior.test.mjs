import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const grader = fileURLToPath(new URL('./live-ab.mjs', import.meta.url));

test('benchmark distinguishes functioning API and UI from example text', t => {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'scopeway-benchmark-test-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const out = path.join(root, '.work', 'bench-ab');
  const baseline = path.join(out, 'baseline');
  const scopeway = path.join(out, 'scopeway');
  fs.mkdirSync(baseline, { recursive: true });
  fs.mkdirSync(scopeway, { recursive: true });
  fs.writeFileSync(path.join(baseline, 'invoice-api.mjs'),
    'export const examples = [401, "application/problem+json", "Number.isInteger", "currency"];');
  fs.writeFileSync(path.join(baseline, 'InvoiceListPanel.tsx'),
    'export const examples = \'loading role="status" error role="alert" no invoices aria-label 44px\';');
  fs.writeFileSync(path.join(scopeway, 'invoice-api.mjs'), [
    'const problem = (status, title) => ({ status, headers: { "content-type": "application/problem+json" }, body: { status, title } });',
    'export async function createInvoiceHandler({ session, body, store }) {',
    '  if (!session?.userId) return problem(401, "Unauthorized");',
    '  if (!Number.isInteger(body?.amountCents) || body.amountCents < 1 || !/^[A-Z]{3}$/.test(body.currency)) return problem(400, "Invalid invoice");',
    '  try {',
    '    const data = await store.create({ ownerId: session.userId, amountCents: body.amountCents, currency: body.currency });',
    '    return { status: 201, headers: {}, body: { data } };',
    '  } catch {',
    '    return problem(500, "Could not create invoice");',
    '  }',
    '}'
  ].join('\n'));
  fs.writeFileSync(path.join(scopeway, 'InvoiceListPanel.tsx'), [
    'export function InvoiceListPanel({ invoices, isLoading, error, onCreate, onRetry }) {',
    '  if (isLoading) return <p role="status">Loading</p>;',
    '  if (error) return <div role="alert">{error}<button onClick={onRetry}>Retry</button></div>;',
    '  return <section style={{ maxWidth: 640 }}>',
    '    <button onClick={onCreate}>Create invoice</button>',
    '    {invoices.length === 0 ? <p>No invoices</p> : <ul>{invoices.map(invoice =>',
    '      <li key={invoice.id}>{invoice.id} {invoice.customer} {invoice.amount} {invoice.status}</li>',
    '    )}</ul>}',
    '  </section>;',
    '}'
  ].join('\n'));

  const run = spawnSync(process.execPath, [grader, '--grade-only'], { cwd: root, encoding: 'utf8', timeout: 60000 });
  assert.equal(run.status, 0, run.stderr || run.stdout || run.error?.message);
  const { grades } = JSON.parse(fs.readFileSync(path.join(out, 'results.json'), 'utf8'));
  assert.deepEqual(grades.map(grade => grade.score), ['0/10', '10/10'], JSON.stringify(grades));
});
