import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, finiteInteger, safePath } from './lib.mjs';
import { loadConfig } from './config.mjs';

const ignoredDirectories = new Set(['.git', '.hg', '.svn', '.scopeway', '.work', '.codex', '.agents', '.aws', '.ssh', 'node_modules', 'vendor', 'third_party', '.venv', 'venv', '__pycache__', '.next', '.nuxt', '.cache', '.gradle', '.cxx', 'target']);
const privateDirectories = new Set(['secrets', 'keys', 'credentials', 'private', 'sessions', 'transcripts', 'archives', 'archive']);
const resolutionFiles = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb', 'Cargo.lock', 'composer.lock', 'go.sum', 'tsconfig.json', 'jsconfig.json', '.gitignore', '.graphifyignore']);
const builtInExtensions = new Set('js jsx mjs cjs mts cts ts tsx py go rs java c cpp cc cxx h hpp cs fs php rb swift kt kts html css scss vue svelte astro m mm sh ps1 md toml yaml yml'.split(' '));
const manifestLanguages = new Map([['package.json', 'javascript'], ['pyproject.toml', 'python'], ['Cargo.toml', 'rust'], ['go.mod', 'go'], ['composer.json', 'php'], ['pom.xml', 'java'], ['build.gradle', 'java'], ['build.gradle.kts', 'kotlin'], ['CMakeLists.txt', 'native'], ['Makefile', 'native']]);
const instructionName = name => name === 'AGENTS.md' || name === 'AGENTS.override.md';
const slash = value => value.replaceAll('\\', '/');
const normalizedCase = value => process.platform === 'win32' ? value.toLowerCase() : value;

function pathMatches(relative, pattern) {
  const candidate = normalizedCase(relative.replace(/\/$/, ''));
  const target = normalizedCase(pattern.replace(/\/$/, ''));
  return candidate === target || candidate.startsWith(target + '/');
}

export function sourcePolicy(root, config = loadConfig(root)) {
  const protectedPaths = config.source.protectedPaths ?? [];
  const generatedPaths = config.source.generatedPaths ?? [];
  const extensions = new Set([...builtInExtensions, ...(config.context.includeExtensions ?? [])].map(value => value.replace(/^\./, '').toLowerCase()));
  const manifests = new Set([...manifestLanguages.keys(), ...(config.source.firstPartyManifests ?? [])]);
  return {
    fingerprint: digest(JSON.stringify({ protectedPaths, generatedPaths, roots: config.source.roots, extensions: [...extensions].sort(), manifests: [...manifests].sort(), ignoredDirectories: [...ignoredDirectories], privateDirectories: [...privateDirectories] })),
    manifests,
    reason(relative, directory = false) {
      const normalized = slash(relative).replace(/^\.\//, '').replace(/\/$/, '');
      const parts = normalized.split('/');
      if (parts.some(part => ignoredDirectories.has(part.toLowerCase()))) return 'dependency-or-tool-output';
      if (parts.some(part => privateDirectories.has(part.toLowerCase()) || /^(?:archive|cleanup|legacy)-\d/i.test(part))) return 'protected-or-historical';
      if (/^docs\/agents?\/tasks(?:\/|$)/i.test(normalized)) return 'task-history';
      if (protectedPaths.some(pattern => pathMatches(normalized, pattern))) return 'protected';
      if (generatedPaths.some(pattern => pathMatches(normalized, pattern))) return 'generated';
      const name = parts.at(-1);
      if (/^(?:\.env(?:\..*)?|\.npmrc|\.pypirc|id_rsa(?:\..*)?|id_ed25519(?:\..*)?|credentials(?:\..*)?|auth\.json)$/i.test(name) || /\.(?:pem|key|p12|pfx|keystore|jks|db|sqlite|sqlite3|log|jsonl|zip|7z|rar|tar|gz|bak|sql)$/i.test(name)) return 'sensitive-or-data';
      if (directory || instructionName(name) || manifests.has(name) || resolutionFiles.has(name)) return null;
      if (/\.(?:csproj|fsproj|vbproj)$/.test(name)) return null;
      return extensions.has(path.extname(name).slice(1).toLowerCase()) ? null : 'unsupported-extension';
    }
  };
}

export function inventory(root, options = {}) {
  const config = options.config ?? loadConfig(root);
  const policy = sourcePolicy(root, config);
  const limits = {
    maxFiles: finiteInteger(options.maxFiles ?? 10000, 'inventory file limit', 1, 100000),
    maxEntries: finiteInteger(options.maxEntries ?? 30000, 'inventory entry limit', 1, 250000),
    maxDepth: finiteInteger(options.maxDepth ?? 32, 'inventory depth limit', 1, 100),
    maxFileBytes: finiteInteger(options.maxFileBytes ?? 4194304, 'inventory file byte limit', 1, 16777216),
    maxMilliseconds: finiteInteger(options.maxMilliseconds ?? 5000, 'inventory time limit', 1, 30000)
  };
  const selected = options.paths ?? (config.source.roots?.length ? config.source.roots : ['.']);
  assert(Array.isArray(selected) && selected.length > 0 && selected.length <= 100, 'Select 1..100 source roots');
  const files = new Map();
  const skipped = { excluded: 0, linked: 0, large: 0, unreadable: 0, nestedRepositories: 0 };
  const reasons = new Set();
  let entries = 0;
  let complete = true;
  const started = Date.now();
  const stop = reason => { complete = false; reasons.add(reason); };
  const expired = () => {
    if (Date.now() - started < limits.maxMilliseconds) return false;
    stop('Source inventory time limit reached'); return true;
  };
  const visit = (relative, depth, selectedRoot = false) => {
    if (expired()) return;
    if (depth > limits.maxDepth) { stop('Source inventory depth limit reached'); return; }
    const absolute = safePath(root, relative, { allowRoot: true, allowMissing: false });
    const info = fs.lstatSync(absolute);
    if (info.isSymbolicLink() || info.isFile() && info.nlink !== 1) { skipped.linked++; return; }
    const normalized = relative === '.' ? '' : slash(relative).replace(/\/$/, '');
    if (normalized) {
      const reason = policy.reason(normalized, info.isDirectory());
      if (reason) { skipped.excluded++; return; }
    }
    if (info.isFile()) {
      if (info.size > limits.maxFileBytes) { skipped.large++; return; }
      if (files.has(normalized)) return;
      if (files.size >= limits.maxFiles) { stop('Source inventory file limit reached'); return; }
      files.set(normalized, { path: normalized, bytes: info.size }); return;
    }
    if (!info.isDirectory()) { skipped.excluded++; return; }
    if (normalized && !selectedRoot && fs.existsSync(path.join(absolute, '.git'))) { skipped.nestedRepositories++; stop('Nested repositories require explicit source-root selection'); return; }
    const directory = fs.opendirSync(absolute);
    const children = [];
    try {
      let entry;
      while ((entry = directory.readSync())) {
        entries++;
        if (entries > limits.maxEntries) { stop('Source inventory entry limit reached'); break; }
        if (expired()) break;
        if (entry.isSymbolicLink()) { skipped.linked++; continue; }
        const child = normalized ? normalized + '/' + entry.name : entry.name;
        if (policy.reason(child, entry.isDirectory())) { skipped.excluded++; continue; }
        children.push(child);
      }
    } finally { directory.closeSync(); }
    const sorted = children.sort();
    for (const [index, child] of sorted.entries()) {
      if (expired()) break;
      try { visit(child, depth + 1); }
      catch { skipped.unreadable++; stop('Selected source became unreadable or unsafe'); }
      if (files.size >= limits.maxFiles && index < sorted.length - 1) { stop('Source inventory file limit reached'); break; }
    }
  };
  for (const relative of [...new Set(selected)].sort()) {
    assert(typeof relative === 'string' && relative.length, 'Invalid source root');
    const raw = slash(relative).replace(/\/$/, '') || '.';
    safePath(root, raw, { allowRoot: true });
    const normalized = path.posix.normalize(raw);
    assert(normalized === '.' || !policy.reason(normalized, true), 'Source root is protected, generated or excluded');
    if (!fs.existsSync(safePath(root, normalized, { allowRoot: true }))) { skipped.unreadable++; stop('Selected source root is missing'); continue; }
    visit(normalized, 0, true);
  }
  if (skipped.large) stop('Oversized source files require explicit inspection');
  return { files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)), complete, reasons: [...reasons], skipped, entries, limits, policyFingerprint: policy.fingerprint };
}

export function readSource(root, relative, maximum = 4194304) {
  const descriptor = fs.openSync(safePath(root, relative, { allowMissing: false }), 'r');
  try {
    const before = fs.fstatSync(descriptor);
    assert(before.isFile() && before.nlink === 1 && before.size <= maximum, `Source is not a bounded ordinary file: ${relative}`);
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(descriptor, bytes, offset, Math.min(bytes.length - offset, 65536), offset);
      assert(count > 0, 'Source changed during inspection'); offset += count;
    }
    const after = fs.fstatSync(descriptor);
    assert(before.size === after.size && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, 'Source changed during inspection');
    return bytes;
  } finally { fs.closeSync(descriptor); }
}

export function ancestorMetadata(root, paths, config = loadConfig(root)) {
  const policy = sourcePolicy(root, config);
  const names = [...new Set([...policy.manifests, ...resolutionFiles, 'AGENTS.md', 'AGENTS.override.md'])];
  assert(names.length <= 100 && names.every(name => !/[\\/]/.test(name)), 'Manifest detection requires bounded literal filenames');
  const directories = new Set(['.']);
  for (const selected of paths) {
    const raw = slash(selected).replace(/\/$/, '') || '.';
    const absolute = safePath(root, raw, { allowRoot: true });
    const relative = path.posix.normalize(raw);
    let directory = fs.existsSync(absolute) && fs.lstatSync(absolute).isDirectory() ? relative : path.posix.dirname(relative);
    while (directory !== '.') { directories.add(directory); directory = path.posix.dirname(directory); }
  }
  const files = [];
  let probes = 0, complete = true;
  const started = Date.now();
  for (const directory of [...directories].sort()) for (const name of names.sort()) {
    if (++probes > 5000 || Date.now() - started > 2000) return { files, complete: false, probes };
    const relative = directory === '.' ? name : directory + '/' + name;
    if (policy.reason(relative)) continue;
    try {
      const absolute = safePath(root, relative);
      if (!fs.existsSync(absolute)) continue;
      const info = fs.lstatSync(absolute);
      if (!info.isFile() || info.nlink !== 1) continue;
      if (info.size > 4194304) { complete = false; continue; }
      files.push({ path: relative, bytes: info.size });
    } catch { complete = false; }
  }
  return { files, complete, probes };
}

function moduleId(relative) {
  if (relative === '.') return 'root';
  const cleaned = relative.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'module';
  return cleaned.length <= 60 ? cleaned : cleaned.slice(0, 51) + '-' + digest(relative).slice(0, 8);
}

function manifestMetadata(root, relative, warnings) {
  const name = path.posix.basename(relative);
  const result = { name: null, language: manifestLanguages.get(name) ?? (/\.(?:csproj|fsproj|vbproj)$/.test(name) ? 'dotnet' : 'generic'), scripts: {}, keywords: [] };
  try {
    const body = readSource(root, relative, 262144).toString('utf8');
    result.sha256 = digest(body);
    if (name === 'package.json' || name === 'composer.json') {
      const value = JSON.parse(body);
      assert(value && typeof value === 'object' && !Array.isArray(value), 'Manifest must be an object');
      if (typeof value.name === 'string') result.name = value.name.slice(0, 200);
      if (name === 'package.json') {
        const scripts = value.scripts && typeof value.scripts === 'object' && !Array.isArray(value.scripts) ? value.scripts : {};
        const entries = Object.entries(scripts);
        if (entries.length > 200) { warnings.push(`Script inventory exceeds 200 entries in ${relative}`); result.invalid = true; }
        for (const [script, command] of entries.slice(0, 200)) if (/^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,80}$/.test(script) && typeof command === 'string') result.scripts[script] = command;
        if (Array.isArray(value.keywords)) result.keywords.push(...value.keywords.filter(item => typeof item === 'string').slice(0, 20).map(item => item.slice(0, 80)));
        const names = Object.keys({ ...value.dependencies, ...value.devDependencies });
        result.keywords.push(...names.filter(item => /^(?:react|next|vue|svelte|typescript|vite|express|fastify|angular|@angular\/core)$/.test(item)));
        if (names.includes('typescript')) result.language = 'typescript';
      }
    } else if (name === 'go.mod') result.name = /^module\s+([^\s]+)/m.exec(body)?.[1] ?? null;
    else if (name === 'Cargo.toml' || name === 'pyproject.toml') result.name = /^name\s*=\s*["']([^"']+)["']/m.exec(body)?.[1] ?? null;
  } catch { warnings.push(`Manifest metadata is invalid, oversized or unreadable: ${relative}`); result.invalid = true; }
  return result;
}

export function discover(root, options = {}) {
  const config = options.config ?? loadConfig(root);
  const listing = inventory(root, { ...options, config });
  const policy = sourcePolicy(root, config);
  const ancestors = ancestorMetadata(root, options.paths ?? (config.source.roots?.length ? config.source.roots : ['.']), config);
  const allFiles = [...new Map([...listing.files, ...ancestors.files].map(file => [file.path, file])).values()].sort((a, b) => a.path.localeCompare(b.path));
  const files = allFiles.map(file => file.path);
  const instructions = files.filter(file => instructionName(path.posix.basename(file)));
  const manifestFiles = files.filter(file => policy.manifests.has(path.posix.basename(file)) || /\.(?:csproj|fsproj|vbproj)$/.test(file));
  const warnings = [...listing.reasons];
  if (!ancestors.complete) warnings.push('Ancestor metadata inventory is incomplete; inspect applicable manifests and instructions explicitly.');
  const modules = new Map();
  const ids = new Set();
  const commands = {};
  const metadata = [];
  const metadataStarted = Date.now();
  let metadataBytes = 0, metadataComplete = true, commandCount = 0;
  const sizes = new Map(allFiles.map(file => [file.path, file.bytes]));
  for (const file of manifestFiles) {
    if (metadata.length >= 500 || metadataBytes + sizes.get(file) > 8388608 || Date.now() - metadataStarted > 5000) {
      metadataComplete = false; warnings.push('Manifest metadata file, byte or time limit reached; select narrower source roots.'); break;
    }
    metadataBytes += sizes.get(file);
    const directory = path.posix.dirname(file);
    const parsed = manifestMetadata(root, file, warnings);
    metadata.push([file, parsed.invalid ? null : parsed.sha256 ?? null]);
    let module = modules.get(directory);
    if (!module) {
      let id = moduleId(directory);
      if (ids.has(id)) id = id.slice(0, 51) + '-' + digest(directory).slice(0, 8);
      ids.add(id);
      module = { id, path: directory, language: parsed.language, manifests: [], instructions: [], keywords: directory === '.' ? [] : directory.split('/'), observed: true };
      modules.set(directory, module);
    }
    module.manifests.push(file);
    if (module.language !== parsed.language && !module.language.split('+').includes(parsed.language)) module.language += '+' + parsed.language;
    module.keywords.push(...parsed.keywords, ...(parsed.name ? [parsed.name] : []));
    if (parsed.name && directory === '.') module.name = parsed.name;
    for (const script of Object.keys(parsed.scripts)) {
      if (commandCount >= 1000) { metadataComplete = false; if (!warnings.includes('Command declaration limit reached; review additional commands explicitly.')) warnings.push('Command declaration limit reached; review additional commands explicitly.'); break; }
      const baseId = (directory === '.' ? script : `${module.id}:${script}`).toLowerCase();
      let commandId = baseId.length <= 100 ? baseId : baseId.slice(0, 91) + '-' + digest(baseId).slice(0, 8);
      if (Object.hasOwn(commands, commandId)) {
        const prefix = commandId.slice(0, 80);
        const suffix = digest(JSON.stringify([directory, script])).slice(0, 12);
        commandId = prefix + '-' + suffix;
        for (let duplicate = 2; Object.hasOwn(commands, commandId); duplicate++) commandId = prefix + '-' + suffix + '-' + duplicate;
      }
      commands[commandId] = { executable: 'npm', args: ['run', script], cwd: directory, heavy: /^(?:build|test(?::|$)|check(?::|$)|typecheck|lint)/i.test(script), inputs: [file], observed: true, verified: false };
      commandCount++;
    }
  }
  if (!modules.size) modules.set('.', { id: 'root', path: '.', language: files.some(file => !file.endsWith('.md')) ? 'generic' : 'documentation', manifests: [], instructions: [], keywords: [], observed: false });
  for (const module of modules.values()) {
    module.instructions = instructions.filter(file => {
      const directory = path.posix.dirname(file);
      return directory === '.' || module.path === directory || module.path.startsWith(directory + '/');
    });
    module.keywords = [...new Set([...module.keywords, ...module.language.split('+')])].slice(0, 60);
  }
  if (warnings.length > 100) warnings.splice(100, warnings.length - 100, 'Additional manifest warnings omitted');
  return {
    schemaVersion: 1,
    project: { name: modules.get('.')?.name ?? path.basename(path.resolve(root)) },
    modules: [...modules.values()].sort((a, b) => a.path.localeCompare(b.path)),
    commands,
    instructions,
    sources: files,
    coverage: { complete: listing.complete && ancestors.complete && metadataComplete && !metadata.some(([, hash]) => hash === null), sourceFiles: files.length, manifests: manifestFiles.length, inspectedManifests: metadata.length, metadataBytes, inspectedEntries: listing.entries, ancestorMetadataProbes: ancestors.probes, skipped: listing.skipped, limits: { ...listing.limits, maxManifests: 500, maxManifestBytes: 8388608, maxCommands: 1000 }, policyFingerprint: listing.policyFingerprint, metadataFingerprint: digest(JSON.stringify(metadata)), sourceBodiesRead: false, commandsExecuted: false, note: 'Metadata and path inventory only; commands are observed declarations, not successful checks.' },
    warnings
  };
}
