import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

export const rootOf = value => path.resolve(value ?? process.cwd());
export const packageRoot = () => path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const json = value => JSON.stringify(value, null, 2) + '\n';
export const digest = value => crypto.createHash('sha256').update(value).digest('hex');
export const exists = file => fs.existsSync(file);
export const ensure = directory => fs.mkdirSync(directory, { recursive: true });
export const assert = (condition, message) => { if (!condition) throw new Error(message); };
export const slash = value => String(value).replaceAll('\\', '/');

export function id(value, label = 'identifier') {
  assert(typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value), `Invalid ${label}: ${value}`);
  return value;
}

export function nonempty(value, label, maximum = 4000) {
  assert(
    typeof value === 'string' && value.trim().length > 0 && value.length <= maximum && !/[\x00-\x08\x0b-\x1f\x7f]/.test(value),
    `Invalid ${label}`
  );
  return value.trim();
}

export function within(root, target) {
  const base = path.resolve(root);
  const resolved = path.resolve(target);
  const relative = path.relative(base, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Path escapes repository: ${target}`);
  }
  return resolved;
}

export function safePath(root, relative, { allowMissing = true, allowRoot = false } = {}) {
  assert(
    typeof relative === 'string' && relative.length > 0 && relative.length <= 1000 && !/[\x00-\x1f:*?<>|]/.test(relative),
    'Expected a safe repository-relative path'
  );
  const normalized = slash(relative);
  assert(!path.isAbsolute(relative) && !normalized.startsWith('/') && !/^[a-z]:/i.test(normalized), 'Absolute paths are not permitted');
  const parts = normalized.split('/').filter(Boolean);
  assert(
    !parts.some(
      part =>
        part === '..' ||
        part.endsWith(' ') ||
        (part.endsWith('.') && part !== '.') ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
    ),
    `Unsafe relative path: ${relative}`
  );
  assert(allowRoot || parts.some(part => part !== '.'), 'Repository root is not an ordinary file path');
  const base = fs.realpathSync(root);
  const target = within(base, path.resolve(base, relative));
  let cursor = base;
  for (const part of path.relative(base, target).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch (error) {
      if (error.code === 'ENOENT' && allowMissing) break;
      throw error;
    }
    assert(!stat.isSymbolicLink(), `Symlinked paths are not managed: ${relative}`);
    within(base, fs.realpathSync(cursor));
  }
  if (!allowMissing) assert(exists(target), `Missing path: ${relative}`);
  return target;
}

export function readText(root, relative, maximum = 2 * 1024 * 1024) {
  const file = safePath(root, relative, { allowMissing: false });
  const stat = fs.statSync(file);
  assert(stat.isFile() && stat.size <= maximum, `Cannot read bounded file: ${relative}`);
  return fs.readFileSync(file, 'utf8');
}

export function readJson(root, relative, maximum = 4 * 1024 * 1024) {
  try {
    return JSON.parse(readText(root, relative, maximum));
  } catch (error) {
    throw new Error(`Invalid JSON in ${relative}: ${error.message}`);
  }
}

export function writeAtomic(root, relative, value) {
  const target = safePath(root, relative);
  ensure(path.dirname(target));
  const temporary = `${target}.${crypto.randomUUID()}.tmp`;
  const descriptor = fs.openSync(temporary, 'wx', 0o600);
  try {
    fs.writeFileSync(descriptor, typeof value === 'string' ? value : json(value));
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  const delays = [15, 30, 60, 120, 240];
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(temporary, target);
        return;
      } catch (error) {
        if (attempt === delays.length || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delays[attempt]);
      }
    }
  } finally {
    if (exists(temporary)) fs.rmSync(temporary, { force: true });
  }
}

export function matchesGlob(filePath, pattern) {
  const normalizedFile = slash(filePath).replace(/^\.\//, '');
  const normalizedPattern = slash(pattern).replace(/^\.\//, '');
  if (normalizedFile === normalizedPattern) return true;
  if (normalizedPattern.endsWith('/')) {
    return normalizedFile.startsWith(normalizedPattern);
  }
  const regexSource = normalizedPattern.replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g, token => {
    if (token === '**/') return '(?:.+/)?';
    if (token === '**') return '.*';
    if (token === '*') return '[^/]*';
    if (token === '?') return '[^/]';
    return '\\' + token;
  });
  return new RegExp(`^${regexSource}$`, process.platform === 'win32' ? 'i' : '').test(normalizedFile);
}

const BOOLEAN_FLAGS = new Set([
  'json',
  'dry-run',
  'help',
  'version',
  'all',
  'require',
  'strict',
  'force',
  'hygiene',
  'no-hygiene',
  'claude',
  'cursor',
  'copilot',
  'quiet'
]);

export function parseFlags(args) {
  const flags = {};
  const positionals = [];
  const passthrough = [];
  for (let index = 0; index < args.length; index++) {
    const token = args[index];
    if (token === '--') {
      passthrough.push(...args.slice(index + 1));
      break;
    }
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const equalIndex = token.indexOf('=');
    const key = equalIndex >= 0 ? token.slice(2, equalIndex) : token.slice(2);
    const inline = equalIndex >= 0 ? token.slice(equalIndex + 1) : undefined;
    assert(key.length > 0, 'Empty option name');
    assert(!Object.hasOwn(flags, key), `Duplicate option: --${key}`);
    if (inline !== undefined) {
      flags[key] = inline;
    } else if (!BOOLEAN_FLAGS.has(key) && args[index + 1] !== undefined && !args[index + 1].startsWith('--')) {
      flags[key] = args[++index];
    } else {
      flags[key] = true;
    }
  }
  return { flags, positionals, passthrough };
}

export function resolveExecutable(executable, args = []) {
  assert(typeof executable === 'string' && executable.length > 0 && !/[\r\n\x00]/.test(executable), 'Invalid executable');
  if (executable === 'node' || executable === process.execPath) {
    return { executable: process.execPath, args };
  }
  if (process.platform !== 'win32') return { executable, args };
  const bare = path.basename(executable).toLowerCase().replace(/\.(cmd|ps1|exe)$/, '');
  if (bare === 'npm' || bare === 'npx') {
    const entry = path.join(path.dirname(process.execPath), 'node_modules/npm/bin', bare === 'npm' ? 'npm-cli.js' : 'npx-cli.js');
    if (exists(entry)) return { executable: process.execPath, args: [entry, ...args] };
  }
  assert(!/\.(cmd|bat|ps1)$/i.test(executable), 'Use a native executable or interpreter, not a shell wrapper');
  return { executable, args };
}

export function execute(executable, args = [], { cwd, input, timeoutMs = 180000, maxOutputBytes = 262144, env } = {}) {
  assert(Array.isArray(args) && args.every(arg => typeof arg === 'string'), 'Command args must be a string array');
  const command = resolveExecutable(executable, args);
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(command.executable, command.args, {
      cwd,
      env: { ...process.env, NODE_TEST_CONTEXT: undefined, ...env },
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    let output = '';
    let errorOutput = '';
    let totalBytes = 0;
    let timedOut = false;
    let settled = false;
    let spawnError;

    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const result = {
        executable,
        args,
        exitCode: code,
        signal,
        timedOut,
        elapsedMs: Math.round(performance.now() - started),
        output,
        errorOutput,
        truncated: totalBytes > maxOutputBytes
      };
      if (spawnError) {
        spawnError.execution = result;
        reject(spawnError);
      } else {
        resolve(result);
      }
    };

    const append = (stream, chunk) => {
      const value = chunk.toString('utf8');
      totalBytes += Buffer.byteLength(value);
      if (stream === 'stdout') {
        output += value;
        if (Buffer.byteLength(output) > maxOutputBytes) {
          output = Buffer.from(output).subarray(-maxOutputBytes).toString('utf8');
        }
      } else {
        errorOutput += value;
        if (Buffer.byteLength(errorOutput) > maxOutputBytes) {
          errorOutput = Buffer.from(errorOutput).subarray(-maxOutputBytes).toString('utf8');
        }
      }
    };

    child.stdout.on('data', chunk => append('stdout', chunk));
    child.stderr.on('data', chunk => append('stderr', chunk));
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') spawnError = error; });
    child.on('error', error => { spawnError = error; });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);
    child.on('close', (code, signal) => finish(code, signal));
    child.stdin.end(input ?? '');
  });
}

export async function gitExec(root, args, { codes = [0], timeoutMs = 15000 } = {}) {
  const result = await execute('git', args, { cwd: root, timeoutMs });
  assert(!result.timedOut && codes.includes(result.exitCode), `git ${args[0]} failed: ${result.errorOutput.trim() || result.output.trim()}`);
  return result;
}

export async function gitHead(root) {
  const result = await gitExec(root, ['rev-parse', '--verify', 'HEAD']);
  return result.output.trim();
}

export async function gitIsClean(root) {
  const result = await gitExec(root, ['status', '--porcelain', '--untracked-files=no', '--ignore-submodules=none']);
  return result.output.trim().length === 0;
}

export async function gitChangedFiles(root, base) {
  const files = new Set();
  if (base) {
    const diff = await gitExec(root, ['diff', '--name-only', '--diff-filter=ACMR', base]);
    for (const line of diff.output.split(/\r?\n/).filter(Boolean)) files.add(slash(line));
  } else {
    const tracked = await gitExec(root, ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], { codes: [0, 128] });
    if (tracked.exitCode === 0) {
      for (const line of tracked.output.split(/\r?\n/).filter(Boolean)) files.add(slash(line));
    }
    const untracked = await gitExec(root, ['ls-files', '--others', '--exclude-standard']);
    for (const line of untracked.output.split(/\r?\n/).filter(Boolean)) files.add(slash(line));
  }
  return [...files].sort();
}
