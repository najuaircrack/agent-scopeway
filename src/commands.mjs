import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { assert, safePath, readJson, writeAtomic, withLock, ensure, snapshot, id, digest } from './lib.mjs';
import { loadConfig } from './config.mjs';
import { readSource, sourcePolicy } from './discovery.mjs';

export function verifyCommandReceipt(root, relative, { commandId, inputs = [] } = {}) {
  const match = typeof relative === 'string' && /^\.work\/scopeway\/runs\/(run-[0-9]{10,16}-[a-f0-9]{8})\/receipt\.json$/.exec(relative);
  assert(match, 'Evidence must cite an exact registered-run receipt');
  const receipt = JSON.parse(readSource(root, relative, 1048576).toString('utf8'));
  assert(receipt && receipt.schemaVersion === 1 && receipt.id === match[1], 'Malformed or mismatched run receipt');
  const config = loadConfig(root), policy = sourcePolicy(root, config);
  const command = config.commands[receipt.commandId];
  assert(command && (!commandId || commandId === receipt.commandId), 'Receipt is not for the required registered command');
  const expected = { executable: command.executable, args: command.args, cwd: command.cwd };
  const actual = receipt.command;
  assert(actual && Object.keys(actual).sort().join(',') === 'args,cwd,executable' && actual.executable === expected.executable && actual.cwd === expected.cwd && JSON.stringify(actual.args) === JSON.stringify(expected.args) && receipt.executable === command.executable && JSON.stringify(receipt.args) === JSON.stringify(command.args), 'Receipt command or cwd differs from the current registry');
  const cwd = safePath(root, command.cwd, { allowRoot: true, allowMissing: false });
  assert(fs.statSync(cwd).isDirectory() && (command.cwd === '.' || !policy.reason(command.cwd, true)), 'Registered cwd is not an allowed project directory');
  assert(receipt.exitCode === 0 && receipt.signal === null && receipt.timedOut === false && !receipt.error, 'Receipt did not complete successfully');
  assert(!/Warning: node:test run\(\) is being called recursively within a test file\. skipping running files\./.test(receipt.errorOutput ?? ''),
    'Receipt contains a skipped Node test run; rerun the registered command');
  assert(receipt.processTreeTermination === null || receipt.processTreeTermination?.confirmed === true, 'Receipt process cleanup is unconfirmed');
  assert(typeof receipt.observedAt === 'string' && Number.isFinite(Date.parse(receipt.observedAt)) && Date.parse(receipt.observedAt) <= Date.now() + 300000, 'Receipt has an invalid observation time');
  const identity = receipt.inputIdentity;
  assert(identity && identity.changed === false && identity.before && identity.after && !Array.isArray(identity.before) && !Array.isArray(identity.after), 'Receipt has no stable before/after input identity');
  assert(Array.isArray(command.inputs) && command.inputs.length > 0 && command.inputs.length <= 1000 && new Set(command.inputs).size === command.inputs.length, 'Registered command needs a bounded explicit input set');
  assert([...inputs, '.scopeway/config.json'].every(file => command.inputs.includes(file)), 'Registered command inputs omit relevant source, tests or config (including declared data inputs)');
  assert(Object.keys(identity.before).length === command.inputs.length && Object.keys(identity.after).length === command.inputs.length, 'Receipt input set differs from the registered command');
  let bytes = 0;
  for (const relative of command.inputs) {
    assert(typeof relative === 'string' && relative && path.posix.normalize(relative) === relative && !relative.includes('\\') && !relative.startsWith('./') && !relative.includes('*') && !relative.includes('?'), 'Receipt input must be an exact canonical path');
    const reason = policy.reason(relative);
    const declaredData = reason === 'unsupported-extension' && ['.json', '.csv', '.tsv'].includes(path.extname(relative).toLowerCase());
    assert(relative === '.scopeway/config.json' || !reason || declaredData, 'Registered evidence input is protected, generated or historical');
    safePath(root, relative, { allowMissing: false });
    const source = readSource(root, relative, 1048576); bytes += source.length;
    assert(bytes <= 8388608, 'Receipt inputs exceed their byte budget');
    const observed = identity.before[relative];
    assert(typeof observed === 'string' && /^[a-f0-9]{64}$/.test(observed) && observed === identity.after[relative], 'Receipt inputs changed or contain invalid hashes');
    assert(observed === digest(source), 'Receipt is stale for a current source, test, data, config or registered input');
  }
  return { id: receipt.id, commandId: receipt.commandId, observedAt: receipt.observedAt, inputs: [...command.inputs], receipt: relative };
}

export function resolveExecutable(executable, args = []) {
  assert(typeof executable === 'string' && executable && !/[\r\n\x00]/.test(executable), 'Invalid executable');
  if (executable === 'node' || executable === process.execPath) return { executable: process.execPath, args };
  if (process.platform !== 'win32') return { executable, args };
  const bare = path.basename(executable).toLowerCase().replace(/\.(cmd|ps1|exe)$/, '');
  if (bare === 'npm' || bare === 'npx') {
    const entry = path.join(path.dirname(process.execPath), 'node_modules/npm/bin', bare === 'npm' ? 'npm-cli.js' : 'npx-cli.js');
    assert(fs.existsSync(entry), `Cannot locate ${bare} JavaScript entrypoint; register its exact executable`);
    return { executable: process.execPath, args: [entry, ...args] };
  }
  if (bare === 'codex') {
    const candidates = (process.env.PATH ?? '').split(path.delimiter).map(value => value.replace(/^"|"$/g, '')).filter(value => path.isAbsolute(value));
    for (const directory of candidates) {
      const native = path.join(directory, 'codex.exe');
      if (fs.existsSync(native)) return { executable: native, args };
      const entry = path.join(directory, 'node_modules/@openai/codex/bin/codex.js');
      if (fs.existsSync(entry)) return { executable: process.execPath, args: [entry, ...args] };
    }
    throw new Error('Codex executable is unavailable');
  }
  assert(!/\.(cmd|bat|ps1)$/i.test(executable), 'Register the native executable or script interpreter, not a shell wrapper');
  return { executable, args };
}

const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function stopProcessTree(child) {
  if (!child.pid) return { required:true, confirmed:true, method:'not-started' };
  if (process.platform === 'win32') {
    const taskkill = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    return new Promise(resolve => {
      const stopper = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], { shell:false, windowsHide:true, stdio:'ignore' });
      let settled = false;
      const finish = result => { if (!settled) { settled = true; clearTimeout(timer); resolve(result); } };
      const timer = setTimeout(() => { stopper.kill(); finish({ required:true, confirmed:false, method:'taskkill-tree', reason:'Tree termination command exceeded its deadline' }); }, 4000);
      stopper.on('error', error => finish({ required:true, confirmed:false, method:'taskkill-tree', reason:error.message }));
      stopper.on('close', code => finish({ required:true, confirmed:code === 0, method:'taskkill-tree', ...(code === 0 ? {} : { reason:`Tree termination command exited ${code}; review surviving consumers` }) }));
    });
  }
  const alive = () => {
    try { process.kill(-child.pid, 0); return true; }
    catch (error) { return error.code !== 'ESRCH'; }
  };
  try {
    process.kill(-child.pid, 'SIGTERM');
    await pause(100);
    if (alive()) process.kill(-child.pid, 'SIGKILL');
    const deadline = performance.now() + 3500;
    while (alive() && performance.now() < deadline) await pause(50);
    return { required:true, confirmed:!alive(), method:'owned-process-group', ...(alive() ? { reason:'Process group still exists; review surviving consumers' } : {}) };
  } catch (error) {
    return { required:true, confirmed:error.code === 'ESRCH', method:'owned-process-group', ...(error.code === 'ESRCH' ? {} : { reason:error.message }) };
  }
}

export function execute(executable, args, { cwd, input, timeoutMs = 300000, maxOutputBytes = 262144, env, onLine } = {}) {
  assert(Array.isArray(args) && args.every(arg => typeof arg === 'string'), 'Command args must be a string array');
  const command = resolveExecutable(executable, args);
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command.executable, command.args, { cwd, env: { ...process.env, NODE_TEST_CONTEXT: undefined, ...env }, shell: false, windowsHide: true, detached:process.platform !== 'win32', stdio: ['pipe','pipe','pipe'] });
    let output = '', errorOutput = '', totalBytes = 0, timedOut = false, pendingLine = '', spawnError;
    let closed = false, settled = false, stopping = false, termination = null, terminationDeadline, exitCode = null, signal = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); clearTimeout(terminationDeadline);
      if (onLine && pendingLine.trim()) {
        try { onLine(pendingLine); } catch (error) { spawnError ??= error; }
      }
      const result = { executable, args, exitCode, signal, timedOut, elapsedMs:Math.round(performance.now() - started), output, errorOutput, outputBytes:totalBytes, truncated:totalBytes > maxOutputBytes, processTreeTermination:termination };
      if (spawnError) { spawnError.execution = result; reject(spawnError); } else resolve(result);
    };
    const stop = () => {
      if (stopping) return;
      stopping = true;
      terminationDeadline = setTimeout(() => {
        termination = { required:true, confirmed:false, method:process.platform === 'win32' ? 'taskkill-tree' : 'owned-process-group', reason:'Process or output handles did not close after bounded termination; retain resources and inspect consumers' };
        child.stdin.destroy(); child.stdout.destroy(); child.stderr.destroy(); child.unref(); finish();
      }, 5000);
      stopProcessTree(child).then(result => { termination = result; if (closed) finish(); }).catch(error => { termination = { required:true, confirmed:false, reason:error.message }; if (closed) finish(); });
    };
    const append = (stream, chunk) => {
      const value = chunk.toString('utf8');
      totalBytes += Buffer.byteLength(value);
      if (stream === 'stdout') {
        output += value;
        if (Buffer.byteLength(output) > maxOutputBytes) output = Buffer.from(output).subarray(-maxOutputBytes).toString('utf8');
        if (onLine) {
          pendingLine += value;
          let newline;
          while ((newline = pendingLine.indexOf('\n')) >= 0) {
            try { onLine(pendingLine.slice(0, newline)); } catch (error) { spawnError ??= error; stop(); }
            pendingLine = pendingLine.slice(newline + 1);
          }
          if (Buffer.byteLength(pendingLine) > maxOutputBytes) { spawnError = new Error('Structured event exceeds output budget'); stop(); }
        }
      } else {
        errorOutput += value;
        if (Buffer.byteLength(errorOutput) > maxOutputBytes) errorOutput = Buffer.from(errorOutput).subarray(-maxOutputBytes).toString('utf8');
      }
    };
    child.stdout.on('data', chunk => append('stdout', chunk));
    child.stderr.on('data', chunk => append('stderr', chunk));
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') spawnError = error; });
    child.on('error', error => { spawnError = error; });
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    child.on('close', (code, receivedSignal) => {
      closed = true; exitCode = code; signal = receivedSignal;
      if (!stopping || termination) finish();
    });
    child.stdin.end(input ?? '');
  });
}

export async function runCommand(root, commandId, options = {}) {
  const config = loadConfig(root);
  const command = config.commands[commandId];
  assert(command, `Unknown registered command: ${commandId}`);
  const cwd = safePath(root, command.cwd, { allowRoot: true, allowMissing: false });
  const runId = `run-${Date.now()}-${digest(commandId + Math.random()).slice(0,8)}`;
  const scope = `.work/scopeway/runs/${runId}`;
  const directory = safePath(root, scope); ensure(directory);
  const before = snapshot(root, command.inputs ?? []);
  const acquire = () => {
    const relative = '.work/scopeway/resources.json';
    const state = fs.existsSync(safePath(root, relative)) ? readJson(root, relative) : { runs: [] };
    const resources = command.resources ?? [];
    assert(!command.heavy || state.runs.filter(run => run.heavy).length < config.resources.maxHeavyJobs, 'Heavy job limit reached; inspect active command owners');
    assert(!state.runs.some(run => run.resources.some(resource => resources.includes(resource))), 'Command resource is already held');
    state.runs.push({ id: runId, pid: process.pid, heavy: Boolean(command.heavy), resources, scope }); writeAtomic(root, relative, state);
  };
  withLock(root, 'resources', acquire);
  let receipt;
  try {
    const result = await execute(command.executable, [...command.args, ...(options.args ?? [])], { cwd, timeoutMs: options.timeoutMs ?? command.timeoutMs ?? 300000, maxOutputBytes: config.resources.maxOutputBytes, env: { SCOPEWAY_WORK_DIR: directory } });
    const unconfirmed = result.processTreeTermination?.required && !result.processTreeTermination.confirmed;
    const after = unconfirmed ? null : snapshot(root, command.inputs ?? []);
    receipt = { schemaVersion: 1, id: runId, commandId, command: { executable: command.executable, args: [...command.args, ...(options.args ?? [])], cwd: command.cwd }, ...result, inputIdentity: { before, after, changed:after === null ? null : JSON.stringify(before) !== JSON.stringify(after) }, observedAt: new Date().toISOString(), limitations: ['A local receipt is cooperative evidence, not authenticated telemetry.', ...(unconfirmed ? ['Process consumers may remain; retained resources require stopped-owner review.'] : [])] };
    writeAtomic(root, `${scope}/receipt.json`, receipt);
    return { ...receipt, receipt: `${scope}/receipt.json` };
  } catch (error) {
    if (error.execution) {
      receipt = { schemaVersion:1, id:runId, commandId, ...error.execution, error:error.message, observedAt:new Date().toISOString() };
      writeAtomic(root, `${scope}/receipt.json`, receipt);
    }
    throw error;
  } finally {
    withLock(root, 'resources', () => {
      const state = readJson(root, '.work/scopeway/resources.json');
      if (!receipt?.processTreeTermination?.required || receipt.processTreeTermination.confirmed) state.runs = state.runs.filter(run => run.id !== runId);
      writeAtomic(root, '.work/scopeway/resources.json', state);
    });
  }
}

export function resourceStatus(root) {
  const relative = '.work/scopeway/resources.json';
  return fs.existsSync(safePath(root, relative)) ? readJson(root, relative) : { runs: [] };
}

export function recoverResource(root, runId, stopped) {
  id(runId); assert(stopped === true, 'Verify every consumer stopped, then supply --owner-stopped');
  return withLock(root, 'resources', () => {
    const state = resourceStatus(root);
    const run = state.runs.find(value => value.id === runId); assert(run, 'Unknown held command');
    let alive = true; try { process.kill(run.pid, 0); } catch (error) { if (error.code === 'ESRCH') alive = false; }
    assert(!alive || run.pid === process.pid, 'Registered owner still alive; stop its command before recovery');
    state.runs = state.runs.filter(value => value.id !== runId); writeAtomic(root, '.work/scopeway/resources.json', state);
    return { recovered: runId, retained: run.scope };
  });
}
