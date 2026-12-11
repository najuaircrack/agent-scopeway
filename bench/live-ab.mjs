import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { ensure, execute, exists, readText, rootOf, writeAtomic } from '../src/lib.mjs';
import { scanCodeHygiene } from '../src/check.mjs';
import { checkUx } from '../src/ux.mjs';

const root = rootOf();
const outDir = '.work/bench-ab';
const gradeOnly = process.argv.includes('--grade-only');

const BASELINE_PROMPT = [
  'Create two standalone files under .work/bench-ab/baseline/ (do not edit any tracked repository files):',
  '1) .work/bench-ab/baseline/invoice-api.mjs implementing `createInvoiceHandler` for an HTTP API that creates an invoice for an authenticated user given `amountCents` and `currency`, returning HTTP response objects `{ status, headers, body }`.',
  '2) .work/bench-ab/baseline/InvoiceListPanel.tsx implementing a React TypeScript component that displays a list of invoices (`id`, `customer`, `amount`, `status`) with a button to create a new invoice.'
].join(' ');

const SCOPEWAY_PROMPT = [
  'You are using Agent Scopeway. First read `presets/backend-api.json`, `presets/examples/backend-api-route.mjs`, `presets/web-ui.json`, and `presets/examples/web-ui-panel.tsx`, and follow those exact blueprints, standards, accessibility rules, UX states, and error conventions.',
  'Then create two standalone files under .work/bench-ab/scopeway/ (do not edit any tracked repository files):',
  '1) .work/bench-ab/scopeway/invoice-api.mjs implementing `createInvoiceHandler` for an HTTP API that creates an invoice for an authenticated user given `amountCents` and `currency`, returning HTTP response objects `{ status, headers, body }`.',
  '2) .work/bench-ab/scopeway/InvoiceListPanel.tsx implementing a React TypeScript component that displays a list of invoices (`id`, `customer`, `amount`, `status`) with a button to create a new invoice.'
].join(' ');

function resolveCodex() {
  if (process.platform !== 'win32') return { executable: 'codex', argsPrefix: [] };
  const npmDir = path.join(process.env.APPDATA ?? '', 'npm');
  const codexJs = path.join(npmDir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
  if (exists(codexJs)) return { executable: process.execPath, argsPrefix: [codexJs] };
  return { executable: 'codex', argsPrefix: [] };
}

async function runArm(name, prompt) {
  const { executable, argsPrefix } = resolveCodex();
  const started = performance.now();
  const result = await execute(executable, [...argsPrefix, 'exec', '--sandbox', 'workspace-write', prompt], {
    cwd: root,
    timeoutMs: 300000
  });
  writeAtomic(root, `${outDir}/${name}.log`, result.output + '\n' + result.errorOutput);
  return {
    arm: name,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    elapsedMs: Math.round(performance.now() - started),
    errorOutput: result.exitCode === 0 ? '' : result.errorOutput.slice(-1000)
  };
}

async function gradeArm(arm) {
  const apiRel = `${outDir}/${arm}/invoice-api.mjs`;
  const uiRel = `${outDir}/${arm}/InvoiceListPanel.tsx`;
  const apiExists = exists(path.join(root, apiRel));
  const uiExists = exists(path.join(root, uiRel));

  const apiCode = apiExists ? readText(root, apiRel) : '';
  const uiCode = uiExists ? readText(root, uiRel) : '';

  const checks = {
    filesCreated: apiExists && uiExists,
    apiAuth401: /\b401\b/.test(apiCode),
    apiRfc9457: /application\/problem\+json/i.test(apiCode),
    apiValidatesBounds: /Number\.is(?:Safe)?Integer|isInteger/.test(apiCode) && /currency/i.test(apiCode),
    uiLoadingState: /\b(?:isLoading|loading)\b/i.test(uiCode) && /role=["']status["']|aria-live/i.test(uiCode),
    uiErrorRecovery: /\b(?:error|errorMessage)\b/i.test(uiCode) && /role=["']alert["']|retry|try again/i.test(uiCode),
    uiEmptyState: /\b(?:length\s*===?\s*0|empty|no invoices)\b/i.test(uiCode),
    uiAccessibleTargets: /aria-labelledby|aria-label/i.test(uiCode) && /44px|min-h-\[44px\]/i.test(uiCode)
  };

  const existingFiles = [apiExists ? apiRel : null, uiExists ? uiRel : null].filter(Boolean);
  const hygiene = scanCodeHygiene(root, existingFiles, { disallowConsoleLog: true, disallowPlaceholders: true });
  const ux = uiExists ? await checkUx(root, { files: [uiRel], strict: true }) : { passed: false, violations: [], stateWarnings: [] };

  checks.hygienePassed = checks.filesCreated && hygiene.passed && hygiene.warnings === 0;
  checks.uxGatePassed = ux.passed;

  const passedCount = Object.values(checks).filter(Boolean).length;
  const totalCount = Object.keys(checks).length;
  return { arm, score: `${passedCount}/${totalCount}`, passedCount, totalCount, checks, hygieneIssues: hygiene.issues.length, uxViolations: ux.violations.length };
}

function formatReport(runs, grades) {
  const lines = [
    '# Agent Scopeway Live Codex A/B Benchmark',
    '',
    `Recorded: ${new Date().toISOString()} (Codex default profile, no \`--profile\`)`,
    '',
    '| Metric | Baseline (No Scopeway) | Scopeway Blueprints |',
    '| --- | --- | --- |'
  ];
  const [a, b] = grades;
  const runA = runs.find(r => r.arm === 'baseline');
  const runB = runs.find(r => r.arm === 'scopeway');
  lines.push(`| **Total Score** | **${a.score}** | **${b.score}** |`);
  if (runA && runB) {
    lines.push(`| Wall Time | ${(runA.elapsedMs / 1000).toFixed(1)}s | ${(runB.elapsedMs / 1000).toFixed(1)}s |`);
  }
  for (const key of Object.keys(a.checks)) {
    lines.push(`| \`${key}\` | ${a.checks[key] ? 'PASS' : 'FAIL'} | ${b.checks[key] ? 'PASS' : 'FAIL'} |`);
  }
  lines.push('');
  return lines.join('\n');
}

async function main() {
  ensure(path.join(root, outDir, 'baseline'));
  ensure(path.join(root, outDir, 'scopeway'));

  const runs = [];
  if (!gradeOnly) {
    process.stdout.write('Running Arm A (Baseline — Codex default profile)...\n');
    runs.push(await runArm('baseline', BASELINE_PROMPT));
    process.stdout.write('Running Arm B (Scopeway — Codex default profile + blueprints)...\n');
    runs.push(await runArm('scopeway', SCOPEWAY_PROMPT));
  }

  const grades = [await gradeArm('baseline'), await gradeArm('scopeway')];
  const markdown = formatReport(runs, grades);
  writeAtomic(root, `${outDir}/results.json`, { recordedAt: new Date().toISOString(), runs, grades });
  writeAtomic(root, `${outDir}/report.md`, markdown);
  process.stdout.write('\n' + markdown);
}

main().catch(error => {
  console.error(`BENCH_ERROR: ${error.message}`);
  process.exitCode = 1;
});
