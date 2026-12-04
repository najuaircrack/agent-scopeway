import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const rootOf = value => path.resolve(value ?? process.cwd());
export const packageRoot = () => path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const json = value => JSON.stringify(value, null, 2) + '\n';
export const digest = value => crypto.createHash('sha256').update(value).digest('hex');
export const fileDigest = file => digest(fs.readFileSync(file));
export const exists = file => fs.existsSync(file);
export const ensure = directory => fs.mkdirSync(directory, { recursive: true });
export const assert = (condition, message) => { if (!condition) throw new Error(message); };

export function within(root, target) {
  const base = path.resolve(root);
  const resolved = path.resolve(target);
  const relative = path.relative(base, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error(`Path escapes repository: ${target}`);
  return resolved;
}

export function safePath(root, relative, { allowMissing = true, allowRoot = false } = {}) {
  assert(typeof relative === 'string' && relative.length <= 1000 && !/[\x00-\x1f:*?<>|]/.test(relative), 'Expected a safe repository-relative path');
  const normalized = relative.replaceAll('\\', '/');
  assert(!path.isAbsolute(relative) && !normalized.startsWith('/') && !/^[a-z]:/i.test(normalized), 'Absolute paths are not permitted');
  const parts = normalized.split('/').filter(Boolean);
  assert(!parts.some(part => part === '..' || part.endsWith(' ') || part.endsWith('.') && part !== '.' || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)), 'Unsafe relative path');
  assert(allowRoot || parts.some(part => part !== '.'), 'Repository root is not an ordinary file path');
  const base = fs.realpathSync(root);
  const target = within(base, path.resolve(base, relative));
  let cursor = base;
  for (const part of path.relative(base, target).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    let stat;
    try { stat = fs.lstatSync(cursor); }
    catch (error) { if (error.code === 'ENOENT' && allowMissing) break; throw error; }
    assert(!stat.isSymbolicLink(), `Linked paths are not managed: ${relative}`);
    within(base, fs.realpathSync(cursor));
  }
  if (!allowMissing) assert(exists(target), `Missing path: ${relative}`);
  return target;
}

export function readText(root, relative, maximum = 1024 * 1024) {
  const file = safePath(root, relative, { allowMissing: false });
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > maximum) throw new Error(`Cannot read bounded file: ${relative}`);
  return fs.readFileSync(file, 'utf8');
}

export function readJson(root, relative, maximum = 4 * 1024 * 1024) {
  try { return JSON.parse(readText(root, relative, maximum)); }
  catch (error) { throw new Error(`Invalid JSON ${relative}: ${error.message}`); }
}

function replaceAtomic(root, relative, temporary, target) {
  const delays = [15, 30, 60, 120, 240];
  for (let attempt = 0; ; attempt++) {
    safePath(root, relative);
    try {
      fs.renameSync(temporary, target);
      return;
    } catch (error) {
      if (attempt === delays.length || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delays[attempt]);
    }
  }
}

export function writeAtomic(root, relative, value) {
  const target = safePath(root, relative);
  ensure(path.dirname(target));
  const temporary = `${target}.${crypto.randomUUID()}.tmp`;
  const descriptor = fs.openSync(temporary, 'wx', 0o600);
  try { fs.writeFileSync(descriptor, typeof value === 'string' ? value : json(value)); fs.fsyncSync(descriptor); }
  finally { fs.closeSync(descriptor); }
  try { replaceAtomic(root, relative, temporary, target); }
  finally { if (exists(temporary)) fs.rmSync(temporary, { force: true }); }
}

export function copyIfAbsent(root, source, destination) {
  const target = safePath(root, destination);
  if (exists(target)) return { changed: false, destination };
  ensure(path.dirname(target)); fs.copyFileSync(source, target); return { changed: true, destination };
}

export function walk(root, relative = '', { exclude = ['.git', 'node_modules', '.work', '.scopeway'], maximum = 10000 } = {}) {
  const directory = safePath(root, relative || '.', { allowRoot: true, allowMissing: false });
  const result = [];
  const visit = (absolute, prefix) => {
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isSymbolicLink() || exclude.includes(entry.name)) continue;
      const child = path.join(prefix, entry.name).replaceAll('\\', '/');
      if (entry.isDirectory()) visit(path.join(absolute, entry.name), child);
      else if (entry.isFile()) { result.push(child); assert(result.length <= maximum, `File inventory exceeds ${maximum}; narrow the scope`); }
    }
  };
  visit(directory, relative);
  return result;
}

export function withLock(root, name, operation) {
  assert(/^[a-z][a-z0-9-]{0,63}$/.test(name), 'Invalid lock name');
  const parent = safePath(root, '.work/scopeway/locks');
  ensure(parent);
  const lock = safePath(root, `.work/scopeway/locks/${name}`);
  try { fs.mkdirSync(lock); } catch (error) { if (error.code === 'EEXIST') fail(`Busy lock ${name}; inspect its owner and recover only after the writer stopped`); throw error; }
  const owner = { pid: process.pid, token: crypto.randomUUID(), startedAt: new Date().toISOString() };
  const ownerFile = path.join(lock, 'owner.json');
  fs.writeFileSync(ownerFile, json(owner), { flag: 'wx', mode: 0o600 });
  const release = () => {
    const current = JSON.parse(fs.readFileSync(ownerFile, 'utf8'));
    assert(current.token === owner.token, 'Lock ownership changed; preserving recovery evidence');
    fs.unlinkSync(ownerFile); fs.rmdirSync(lock);
  };
  try {
    const value = operation();
    if (value && typeof value.then === 'function') return value.finally(release);
    release(); return value;
  } catch (error) { if (exists(ownerFile)) release(); throw error; }
}

export function bounded(value, maximum = 10000) {
  assert(Number.isSafeInteger(maximum) && maximum >= 1000 && maximum <= 4 * 1024 * 1024, 'Output budget must be 1000..4194304 bytes');
  const output = json(value);
  assert(Buffer.byteLength(output) <= maximum, `Context exceeds ${maximum} bytes; narrow the request or increase --budget explicitly`);
  return output;
}

export function snapshot(root, files) {
  return Object.fromEntries(files.map(relative => {
    const file = safePath(root, relative);
    if (!exists(file)) return [relative, null];
    assert(fs.statSync(file).isFile(), `Snapshot requires files: ${relative}`);
    return [relative, fileDigest(file)];
  }));
}

export function id(value) {
  assert(typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value), 'Invalid identifier');
  return value;
}

export function nonempty(value, name, maximum = 4000) {
  assert(typeof value === 'string' && value.trim() && value.length <= maximum && !/[\x00-\x08\x0b-\x1f\x7f]/.test(value), `Invalid ${name}`);
  return value.trim();
}

export function finiteInteger(value, name, minimum = 0, maximum = Number.MAX_SAFE_INTEGER) {
  const number = Number(value);
  assert(Number.isSafeInteger(number) && number >= minimum && number <= maximum, `Invalid ${name}`);
  return number;
}

export function normalizeClaim(relative) {
  assert(typeof relative === 'string' && !relative.includes('\\') && !path.isAbsolute(relative) && !relative.includes(':') && !relative.includes('*'), 'Claims use literal repository-relative paths');
  const directory = relative.endsWith('/');
  const parts = relative.replace(/\/$/, '').split('/');
  assert(parts.every(part => part && part !== '.' && part !== '..' && !/[\x00-\x1f<>|?]/.test(part)), 'Invalid ownership claim');
  return parts.join('/') + (directory ? '/' : '');
}

export function overlaps(first, second) {
  const normalize = value => process.platform === 'win32' ? value.toLowerCase() : value;
  const a = normalize(normalizeClaim(first)), b = normalize(normalizeClaim(second));
  return a === b || a.endsWith('/') && b.startsWith(a) || b.endsWith('/') && a.startsWith(b);
}

export function covers(claim, file) {
  const normalize = value => process.platform === 'win32' ? value.toLowerCase() : value;
  const a = normalize(normalizeClaim(claim)), b = normalize(normalizeClaim(file));
  return a === b || a.endsWith('/') && b.startsWith(a);
}

export function recoverLock(root, name, stopped) {
  assert(stopped === true, 'Recovery needs explicit --owner-stopped after verifying the writer');
  assert(/^[a-z][a-z0-9-]{0,63}$/.test(name), 'Invalid lock name');
  const relative = `.work/scopeway/locks/${name}`;
  const lock = safePath(root, relative, { allowMissing: false });
  const owner = readJson(root, `${relative}/owner.json`);
  assert(Number.isSafeInteger(owner.pid) && owner.pid > 0, 'Invalid lock owner');
  let alive = true;
  try { process.kill(owner.pid, 0); } catch (error) { if (error.code === 'ESRCH') alive = false; }
  assert(!alive, 'Lock owner process may still be alive; recovery refused');
  fs.unlinkSync(path.join(lock, 'owner.json')); fs.rmdirSync(lock);
  return { recovered: name, priorOwner: owner };
}

export function parseFlags(args) {
  const flags = {}, positionals = [];
  for (let i = 0; i < args.length; i++) {
    const value = args[i];
    if (!value.startsWith('--')) { positionals.push(value); continue; }
    const [key, inline] = value.slice(2).split('=', 2);
    assert(!Object.hasOwn(flags, key), `Duplicate option: --${key}`);
    if (inline !== undefined) flags[key] = inline;
    else if (!['json','dry-run','all','details','owner-stopped','write','live','apply','independent','full','strict','version','help','yes','optional','native'].includes(key) && args[i + 1] && !args[i + 1].startsWith('--')) flags[key] = args[++i];
    else flags[key] = true;
  }
  return { flags, positionals };
}

export function fail(message) { throw new Error(message); }
