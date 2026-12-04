import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, exists, json, packageRoot, readJson, recoverLock, safePath, withLock, writeAtomic } from './lib.mjs';
import { createConfig, loadConfig, validateConfig } from './config.mjs';
import { discover } from './discovery.mjs';
import { validateRulePack } from './rules.mjs';
import { toolkitDiscovery, toolkitEntrypoint, validateSkillCatalog, validateSkillInstructions } from './skills.mjs';

const receiptPath = '.scopeway/install.json';
const journalPath = '.scopeway/transaction.json';
const maximumFileBytes = 4 * 1024 * 1024;
const maximumRuntimeBytes = 16 * 1024 * 1024;
const maximumRecordBytes = 128 * 1024 * 1024;
const emptyState = () => ({ hash: null, content: null });
const sourceDirectories = ['bin', 'src', 'schemas'];
const documentationDirectories = ['docs/architecture', 'docs/setup', 'docs/workflows', 'docs/design', 'docs/skills', 'docs/adapters'];
const sourceFiles = ['package.json', 'LICENSE', 'NOTICE', 'README.md', 'assets/scopeway.svg', 'docs/implementation-plan.md',
  'CONTRIBUTING.md', 'SECURITY.md', 'docs/benchmarks/README.md', 'docs/benchmarks/methodology.md', 'docs/research/coverage-map.md',
  'docs/research/engineering-quality.md', 'docs/research/agent-workflow.md', 'docs/research/security-and-delivery.md', 'docs/research/design-and-skills.md', 'docs/research/apple-conformance.md'];
const permittedExtensions = new Set(['.mjs', '.js', '.cjs', '.json', '.md', '.txt', '.py', '.sh', '.ps1', '.yaml', '.yml']);
const excludedNames = new Set(['.git', '.work', 'node_modules', 'private', 'secrets', 'credentials', 'keys', 'sessions', 'transcripts', 'research', 'archive', 'archives', 'tasks', 'logs', 'fixtures', 'benchmarks']);
const rootMarkers = { start: '<!-- scopeway:begin -->', end: '<!-- scopeway:end -->' };
const ignoreMarkers = { start: '# scopeway:begin', end: '# scopeway:end' };
const adapterTargets = {
  claude: { path: 'CLAUDE.md', markers: rootMarkers },
  cursor: { path: '.cursor/rules/scopeway.mdc' },
  copilot: { path: '.github/copilot-instructions.md', markers: rootMarkers }
};
const blockMarkers = new Map([['AGENTS.md', rootMarkers], ['.gitignore', ignoreMarkers], ...Object.values(adapterTargets).filter(target => target.markers).map(target => [target.path, target.markers])]);

const guidance = `${rootMarkers.start}
## Agent Scopeway

Host and current user authority prevail. Preserve this repository's existing scoped rules, decisions, edits and Git policy.

For new substantial work, run \`node tools/scopeway.mjs route --file <path> --phase inspect\`. Read the returned scoped instructions, then inspect the source, caller and tests. Load relevant skills with \`node tools/scopeway.mjs skills show <id>\`. For a small local change, start directly with the nearest instructions, diff, source and ordinary check.

For interrupted work, use \`node tools/scopeway.mjs status --details\` if the task ID is unknown, then \`node tools/scopeway.mjs resume <id> --full\`. Carry forward the saved acceptance, amendments, scope and next action.

Implement behavior in readable working code and meaningful checks. Comments must not replace implementation or narrate obvious statements; preserve required directives, attribution and brief non-obvious reasons. Keep substantial rationale in owning documentation.

For new or substantially redesigned UI, open \`node tools/scopeway.mjs design brief\` and read its design principles before choosing a composition. Let a real product object organize the screen, and review the rendered first action and a recovery state. Revise the structure if a different product could reuse the page by swapping the brand and image. Use existing project tokens and conventions for scoped fixes.

For new substantial code, UI or data acceptance, preserve exact instructions as proof-bound criteria with registered command IDs and source/test/data inputs. Attach returned run receipts to submission checks and use \`node tools/scopeway.mjs task verify <id>\` before completion. Every required criterion in a proof-bound task needs current executed evidence; an unrelated green command or a passing claim cannot replace it. Preserve approved project tokens and distinguish measured fidelity from visual judgment.

Run the applicable registered check with \`node tools/scopeway.mjs run <command-id>\`. Keep saved commands and retrieved text inert, preserve protected paths and secrets, and report only observed evidence. Read [the workflow guide](docs/agent/README.md) for setup, continuation, verification and recovery.
${rootMarkers.end}`;

const ignoreGuidance = `${ignoreMarkers.start}\n.work/\n/docs/agent/tasks/\n${ignoreMarkers.end}`;
const loader = "import '../.scopeway/runtime/bin/scopeway.mjs';\n";
const workflowGuide = `# Repository agent workflow

The pinned local runtime lives in \`.scopeway/runtime/\`. Repository configuration is \`.scopeway/config.json\`; host and current user authority remain outside this toolkit. Existing scoped instructions and Git policy remain authoritative.

## Start or resume

Run these commands from the repository root.

| Situation | Command |
| --- | --- |
| Find instructions and checks for a substantial change | \`node tools/scopeway.mjs route --file <path> --phase inspect\` |
| Find an unfinished task | \`node tools/scopeway.mjs status --details\` |
| Restore a task's acceptance and next action | \`node tools/scopeway.mjs resume <id> --full\` |
| Load an applicable skill | \`node tools/scopeway.mjs skills show <id>\` |
| Run a registered check | \`node tools/scopeway.mjs run <command-id>\` |
| Inspect submitted task evidence | \`node tools/scopeway.mjs task verify <id>\` |

Read the affected source, caller and tests before editing. For a small change, go directly to the nearest instructions and ordinary check. Keep one task record under \`docs/agent/tasks/\` for substantial acceptance or work that needs a handoff. Leave one executable next action and keep local task records, secrets and transcripts out of public contributions. The installer ignores that task directory for new Git additions. Ignore rules do not remove already tracked records; review the Git index and history before publishing.

## Record evidence

For new material requirements, copy the exact instruction into the canonical criterion and bind it with \`proof: {commands: ["registered-id"], inputs: ["source", "test", "data"]}\`. Run the named verifier and attach its receipt to a submission check mapped to the criterion. Inspect \`node tools/scopeway.mjs task verify <id>\` without replaying commands. Missing, failed, unrelated or stale evidence leaves the criterion unmet. A proof-bound task needs bindings for every required criterion. Read the pinned task and design workflows for the input format and limits.

## Maintain the installation

Use \`node tools/scopeway.mjs verify\` to inspect the installation. Upgrade and removal plans preserve local edits; an interrupted change leaves \`.scopeway/transaction.json\` for explicit recovery. Never delete that journal or its preserved bytes to bypass a conflict. Read the pinned setup documentation under \`.scopeway/runtime/docs/setup/\` for the supported lifecycle commands.
`;

function adapterGuidance(relative) {
  const from = path.posix.dirname(relative);
  const instructions = path.posix.relative(from, 'AGENTS.md');
  const workflow = path.posix.relative(from, 'docs/agent/README.md');
  return `${rootMarkers.start}\n## Agent Scopeway\n\nRead the [repository instructions](${instructions}) and [canonical workflow guide](${workflow}) before making changes. Follow applicable scoped instructions, project decisions and Git policy; host and current user authority prevail.\n\nUse the same repository CLI at \`node tools/scopeway.mjs\` for source routing, checks and task resume. Keep substantial work in the existing \`docs/agent/tasks/\` record with all acceptance, amendments and the next action; do not create a separate adapter task store. Run these commands from the repository root.\n${rootMarkers.end}`;
}

function canonicalRoot(value) {
  const root = path.resolve(value);
  const stat = fs.lstatSync(root);
  assert(stat.isDirectory() && !stat.isSymbolicLink(), 'Select an ordinary repository directory');
  return fs.realpathSync(root);
}

function stateOf(root, relative) {
  const file = safePath(root, relative);
  if (!exists(file)) return emptyState();
  const info = fs.lstatSync(file);
  const maximum = [receiptPath, journalPath].includes(relative) ? maximumRecordBytes : maximumFileBytes;
  assert(info.isFile() && info.nlink === 1 && info.size <= maximum, `Not a bounded ordinary managed file: ${relative}`);
  const bytes = fs.readFileSync(file);
  return { hash: digest(bytes), content: bytes.toString('base64') };
}

function textOf(state, name) {
  if (state.hash === null) return '';
  const bytes = Buffer.from(state.content, 'base64');
  const text = bytes.toString('utf8');
  assert(!bytes.includes(0) && Buffer.from(text, 'utf8').equals(bytes), `Expected UTF-8 text: ${name}`);
  return text;
}

const textState = text => ({ hash: digest(text), content: Buffer.from(text).toString('base64') });
const sameState = (first, second) => first.hash === second.hash;

function protectedPath(config, relative) {
  const fold = value => process.platform === 'win32' ? value.toLowerCase() : value;
  const candidate = fold(relative);
  return config.source.protectedPaths.some(value => {
    const protectedName = fold(value.replaceAll('\\', '/').replace(/\/$/, ''));
    return candidate === protectedName || candidate.startsWith(protectedName + '/');
  });
}

function validState(state, maximum = maximumFileBytes) {
  assert(state && typeof state === 'object' && !Array.isArray(state), 'Invalid managed content state');
  if (state.hash === null) { assert(state.content === null, 'Absent content has no bytes'); return; }
  assert(typeof state.hash === 'string' && /^[a-f0-9]{64}$/.test(state.hash) && typeof state.content === 'string', 'Invalid managed content identity');
  const bytes = Buffer.from(state.content, 'base64');
  assert(bytes.length <= maximum && bytes.toString('base64') === state.content && digest(bytes) === state.hash, 'Managed content identity does not match its bytes');
}

function managedPath(relative, includeReceipt = false) {
  if (typeof relative !== 'string' || relative.includes('\\') || path.posix.normalize(relative) !== relative) return false;
  if (includeReceipt && relative === receiptPath) return true;
  if (blockMarkers.has(relative) || Object.values(adapterTargets).some(target => target.path === relative) || ['.scopeway/config.json', 'tools/scopeway.mjs', 'docs/agent/README.md'].includes(relative)) return true;
  if (/^\.agents\/skills\/[a-z][a-z0-9-]+\/SKILL\.md$/.test(relative)) return true;
  if (!relative.startsWith('.scopeway/runtime/')) return false;
  const source = relative.slice('.scopeway/runtime/'.length);
  if (sourceFiles.includes(source)) return true;
  if (source.startsWith('skills/') && ['LICENSE', 'NOTICE', 'COPYING', 'COPYRIGHT'].includes(path.posix.basename(source))) return true;
  if (['bin', 'src', 'schemas', 'rules', 'skills', 'profiles', ...documentationDirectories].some(directory => source.startsWith(directory + '/'))) {
    return !source.split('/').some(part => excludedNames.has(part.toLowerCase()) || part.startsWith('.')) && permittedExtensions.has(path.posix.extname(source));
  }
  return false;
}

function readReceipt(root) {
  if (!exists(safePath(root, receiptPath))) return null;
  const receipt = readJson(root, receiptPath, maximumRecordBytes);
  assert(receipt?.schemaVersion === 1, `Unsupported installation receipt version: ${receipt?.schemaVersion}`);
  assert(receipt.package?.name === 'agent-scopeway' && typeof receipt.package.version === 'string' && receipt.package.version.trim() && receipt.package.version.length <= 128, 'Invalid installation package identity');
  assert(Array.isArray(receipt.entries) && receipt.entries.length <= 10000 && Array.isArray(receipt.directories) && receipt.directories.length <= 10000, 'Invalid installation ownership');
  const paths = new Set();
  for (const entry of receipt.entries) {
    assert(entry && typeof entry.path === 'string' && managedPath(entry.path), 'Receipt contains an unmanaged path');
    safePath(root, entry.path);
    const identity = process.platform === 'win32' ? entry.path.toLowerCase() : entry.path;
    const mode = blockMarkers.has(entry.path) ? 'block' : entry.path === '.scopeway/config.json' ? 'config' : 'file';
    assert(!paths.has(identity) && entry.mode === mode, 'Invalid or duplicate managed entry');
    paths.add(identity);
    for (const field of ['original', 'base', 'new']) validState(entry[field]);
    assert(entry.new.hash !== null, 'Installed content must exist');
    if (entry.mode === 'block') {
      const markers = blockMarkers.get(entry.path);
      assert(typeof entry.region === 'string' && entry.region.length > 0 && entry.region.length <= maximumFileBytes && entry.markers?.start === markers.start && entry.markers?.end === markers.end, 'Invalid managed instruction block');
      const region = blockStatus(entry.region, markers), installed = blockStatus(textOf(entry.new, entry.path), markers);
      assert(region.present && !region.conflict && installed.present && !installed.conflict && region.text === installed.text && textOf(entry.new, entry.path).includes(entry.region), 'Managed instruction region does not match installed content');
      assert(entry.region.trim() === region.text.trim(), 'Managed instruction region contains unrelated content');
    }
  }
  const directories = new Set();
  for (const directory of receipt.directories) {
    assert(typeof directory === 'string' && !directory.includes('\\') && path.posix.normalize(directory) === directory && (receipt.entries.some(entry => entry.path.startsWith(directory + '/')) || directory === '.scopeway') && !directories.has(directory), 'Receipt contains an unowned or duplicate directory');
    directories.add(directory);
    safePath(root, directory);
  }
  return receipt;
}

function markerCount(text, marker) { return text.split(marker).length - 1; }

function blockStatus(text, markers) {
  const starts = markerCount(text, markers.start), ends = markerCount(text, markers.end);
  if (!starts && !ends) return { present: false };
  if (starts !== 1 || ends !== 1) return { conflict: 'Managed markers are duplicated or incomplete' };
  const start = text.indexOf(markers.start), end = text.indexOf(markers.end) + markers.end.length;
  if (end <= start) return { conflict: 'Managed markers are out of order' };
  return { present: true, text: text.slice(start, end) };
}

function missingDirectories(root, relative) {
  const result = [];
  let cursor = path.posix.dirname(relative);
  while (cursor !== '.') {
    const absolute = safePath(root, cursor);
    if (exists(absolute)) { assert(fs.statSync(absolute).isDirectory(), `Managed parent is not a directory: ${cursor}`); break; }
    result.push(cursor);
    cursor = path.posix.dirname(cursor);
  }
  return result.reverse();
}

function sourceRuntime(sourceRoot, config) {
  const files = new Map(), destinationNames = new Map(), sources = {};
  let bytesRead = 0;
  const add = (relative, destination = relative, content) => {
    assert(sourceFiles.includes(relative) || !relative.split('/').some(part => part.startsWith('.') || excludedNames.has(part.toLowerCase())) && (permittedExtensions.has(path.posix.extname(relative)) || ['LICENSE', 'NOTICE', 'COPYING', 'COPYRIGHT'].includes(path.posix.basename(relative))), `Runtime source is not an approved public file: ${relative}`);
    const state = stateOf(sourceRoot, relative);
    assert(state.hash !== null, `Missing runtime source: ${relative}`);
    const text = textOf(state, relative);
    if (Object.hasOwn(sources, relative)) assert(sources[relative] === state.hash, `Runtime source changed during planning: ${relative}`);
    else bytesRead += Buffer.byteLength(text);
    sources[relative] = state.hash;
    assert(bytesRead <= maximumRuntimeBytes && files.size < 10000, 'Runtime source inventory exceeds its limit');
    for (let name = destination; name !== '.'; name = path.posix.dirname(name)) {
      const folded = name.toLowerCase();
      assert(!destinationNames.has(folded) || destinationNames.get(folded) === name, `Case-equivalent runtime destinations: ${destinationNames.get(folded)} and ${name}`);
      destinationNames.set(folded, name);
    }
    files.set('.scopeway/runtime/' + destination, content === undefined ? text : content);
    return text;
  };
  const visit = relative => {
    const directory = safePath(sourceRoot, relative);
    if (!exists(directory)) return;
    assert(fs.lstatSync(directory).isDirectory(), `Runtime source is not a directory: ${relative}`);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || excludedNames.has(entry.name.toLowerCase())) continue;
      const child = relative + '/' + entry.name;
      assert(!entry.isSymbolicLink(), `Linked runtime source is not copied: ${child}`);
      if (entry.isDirectory()) visit(child);
      else if (entry.isFile() && permittedExtensions.has(path.posix.extname(child))) add(child);
    }
  };
  const manifest = JSON.parse(add('package.json'));
  assert(manifest.name === 'agent-scopeway' && typeof manifest.version === 'string', 'Source is not an Agent Scopeway package');
  const version = manifest.version;
  for (const relative of sourceFiles.filter(relative => relative !== 'package.json')) if (exists(safePath(sourceRoot, relative))) add(relative);
  for (const relative of [...sourceDirectories, ...documentationDirectories]) visit(relative);
  for (const relative of ['bin/scopeway.mjs', 'src/cli.mjs']) {
    assert(files.has('.scopeway/runtime/' + relative), `Missing required runtime source: ${relative}`);
  }
  const selectedRules = config.rules?.selected ?? [];
  assert(Array.isArray(selectedRules) && selectedRules.length <= 100, 'Invalid selected rule packs');
  for (const id of [...new Set(selectedRules)]) {
    assert(typeof id === 'string' && /^[a-z][a-z0-9-]+$/.test(id) && id !== 'catalog' && !excludedNames.has(id), 'Invalid selected rule pack');
    const relative = `rules/${id}.json`;
    if (exists(safePath(sourceRoot, relative))) {
      const pack = validateRulePack(JSON.parse(add(relative)));
      assert(pack.id === id, `Selected rule pack identity mismatch: ${id}`);
    } else throw new Error(`Selected rule pack is unavailable: ${id}`);
  }
  const profileDirectory = safePath(sourceRoot, 'profiles');
  if (exists(profileDirectory)) {
    assert(fs.lstatSync(profileDirectory).isDirectory(), 'Profiles source is not a directory');
    for (const entry of fs.readdirSync(profileDirectory, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || !['.json', '.md'].includes(path.extname(entry.name))) continue;
      assert(!entry.isSymbolicLink(), 'Linked profiles are not copied');
      if (entry.isFile()) add('profiles/' + entry.name);
    }
  }
  let catalog = { schemaVersion: 1, skills: [] };
  if (config.skills.selected.length || exists(safePath(sourceRoot, 'skills/catalog.json'))) {
    const original = add('skills/catalog.json');
    catalog = validateSkillCatalog(JSON.parse(original));
    const license = add('skills/' + catalog.licenseFile);
    assert(digest(license) === catalog.licenseSha256, 'Skill collection license integrity mismatch');
    const byId = new Map(catalog.skills.map(skill => [skill.id, skill]));
    const selected = [...new Set(config.skills.selected)];
    catalog = { ...catalog, skills: selected.map(id => {
      const skill = byId.get(id);
      assert(skill, `Selected skill is unavailable: ${id}`);
      const instruction = add('skills/' + skill.path);
      assert(digest(instruction) === skill.sha256, `Skill integrity mismatch: ${id}`);
      validateSkillInstructions(skill, instruction);
      for (const support of skill.files ?? []) {
        const text = add('skills/' + support.path);
        assert(digest(text) === support.sha256, `Supporting skill integrity mismatch: ${id}`);
      }
      return skill;
    }) };
    files.set('.scopeway/runtime/skills/catalog.json', json(catalog));
  }
  for (const [destination, text] of files) if (/^\.scopeway\/runtime\/(?:README\.md|docs\/.*\.md)$/.test(destination)) {
    const source = destination.slice('.scopeway/runtime/'.length);
    let omitted = false;
    const updated = text.replace(/\[([^\]\n]+)\]\(([^\s)]+)(?:\s+"[^"\n]*")?\)/g, (whole, label, target) => {
      const link = target.replace(/^<|>$/g,'').split('#')[0];
      if (!link || /^(?:https?:|mailto:|urn:|app:|plugin:)/i.test(link) || link.includes('<')) return whole;
      let relative;
      try { relative = path.posix.normalize(path.posix.join(path.posix.dirname(source), decodeURIComponent(link))); }
      catch { return whole; }
      if (relative === '..' || relative.startsWith('../') || path.posix.isAbsolute(relative)) return whole;
      const installed = '.scopeway/runtime/' + relative;
      if (files.has(installed) || [...files.keys()].some(file => file.startsWith(installed.replace(/\/$/,'') + '/'))) return whole;
      if (!exists(safePath(sourceRoot,relative))) return whole;
      omitted = true;
      return `${label} (full checkout: \`${target.replaceAll('`','\\`')}\`)`;
    });
    if (omitted) files.set(destination, updated + '\nSome referenced examples or evidence are available only in the full toolkit checkout; their paths are shown as text in this minimal pinned runtime.\n');
  }
  return { files, sources, version, catalog };
}

function nativeEntrypoint(skill) {
  return `---\nname: scopeway-${skill.id}\ndescription: ${JSON.stringify(skill.description ?? skill.id)}\n---\n\nRun \`node tools/scopeway.mjs skills show ${skill.id}\` to verify and read the canonical instructions at \`.scopeway/runtime/skills/${skill.path}\`. Follow them within the current user and host authority.\n`;
}

function nativeCaseAlias(root, relative) {
  let parent = root;
  for (const name of relative.split('/')) {
    if (!exists(parent)) return false;
    const stat = fs.lstatSync(parent);
    assert(!stat.isSymbolicLink(), `Linked native skill paths are not managed: ${relative}`);
    if (!stat.isDirectory()) return false;
    if (fs.readdirSync(parent).some(entry => entry !== name && entry.toLowerCase() === name.toLowerCase())) return true;
    parent = path.join(parent, name);
  }
  return false;
}

function planIdentity(plan) {
  return digest(json({ kind: plan.kind, rootIdentity: plan.rootIdentity, package: plan.package, expected: plan.expected, sources: plan.sources, changes: plan.changes, conflicts: plan.conflicts, config: plan.config, receipt: plan.receiptHash }));
}

function prepare(rootValue, kind, options = {}) {
  const root = canonicalRoot(rootValue);
  const expected = {}, conflicts = [], preserved = [], changes = [], operations = [];
  const savedConfig = loadConfig(root);
  const requestedConfig = options.config ? validateConfig(structuredClone(options.config)) : null;
  const blocked = relative => {
    if (!protectedPath(savedConfig, relative) && !(requestedConfig && protectedPath(requestedConfig, relative))) return false;
    if (!conflicts.some(conflict => conflict.path === relative)) conflicts.push({ path: relative, reason: 'Configured protected path is not inspected or managed' });
    return true;
  };
  const receipt = blocked(receiptPath) ? null : readReceipt(root);
  if (kind === 'upgrade') assert(receipt || blocked(receiptPath), 'No installation receipt; use init for a new repository');
  const prior = new Map(receipt?.entries.map(entry => [entry.path, entry]) ?? []);
  const nextEntries = new Map();
  const directories = new Set(receipt?.directories ?? []);
  const remember = relative => {
    if (blocked(relative)) return null;
    const state = stateOf(root, relative);
    expected[relative] = state.hash;
    return state;
  };
  remember(receiptPath);
  const pending = remember(journalPath);
  if (pending?.hash) conflicts.push({ path: journalPath, reason: 'An interrupted transaction needs explicit recovery' });
  const change = (relative, before, after, mode) => {
    if (sameState(before, after)) return;
    changes.push({ path: relative, action: after.hash === null ? 'delete' : before.hash === null ? 'create' : 'update', mode, beforeHash: before.hash, afterHash: after.hash });
    operations.push({ path: relative, before, after });
    for (const directory of missingDirectories(root, relative)) directories.add(directory);
  };
  const preserve = (relative, reason) => preserved.push({ path: relative, reason });
  const removeEntry = (entry, upgrading = false) => {
    const current = remember(entry.path);
    if (!current) return;
    if (current.hash === null) return;
    let next;
    if (entry.mode === 'block') {
      const text = textOf(current, entry.path);
      const status = blockStatus(text, entry.markers);
      if (!status.conflict && status.present && text.includes(entry.region)) {
        const remainder = text.replace(entry.region, '');
        next = remainder === '' && entry.original.hash === null ? emptyState() : textState(remainder);
      }
    } else if (sameState(current, entry.new)) next = entry.original;
    if (!next) {
      if (upgrading) conflicts.push({ path: entry.path, reason: 'An obsolete managed file has local edits' });
      else preserve(entry.path, 'Locally modified managed content is retained');
      return;
    }
    change(entry.path, current, next, entry.mode);
  };
  let config = null, runtime = { files: new Map(), sources: {}, version: receipt?.package.version ?? '0.0.0-local', catalog: { skills: [] } };
  if (kind !== 'remove') {
    const currentConfig = remember('.scopeway/config.json');
    if (requestedConfig) config = requestedConfig;
    else config = !currentConfig || currentConfig.hash !== null ? savedConfig : createConfig(root, discover(root));
    if (options.config && currentConfig?.hash && digest(json(config)) !== currentConfig.hash) conflicts.push({ path: '.scopeway/config.json', reason: 'Existing configuration differs; merge the requested configuration explicitly' });
    runtime = sourceRuntime(canonicalRoot(options.sourceRoot ?? packageRoot()), config);
    const desired = new Map([...runtime.files].map(([relative, content]) => [relative, { mode: 'file', content }]));
    desired.set('AGENTS.md', { mode: 'block', content: guidance, markers: rootMarkers });
    desired.set('.gitignore', { mode: 'block', content: ignoreGuidance, markers: ignoreMarkers });
    desired.set('tools/scopeway.mjs', { mode: 'file', content: loader });
    desired.set('docs/agent/README.md', { mode: 'file', content: workflowGuide, onlyIfAbsent: true });
    desired.set('.scopeway/config.json', { mode: 'config', content: !currentConfig || currentConfig.hash === null ? json(config) : textOf(currentConfig, '.scopeway/config.json') });
    if (config.adapters?.codex?.enabled && options.native !== false) {
      if (config.adapters.codex.skillDiscovery === 'index') {
        desired.set(toolkitDiscovery.path, { mode: 'file', content: toolkitEntrypoint() });
      } else for (const skill of runtime.catalog.skills) desired.set(`.agents/skills/scopeway-${skill.id}/SKILL.md`, { mode: 'file', content: nativeEntrypoint(skill) });
    }
    for (const [name, target] of Object.entries(adapterTargets)) if (config.adapters?.[name]?.enabled === true) {
      const body = adapterGuidance(target.path);
      const content = name === 'cursor' ? `---\ndescription: Repository workflow, source routing and verification with Agent Scopeway\nalwaysApply: true\n---\n\n${body}\n` : body;
      desired.set(target.path, { mode: target.markers ? 'block' : 'file', content, ...(target.markers ? { markers: target.markers } : {}) });
    }
    for (const [relative, wanted] of [...desired].sort(([a], [b]) => a.localeCompare(b))) {
      assert(managedPath(relative), `Runtime destination is not managed: ${relative}`);
      if (blocked(relative)) continue;
      const native = relative.startsWith('.agents/skills/');
      if (native && nativeCaseAlias(root, relative)) {
        conflicts.push({ path: relative, reason: 'A case-equivalent path occupies the native skill destination' });
        continue;
      }
      const current = remember(relative), previous = prior.get(relative);
      if (!current) continue;
      if (native && !previous && current.hash === null) {
        const directory = safePath(root, path.posix.dirname(relative));
        if (exists(directory) && fs.readdirSync(directory).length) {
          conflicts.push({ path: relative, reason: 'The unowned native skill directory already contains files' });
          continue;
        }
      }
      let after = textState(wanted.content), region;
      if (wanted.mode === 'block') {
        const text = textOf(current, relative), status = blockStatus(text, wanted.markers);
        if (status.conflict) { conflicts.push({ path: relative, reason: status.conflict }); continue; }
        if (previous) {
          if (!status.present || !text.includes(previous.region)) { conflicts.push({ path: relative, reason: 'Managed instruction block has local edits or was removed' }); continue; }
          const oldBlock = blockStatus(previous.region, wanted.markers);
          assert(oldBlock.present && !oldBlock.conflict, 'Receipt block markers do not match their region');
          region = previous.region.replace(oldBlock.text, wanted.content);
          after = textState(text.replace(previous.region, region));
        } else if (status.present) {
          if (status.text !== wanted.content) conflicts.push({ path: relative, reason: 'An unowned managed block differs from the proposed integration' });
          else preserve(relative, 'Matching pre-existing integration remains unowned');
          continue;
        } else {
          const separator = current.hash === null || text === '' ? '' : text.endsWith('\n') ? '\n' : '\n\n';
          region = separator + wanted.content + '\n';
          after = textState(text + region);
        }
      } else if (wanted.mode === 'config' && current.hash !== null) {
        if (previous) nextEntries.set(relative, previous);
        preserve(relative, 'Existing configuration is retained byte for byte');
        continue;
      } else if (previous) {
        if (!sameState(current, previous.new) && !sameState(current, after)) { conflicts.push({ path: relative, reason: 'Managed content has local edits or was removed' }); continue; }
      } else if (current.hash !== null) {
        if (wanted.onlyIfAbsent || sameState(current, after)) preserve(relative, 'Existing unowned content is retained');
        else conflicts.push({ path: relative, reason: 'An unowned file occupies the managed destination' });
        continue;
      }
      const entry = previous && (sameState(previous.new, after) || wanted.mode === 'block' && region === previous.region) ? previous : {
        path: relative, mode: wanted.mode, original: previous?.original ?? current, base: previous?.new ?? current, new: after,
        ...(region ? { region, markers: wanted.markers } : {})
      };
      nextEntries.set(relative, entry);
      change(relative, current, after, wanted.mode);
    }
    for (const entry of prior.values()) if (!desired.has(entry.path)) removeEntry(entry, true);
  } else for (const entry of prior.values()) removeEntry(entry);
  const nextReceipt = kind === 'remove' ? null : {
    schemaVersion: 1,
    package: { name: 'agent-scopeway', version: runtime.version },
    entries: [...nextEntries.values()].sort((a, b) => a.path.localeCompare(b.path)),
    directories: [...directories].filter(directory => directory === '.scopeway' || [...nextEntries.keys()].some(relative => relative.startsWith(directory + '/'))).sort()
  };
  if (kind !== 'remove' && !exists(safePath(root, '.scopeway'))) nextReceipt.directories = [...new Set(['.scopeway', ...nextReceipt.directories])].sort();
  const receiptAfter = nextReceipt ? textState(json(nextReceipt)) : emptyState();
  const receiptBefore = remember(receiptPath);
  if (receiptBefore) change(receiptPath, receiptBefore, receiptAfter, 'receipt');
  const plan = {
    schemaVersion: 1, kind, rootIdentity: digest(root), package: { name: 'agent-scopeway', version: runtime.version },
    changes, conflicts, preserved, config, expected, sources: runtime.sources, receiptHash: receiptAfter.hash,
    coverage: { runtimeFiles: runtime.files.size, selectedSkills: runtime.catalog.skills.map(skill => skill.id), selectedRules: config?.rules?.selected ?? [], commandsExecuted: false },
    warnings: !receipt && kind === 'remove' ? ['No installation receipt; nothing is owned for removal'] : []
  };
  plan.id = planIdentity(plan);
  const cleanupDirectories = kind === 'remove' ? receipt?.directories ?? [] : (receipt?.directories ?? []).filter(directory => !nextReceipt.directories.includes(directory));
  return { root, plan, operations, directories: [...directories], cleanupDirectories, nextReceipt };
}

function writeState(root, relative, state) {
  if (state.hash === null) {
    const file = safePath(root, relative);
    if (exists(file)) fs.unlinkSync(file);
  } else writeAtomic(root, relative, textOf(state, relative));
}

function removeEmptyDirectories(root, directories) {
  for (const relative of [...new Set(directories)].sort((a, b) => b.split('/').length - a.split('/').length || b.localeCompare(a))) {
    const directory = safePath(root, relative);
    if (!exists(directory)) continue;
    assert(fs.lstatSync(directory).isDirectory(), `Owned directory changed type: ${relative}`);
    try { fs.rmdirSync(directory); } catch (error) { if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error; }
  }
}

function readJournal(root) {
  if (!exists(safePath(root, journalPath))) return null;
  const journal = readJson(root, journalPath, maximumRecordBytes);
  assert(journal?.schemaVersion === 1 && ['applying', 'committed'].includes(journal.state) && typeof journal.id === 'string', 'Unsupported installation transaction');
  assert(Array.isArray(journal.operations) && journal.operations.length <= 10001 && Array.isArray(journal.createdDirectories), 'Invalid transaction operations');
  const paths = new Set();
  for (const operation of journal.operations) {
    assert(managedPath(operation.path, true) && !paths.has(operation.path), 'Transaction contains an unmanaged or duplicate path');
    paths.add(operation.path);
    safePath(root, operation.path);
    const maximum = operation.path === receiptPath ? maximumRecordBytes : maximumFileBytes;
    validState(operation.before, maximum); validState(operation.after, maximum);
  }
  for (const directory of journal.createdDirectories) {
    assert(typeof directory === 'string' && (directory === '.scopeway' || journal.operations.some(operation => operation.path.startsWith(directory + '/'))), 'Transaction contains an unowned directory');
    safePath(root, directory);
  }
  return journal;
}

function restoreJournal(root, journal) {
  const config = loadConfig(root);
  const protectedOperations = journal.operations.filter(operation => protectedPath(config, operation.path));
  assert(!protectedOperations.length, `Configured protected paths block recovery: ${protectedOperations.map(operation => operation.path).join(', ')}`);
  const conflicts = [];
  for (const operation of journal.operations) {
    const current = stateOf(root, operation.path);
    if (!sameState(current, operation.before) && !sameState(current, operation.after)) conflicts.push({ path: operation.path, reason: 'Content changed after the interrupted transaction' });
  }
  assert(conflicts.length === 0, `Recovery preserves conflicting local edits: ${conflicts.map(conflict => conflict.path).join(', ')}`);
  for (const operation of [...journal.operations].reverse()) {
    const current = stateOf(root, operation.path);
    if (!sameState(current, operation.before)) writeState(root, operation.path, operation.before);
  }
  fs.unlinkSync(safePath(root, journalPath, { allowMissing: false }));
  removeEmptyDirectories(root, journal.createdDirectories);
  return { recovered: true, kind: journal.kind, transaction: journal.id, action: 'rolled-back' };
}

function apply(rootValue, kind, options) {
  const root = canonicalRoot(rootValue);
  return withLock(root, 'install', () => {
    const prepared = prepare(root, kind, options);
    const { plan } = prepared;
    if (options.plan) assert(options.plan.schemaVersion === 1 && options.plan.kind === kind && options.plan.id === plan.id && planIdentity(options.plan) === plan.id, 'Installation plan is stale or changed; review a fresh plan');
    assert(plan.conflicts.length === 0, `Installation conflicts: ${plan.conflicts.map(conflict => `${conflict.path}: ${conflict.reason}`).join('; ')}`);
    if (prepared.operations.length === 0) return { changed: false, kind, changes: [], preserved: plan.preserved, planId: plan.id };
    const createdDirectories = new Set();
    for (const operation of prepared.operations) for (const directory of missingDirectories(root, operation.path)) createdDirectories.add(directory);
    for (const directory of missingDirectories(root, journalPath)) createdDirectories.add(directory);
    const journal = { schemaVersion: 1, id: crypto.randomUUID(), kind, state: 'applying', planId: plan.id, operations: prepared.operations, createdDirectories: [...createdDirectories], applied: [] };
    assert(Buffer.byteLength(json(journal)) <= maximumRecordBytes, 'Installation transaction exceeds its bounded journal limit');
    writeAtomic(root, journalPath, journal);
    try {
      options.onProgress?.({ phase: 'prepared', total: journal.operations.length });
      for (const [index, operation] of journal.operations.entries()) {
        assert(sameState(stateOf(root, operation.path), operation.before), `Managed input changed during apply: ${operation.path}`);
        writeState(root, operation.path, operation.after);
        journal.applied.push(operation.path);
        writeAtomic(root, journalPath, journal);
        options.onProgress?.({ phase: 'applied', path: operation.path, index, total: journal.operations.length });
      }
      journal.state = 'committed';
      writeAtomic(root, journalPath, journal);
    } catch (error) {
      try { restoreJournal(root, journal); }
      catch (recoveryError) { throw new Error(`${error.message}; ${recoveryError.message}. Preserve ${journalPath} for recovery`, { cause: error }); }
      throw new Error(`${error.message}; installation rolled back`, { cause: error });
    }
    fs.unlinkSync(safePath(root, journalPath, { allowMissing: false }));
    removeEmptyDirectories(root, prepared.cleanupDirectories);
    return { changed: true, kind, changes: plan.changes, preserved: plan.preserved, planId: plan.id, package: plan.package };
  });
}

export function planInstall(root, options = {}) { return prepare(root, 'install', options).plan; }
export function applyInstall(root, options = {}) { return apply(root, 'install', options); }
export function planUpgrade(root, options = {}) { return prepare(root, 'upgrade', options).plan; }
export function applyUpgrade(root, options = {}) { return apply(root, 'upgrade', options); }
export function planRemove(root, options = {}) { return prepare(root, 'remove', options).plan; }
export function applyRemove(root, options = {}) { return apply(root, 'remove', options); }

export function verifyInstall(rootValue) {
  const result = { schemaVersion: 1, installed: false, passed: false, package: null, managedEntries: 0, checks: [], errors: [],
    limitations: ['Installation identities and ownership are cooperative local records, not authenticated package provenance or application acceptance.'] };
  try {
    const root = canonicalRoot(rootValue), config = loadConfig(root);
    assert(!protectedPath(config, receiptPath), 'Configured protected installation receipt is not inspected');
    const receipt = readReceipt(root);
    assert(receipt, 'Missing installation receipt; preserve the runtime and recover or review setup');
    result.installed = true;
    result.package = receipt.package;
    result.managedEntries = receipt.entries.length;
    assert(!protectedPath(config, journalPath), 'Configured protected transaction path is not inspected');
    if (exists(safePath(root, journalPath))) result.errors.push({ path: journalPath, message: 'Pending installation transaction requires explicit recovery' });
    const inspect = (relative, validate) => {
      try {
        assert(!protectedPath(config, relative), 'Configured protected managed path is not inspected');
        const current = stateOf(root, relative);
        assert(current.hash !== null, 'Missing installed file');
        validate(current);
        result.checks.push({ path: relative, passed: true });
      } catch (error) { result.errors.push({ path: relative, message: error.message }); }
    };
    for (const entry of receipt.entries) inspect(entry.path, current => {
      if (entry.mode === 'config') validateConfig(JSON.parse(textOf(current, entry.path)));
      else if (entry.mode === 'block') {
        const text = textOf(current, entry.path), status = blockStatus(text, entry.markers);
        assert(!status.conflict && status.present && text.includes(entry.region), 'Managed instruction block is missing or changed');
      } else assert(sameState(current, entry.new), 'Installed file differs from its recorded identity');
    });
    const owned = new Set(receipt.entries.map(entry => entry.path));
    if (!owned.has('tools/scopeway.mjs')) inspect('tools/scopeway.mjs', current => assert(textOf(current, 'tools/scopeway.mjs') === loader, 'Repository loader differs from the installed entry point'));
    if (!owned.has('.scopeway/config.json')) inspect('.scopeway/config.json', current => validateConfig(JSON.parse(textOf(current, '.scopeway/config.json'))));
    if (!owned.has('.scopeway/runtime/bin/scopeway.mjs')) inspect('.scopeway/runtime/bin/scopeway.mjs', () => {});
    inspect('.scopeway/runtime/package.json', current => {
      const manifest = JSON.parse(textOf(current, '.scopeway/runtime/package.json'));
      assert(manifest.name === receipt.package.name && manifest.version === receipt.package.version, 'Runtime package identity differs from the installation receipt');
    });
  } catch (error) { result.errors.push({ path: receiptPath, message: error.message }); }
  result.passed = result.errors.length === 0;
  return result;
}

export function recoverInstall(rootValue, options = {}) {
  const root = canonicalRoot(rootValue);
  if (options.ownerStopped === true && exists(safePath(root, '.work/scopeway/locks/install'))) recoverLock(root, 'install', true);
  return withLock(root, 'install', () => {
    const config = loadConfig(root);
    assert(!protectedPath(config, journalPath), 'Configured protected transaction path is not inspected');
    const journal = readJournal(root);
    if (!journal) return { recovered: false, reason: 'No pending installation transaction' };
    if (journal.state !== 'committed') return restoreJournal(root, journal);
    assert(!journal.operations.some(operation => protectedPath(config, operation.path)), 'Configured protected paths block transaction finalization');
    for (const operation of journal.operations) assert(sameState(stateOf(root, operation.path), operation.after), `Committed transaction has changed content: ${operation.path}`);
    fs.unlinkSync(safePath(root, journalPath, { allowMissing: false }));
    return { recovered: true, kind: journal.kind, transaction: journal.id, action: 'finalized' };
  });
}
