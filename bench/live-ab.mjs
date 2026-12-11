import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { assert, ensure, execute, exists, readText, rootOf, safePath, writeAtomic } from '../src/lib.mjs';
import { usePreset } from '../src/blueprints.mjs';
import { scanCodeHygiene } from '../src/check.mjs';
import { checkUx } from '../src/ux.mjs';

const root = rootOf();
const outDir = '.work/bench-ab';
const apiFile = 'invoice-api.mjs';
const uiFile = 'InvoiceListPanel.tsx';
const behaviorRunner = fileURLToPath(new URL('./behavior.mjs', import.meta.url));

const task = [
  'Create two standalone files in the repository root.',
  'In invoice-api.mjs export async createInvoiceHandler({ session, body, store }).',
  'Return { status, headers, body }; require session.userId and validate a positive integer amountCents and a three-letter uppercase currency.',
  'Call store.create({ ownerId: session.userId, amountCents, currency }) once for valid input and return the saved invoice with status 201.',
  'For missing authentication, invalid input, and store failure return 401, 400, and 500 respectively with application/problem+json, status, title, and a safe error body.',
  'In InvoiceListPanel.tsx export a React InvoiceListPanel receiving { invoices, isLoading, error, onCreate, onRetry }.',
  'Display each invoice id, customer, amount, and status. Use semantic live loading and error states, an empty state, working Create and Retry buttons, and a responsive layout.',
  'The panel may import React; keep all markup and styles in the standalone file.'
].join(' ');

function resolveCodex() {
  if (process.platform !== 'win32') return { executable: 'codex', args: [] };
  const codexJs = path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
  return exists(codexJs) ? { executable: process.execPath, args: [codexJs] } : { executable: 'codex', args: [] };
}

async function runArm(name, project, output) {
  ensure(project);
  const setup = await execute('git', ['init', '--quiet'], { cwd: project });
  assert(setup.exitCode === 0, 'Could not initialize benchmark repository: ' + setup.errorOutput);
  let prompt = task;
  if (name === 'scopeway') {
    usePreset(project, 'backend-api');
    usePreset(project, 'web-ui');
    prompt = [
      'Read the installed .scopeway/blueprints/backend-api.json and .scopeway/blueprints/web-ui.json and their reference files before implementation.',
      task
    ].join(' ');
  }
  const { executable, args } = resolveCodex();
  const result = await execute(executable, [...args, 'exec', '--sandbox', 'workspace-write', prompt], {
    cwd: project, timeoutMs: 300000
  });
  writeAtomic(root, output + '/' + name + '.log', result.output + '\n' + result.errorOutput);
  for (const file of [apiFile, uiFile]) {
    if (exists(safePath(project, file))) writeAtomic(root, output + '/' + name + '/' + file, readText(project, file));
  }
  return {
    arm: name,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    elapsedMs: result.elapsedMs,
    errorOutput: result.exitCode === 0 ? '' : result.errorOutput.slice(-1000)
  };
}

async function gradeArm(arm, project, completed) {
  const files = [apiFile, uiFile].filter(file => exists(safePath(project, file)));
  const filesForRunner = completed ? files : [];
  const run = await execute(process.execPath, [
    behaviorRunner, ...[apiFile, uiFile].map(file => filesForRunner.includes(file) ? safePath(project, file) : '')
  ], { cwd: project, timeoutMs: 15000 });
  if (run.exitCode !== 0 || run.timedOut || run.truncated) {
    return {
      arm, score: 'ungraded', checks: {},
      error: run.timedOut ? 'Behavior runner timed out' : run.errorOutput.trim() || 'Behavior runner exited without a complete result'
    };
  }
  const checks = JSON.parse(run.output.trim().split(/\r?\n/).at(-1));
  const behaviorPassed = Object.values(checks).filter(value => value === true).length;
  const score = behaviorPassed + '/' + Object.keys(checks).length;
  if (!completed) return { arm, score, checks, error: 'Agent run did not finish successfully' };

  const hygiene = scanCodeHygiene(project, files, { disallowConsoleLog: true, disallowPlaceholders: true });
  const ux = files.includes(uiFile) ? await checkUx(project, { files: [uiFile], strict: true }) : null;
  return {
    arm, score, checks, hygienePassed: files.length === 2 && hygiene.passed && hygiene.warnings === 0,
    uxPassed: ux?.passed === true, ...(run.errorOutput.trim() ? { diagnostics: run.errorOutput.trim() } : {})
  };
}

function formatReport(runs, grades) {
  const [baseline, scopeway] = grades;
  const lines = [
    '# Agent Scopeway Live Codex A/B Benchmark', '',
    'Each arm runs in its own repository. Scores count behavioral checks for the API and React panel.', '',
    '| Metric | Baseline | Scopeway references |',
    '| --- | --- | --- |',
    '| **Behavior score** | **' + baseline.score + '** | **' + scopeway.score + '** |'
  ];
  if (runs.length) {
    lines.push('| Agent time | ' + runs.map(run => (run.elapsedMs / 1000).toFixed(1) + 's').join(' | ') + ' |');
  }
  const names = new Set(grades.flatMap(grade => Object.keys(grade.checks)));
  const show = value => value === undefined ? '—' : value ? 'PASS' : 'FAIL';
  for (const name of names) lines.push('| ' + name + ' | ' + grades.map(grade => show(grade.checks[name])).join(' | ') + ' |');
  lines.push('| Hygiene | ' + grades.map(grade => show(grade.hygienePassed)).join(' | ') + ' |');
  lines.push('| UX | ' + grades.map(grade => show(grade.uxPassed)).join(' | ') + ' |', '');
  for (const grade of grades) {
    if (grade.error) lines.push('- ' + grade.arm + ' — ' + grade.error.split(/\r?\n/)[0], '');
  }
  return lines.join('\n');
}

async function main() {
  const require = createRequire(import.meta.url);
  for (const dependency of ['jsdom', 'react', 'react-dom', 'typescript']) {
    try {
      require.resolve(dependency);
    } catch {
      throw new Error('Missing ' + dependency + '. Install the benchmark dependencies with npm ci --prefix bench.');
    }
  }
  const gradeOnly = process.argv.includes('--grade-only');
  const output = gradeOnly ? outDir : outDir + '/runs/' + randomUUID();
  const parent = fs.realpathSync(os.tmpdir());
  const temporary = gradeOnly ? null : fs.mkdtempSync(path.join(parent, 'scopeway-benchmark-'));
  const runs = [];
  const grades = [];
  try {
    for (const name of ['baseline', 'scopeway']) {
      const project = gradeOnly ? safePath(root, outDir + '/' + name) : path.join(temporary, name);
      ensure(project);
      if (!gradeOnly) {
        process.stdout.write('Running ' + name + '…\n');
        runs.push(await runArm(name, project, output));
      }
      const last = runs.at(-1);
      grades.push(await gradeArm(name, project, gradeOnly || (last.exitCode === 0 && !last.timedOut)));
    }
    const report = formatReport(runs, grades);
    writeAtomic(root, outDir + '/results.json', { recordedAt: new Date().toISOString(), output, runs, grades });
    writeAtomic(root, outDir + '/report.md', report);
    process.stdout.write(report);
    if (grades.some(grade => grade.error)) process.exitCode = 1;
  } finally {
    if (temporary) {
      assert(path.dirname(fs.realpathSync(temporary)) === parent, 'Unexpected temporary benchmark directory');
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}

main().catch(error => {
  process.stderr.write('BENCH_ERROR: ' + error.message + '\n');
  process.exitCode = 1;
});
