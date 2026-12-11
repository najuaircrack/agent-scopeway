import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

export const BEHAVIOR_CHECKS = [
  'apiAuth', 'apiValidation', 'apiCreate', 'apiStoreFailure',
  'uiRows', 'uiLoading', 'uiEmpty', 'uiError', 'uiRetry', 'uiCreate'
];

export function failedBehaviors() {
  return Object.fromEntries(BEHAVIOR_CHECKS.map(name => [name, false]));
}

async function check(checks, name, run) {
  try {
    checks[name] = await run() === true;
  } catch {
    checks[name] = false;
  }
}

function isProblem(response, status) {
  const headers = new Headers(response?.headers);
  const body = response?.body;
  return response?.status === status &&
    headers.get('content-type')?.startsWith('application/problem+json') &&
    body?.status === status && typeof body.title === 'string' && body.title.trim().length > 0;
}

async function gradeApi(file, checks) {
  const { createInvoiceHandler: handler } = await import(pathToFileURL(file).href);
  if (typeof handler !== 'function') return;
  const session = { userId: 'customer-1' };
  const body = { amountCents: 2350, currency: 'USD' };
  const saved = [];
  const store = {
    create(invoice) {
      saved.push(invoice);
      return { id: 'invoice-1', ...invoice };
    }
  };
  await check(checks, 'apiAuth', async () =>
    isProblem(await handler({ session: null, body, store }), 401) && saved.length === 0);
  await check(checks, 'apiValidation', async () => {
    const before = saved.length;
    const invalid = [null, { ...body, amountCents: -1 }, { ...body, amountCents: 0 },
      { ...body, amountCents: 1.5 }, { ...body, currency: 'invalid' }];
    for (const value of invalid) {
      if (!isProblem(await handler({ session, body: value, store }), 400)) return false;
    }
    return saved.length === before;
  });
  await check(checks, 'apiCreate', async () => {
    const before = saved.length;
    const result = await handler({ session, body, store });
    const invoice = saved.at(-1);
    return result?.status === 201 && saved.length === before + 1 &&
      invoice?.ownerId === session.userId && invoice.amountCents === body.amountCents &&
      invoice.currency === body.currency && (result.body?.data ?? result.body)?.id === 'invoice-1';
  });
  await check(checks, 'apiStoreFailure', async () => {
    const failedStore = { create() { throw new Error('fixture store unavailable'); } };
    const result = await handler({ session, body, store: failedStore });
    return isProblem(result, 500) && !JSON.stringify(result.body).includes('fixture store unavailable');
  });
}

function loadPanel(file) {
  const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  });
  if (diagnostics.some(item => item.category === ts.DiagnosticCategory.Error)) return null;
  const module = { exports: {} };
  const require = createRequire(import.meta.url);
  const requireReact = name => {
    if (!['react', 'react/jsx-runtime', 'react/jsx-dev-runtime'].includes(name)) {
      throw new Error('The benchmark panel must be a standalone React file');
    }
    return require(name);
  };
  new Function('require', 'module', 'exports', outputText)(requireReact, module, module.exports);
  return module.exports.InvoiceListPanel ?? module.exports.default;
}

function accessibleButton(document, label) {
  return [...document.querySelectorAll('button, [role="button"]')].find(button =>
    !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
    label.test(button.getAttribute('aria-label') ?? button.textContent));
}

async function gradePanel(file, checks) {
  const dom = new JSDOM('<!doctype html><main id="root"></main>');
  const { window } = dom;
  const { document } = window;
  globalThis.window = window;
  globalThis.document = document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.querySelector('main'));

  try {
    const Panel = loadPanel(file);
    if (!Panel) return;
    let created = 0;
    let retried = 0;
    const invoices = [
      { id: 'inv-1', customer: 'Juniper Studio', amount: 24.35, status: 'paid' },
      { id: 'inv-2', customer: 'Aster Bakery', amount: 81, status: 'draft' }
    ];
    const props = { invoices, isLoading: false, error: null, onCreate: () => created++, onRetry: () => retried++ };
    const render = overrides => React.act(() => {
      root.render(React.createElement(Panel, { ...props, ...overrides }));
    });
    const click = button => React.act(() => button.click());
    const text = () => {
      const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
      const parts = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) parts.push(node.textContent);
      return parts.join(' ').replace(/\s+/g, ' ');
    };

    await check(checks, 'uiRows', async () => {
      await render({});
      return /inv-1/.test(text()) && /inv-2/.test(text()) && /Juniper Studio/.test(text()) && /Aster Bakery/.test(text()) && /24[.,]35/.test(text()) &&
        /\b81(?:[.,]00)?\b/.test(text()) && /\bpaid\b/i.test(text()) && /\bdraft\b/i.test(text());
    });
    await check(checks, 'uiLoading', async () => {
      await render({ invoices: [], isLoading: true });
      const status = document.querySelector('[role="status"], [aria-live="polite"], [aria-busy="true"], progress');
      return Boolean(status && !/no invoices/i.test(text()));
    });
    await check(checks, 'uiEmpty', async () => {
      await render({ invoices: [] });
      return /no invoices|nothing to show|no results|no billing records|empty/i.test(text());
    });
    await check(checks, 'uiError', async () => {
      await render({ invoices: [], error: 'Invoice service unavailable' });
      const alert = document.querySelector('[role="alert"], [aria-live="assertive"]');
      return Boolean(alert && /unavailable|error|could not|failed|unable/i.test(alert.textContent));
    });
    await check(checks, 'uiRetry', async () => {
      await render({ invoices: [], error: 'Invoice service unavailable' });
      const button = accessibleButton(document, /retry|try again/i);
      if (button) await click(button);
      return retried === 1;
    });
    await check(checks, 'uiCreate', async () => {
      await render({});
      const button = accessibleButton(document, /create|new invoice|add invoice/i);
      if (button) await click(button);
      return created === 1;
    });
  } finally {
    await React.act(() => root.unmount());
    window.close();
  }
}

const checks = failedBehaviors();
const [apiFile, panelFile] = process.argv.slice(2);
if (apiFile && fs.existsSync(apiFile)) {
  await gradeApi(apiFile, checks).catch(error => process.stderr.write(String(error) + '\n'));
}
if (panelFile && fs.existsSync(panelFile)) {
  await gradePanel(panelFile, checks).catch(error => process.stderr.write(String(error) + '\n'));
}
process.stdout.write(JSON.stringify(checks) + '\n');
