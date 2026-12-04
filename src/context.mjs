import fs from 'node:fs';
import path from 'node:path';
import { assert, bounded, digest, finiteInteger, overlaps, readJson, safePath, writeAtomic } from './lib.mjs';
import { loadConfig } from './config.mjs';
import { ancestorMetadata, discover, inventory, readSource, sourcePolicy } from './discovery.mjs';
import { designPrinciplesPath } from './design.mjs';
import { readDesignPreferences } from './preferences.mjs';

const sourceExtensions = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts']);
const graphEngine = 'scopeway-relative-imports-v1';
const words = value => String(value ?? '').toLowerCase().match(/[a-z0-9][a-z0-9._-]*/g) ?? [];
const slash = value => value.replaceAll('\\', '/');
const fold = value => process.platform === 'win32' ? value.toLowerCase() : value;
const inside = (directory, file) => directory === '.' || fold(file) === fold(directory) || fold(file).startsWith(fold(directory.replace(/\/$/, '')) + '/');

function budgetFor(config, value) { return finiteInteger(value ?? config.context.maxBytes, 'context byte budget', 1000, 4194304); }
function resultFits(packet, budget) { return Buffer.byteLength(JSON.stringify(packet, null, 2) + '\n') <= budget; }
function finish(packet, budget, reducible = []) {
  while (!resultFits(packet, budget)) {
    const field = reducible.find(name => packet[name]?.length);
    if (!field) { bounded(packet, budget); break; }
    packet[field].pop();
    packet.omitted[field] = (packet.omitted[field] ?? 0) + 1;
  }
  return packet;
}

function instructionPaths(root, files, config) {
  const directories = new Set(['.']);
  for (const file of files) {
    const directory = path.posix.dirname(file);
    const parts = directory === '.' ? [] : directory.split('/');
    for (let count = 1; count <= parts.length; count++) directories.add(parts.slice(0, count).join('/'));
  }
  const policy = sourcePolicy(root, config);
  const selected = [];
  for (const directory of [...directories].sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))) {
    for (const name of ['AGENTS.override.md', 'AGENTS.md']) {
      const relative = directory === '.' ? name : directory + '/' + name;
      if (policy.reason(relative)) continue;
      const file = safePath(root, relative);
      if (fs.existsSync(file)) {
        const info = fs.lstatSync(file);
        if (info.isFile() && info.nlink === 1 && info.size > 0) { selected.push(relative); break; }
      }
    }
  }
  return selected;
}

async function taskRecords(root, selected) {
  if (!fs.existsSync(new URL('./tasks.mjs', import.meta.url))) {
    assert(!selected, 'Task engine is unavailable; inspect the current task contract before implementation');
    return { tasks: [], task: null, complete: false };
  }
  const store = safePath(root, 'docs/agent/tasks');
  if (fs.existsSync(store)) {
    const directory = fs.opendirSync(store);
    let files = 0, bytes = 0;
    try {
      let entry;
      while ((entry = directory.readSync())) if (entry.name.endsWith('.json')) {
        files++;
        const file = safePath(root, `docs/agent/tasks/${entry.name}`, { allowMissing: false });
        const info = fs.lstatSync(file);
        assert(info.isFile() && info.nlink === 1, 'Task owner inventory contains a nonordinary record');
        bytes += info.size;
        assert(files <= 1000 && bytes <= 67108864, 'Complete owner inventory exceeds its file or byte bound; review the task store before editing');
      }
    } finally { directory.closeSync(); }
  }
  const engine = await import('./tasks.mjs');
  const listed = engine.listTasks(root, { all: true });
  const records = Array.isArray(listed) ? listed : listed.tasks;
  assert(Array.isArray(records), 'Task engine returned an invalid owner inventory');
  const tasks = records.map(record => record.owns ? record : engine.getTask(root, record.id));
  return { tasks, task: selected ? tasks.find(record => record.id === selected) ?? engine.getTask(root, selected) : null, complete: !listed.omitted };
}

function ownersFor(tasks, claims) {
  const all = claims.includes('.');
  return tasks.filter(task => ['active', 'review'].includes(task.state ?? task.status) && (task.owns ?? []).some(owned => all || claims.some(claim => overlaps(owned, claim))))
    .map(task => ({ task: task.id, owner: task.owner, state: task.state ?? task.status, claims: (task.owns ?? []).filter(owned => all || claims.some(claim => overlaps(owned, claim))), resources: task.resources ?? [], revision: task.revision }));
}

function taskContract(task) {
  if (!task) return undefined;
  const criteria = task.criteria ?? task.acceptance ?? [];
  return { id: task.id, revision: task.revision, state: task.state ?? task.status, title: task.title, objective: task.objective ?? task.checkpoint?.objective ?? task.title,
    parentObjective: task.parentObjective ?? null, parentTask: task.parentTask ?? null, scope: task.scope ?? null, mode: task.mode ?? null, acceptanceIdentity: task.acceptanceIdentity ?? null,
    currentMilestone: task.currentMilestone ?? null, releaseOrder: task.releaseOrder ?? [], latestAmendment: task.latestAmendment ?? null,
    nextParentMilestone: task.nextParentMilestone ?? null, authorization: task.authorization, owner: task.owner, owns: task.owns ?? [], resources: task.resources ?? [], dependsOn: task.dependsOn ?? [],
    criteria, nextAction: task.nextAction ?? task.next, stop: task.stop ?? null,
    note: criteria.some(item => item.proof) ? 'Exact instructions and executed-proof bindings remain required. Use task verify; missing or stale receipts cannot complete proof-bound work.' : 'Complete current acceptance contract; recorded evidence still needs review against current relevant inputs.' };
}

function applicableTags(modules, file, query, phase) {
  const terms = words([file ?? '', query ?? '', ...modules.flatMap(module => [module.path, module.language, ...(module.keywords ?? [])])].join(' '));
  const tags = new Set(['all', 'coding', 'code-change', 'implementation', 'context']);
  if (phase === 'verify' || phase === 'review') for (const tag of ['testing', 'verification']) tags.add(tag);
  if (phase === 'review') tags.add('review');
  for (const term of terms) if (term !== 'design') tags.add(term);
  const uiSignal = /^(frontend|ui|react|vue|svelte|tsx|jsx|html|css|scss|shadcn|boardui|kanban)$/;
  const visualRequest = /\b(?:landing page|marketing site|design system|responsive layout|visual regression|user interface)\b/i;
  if (visualRequest.test(query ?? '') || terms.some(term => term.split(/[._-]/).some(part => uiSignal.test(part)))) {
    for (const tag of ['frontend', 'ui', 'design', 'accessibility']) tags.add(tag);
  }
  if (terms.some(term => /backend|api|server|database|php/.test(term))) for (const tag of ['backend', 'api', 'security']) tags.add(tag);
  if (terms.some(term => /auth|permission|tenant|payment|billing|migration|recovery/.test(term))) tags.add('security');
  return [...tags].slice(0, 80);
}

async function ruleSuggestions(root, tags, limit, inline = false, phase = 'implement', query, existingFile = false) {
  if (!fs.existsSync(new URL('./rules.mjs', import.meta.url))) return { rules: [], priority: [], count: 0, available: false };
  const { selectRules } = await import('./rules.mjs');
  const selected = selectRules(root, tags);
  const generic = new Set(['all', 'any', 'coding', 'general', 'code-change', 'implementation', 'context']);
  const wanted = new Set(tags.filter(tag => !generic.has(tag)));
  const score = rule => Number(rule.id === 'ENG-001' && tags.includes('code-change')) * 1000 + rule.appliesTo.filter(tag => wanted.has(tag)).length * 100 + Number(rule.pack === 'engineering') * 30 + Number(rule.level === 'required');
  let priority = phase === 'verify' ? ['ENG-001', 'ENG-041', 'ENG-037'] : phase === 'review' ? ['ENG-001', 'ENG-047', 'ENG-041'] : [];
  if (tags.includes('frontend')) priority = phase === 'review' ? ['ENG-001', 'DES-059', 'DES-060'] : phase === 'verify' ? ['ENG-001', 'DES-038', 'DES-035'] :
    ['ENG-001', existingFile ? 'DES-001' : 'DES-002', 'DES-045'];
  const queryTags = new Set(words(query));
  if (phase === 'review' && [...queryTags].some(tag => /security|auth|permission|tenant|payment|billing|secret|privacy|crypto/.test(tag))) {
    const securityScore = rule => rule.appliesTo.filter(tag => queryTags.has(tag) && !generic.has(tag) && tag !== 'security').length;
    const security = selected.rules.filter(rule => rule.pack === 'security' && securityScore(rule) > 0).sort((a, b) => securityScore(b) - securityScore(a) || a.id.localeCompare(b.id))[0]
      ?? selected.rules.find(rule => rule.id === 'SEC-044');
    if (security) priority[2] = security.id;
  }
  priority = priority.filter(id => selected.rules.some(rule => rule.id === id));
  const rank = rule => { const index = priority.indexOf(rule.id); return index < 0 ? priority.length : index; };
  const rules = selected.rules.sort((a, b) => rank(a) - rank(b) || score(b) - score(a) || a.id.localeCompare(b.id)).slice(0, limit).map(rule => ({ id: rule.id, pack: rule.pack, title: rule.title, level: rule.level, when: rule.when,
    ...(inline ? { instruction: rule.instruction, verify: rule.verify } : { show: `scopeway rules show ${rule.id}` }) }));
  return { rules, priority, count: selected.count ?? selected.rules.length, available: true };
}

async function skillSuggestions(root, tags, limit, query) {
  if (!fs.existsSync(new URL('./skills.mjs', import.meta.url))) return { skills: [], count: 0, warning: 'Skill metadata integration is unavailable; no content availability is inferred.' };
  try {
    const { skillSuggestions: suggest } = await import('./skills.mjs');
    const selected = suggest(root, tags, { query });
    return { skills: selected.slice(0, limit).map(entry => {
      const relative = slash(path.relative(path.resolve(root), entry.path));
      const local = relative !== '..' && !relative.startsWith('../') && !path.isAbsolute(relative);
      return { id: entry.id, description: entry.description, matchedTags: entry.matchedTags, ...(entry.matchedPhrases.length ? { matchedPhrases: entry.matchedPhrases } : {}), reference: local ? relative : entry.path, location: local ? 'repository' : 'toolkit', content: 'unverified metadata', discovery: 'Canonical skill metadata suggestion; native host registration and content integrity require their separate checks.' };
    }), count: selected.length };
  } catch { return { skills: [], count: 0, warning: 'Selected skill catalog metadata is invalid or unavailable; run skills verify before using it.' }; }
}

function verificationCommands(config, scopes, task, limit) {
  const bindings = new Map();
  for (const criterion of task?.criteria ?? []) {
    if (!criterion.required || !criterion.proof) continue;
    for (const commandId of criterion.proof.commands) {
      const inputs = bindings.get(commandId) ?? new Set(['.scopeway/config.json']);
      for (const input of criterion.proof.inputs) inputs.add(input);
      bindings.set(commandId, inputs);
    }
  }
  const checks = /(^|[:._-])(tests?|verify|lint|checks?|typecheck)([:._-]|$)/i;
  const matches = Object.entries(config.commands).flatMap(([id, command]) => {
    const cwd = path.posix.normalize(slash(command.cwd)).replace(/\/$/, '');
    const requiredInputs = bindings.get(id);
    const inputs = Array.isArray(command.inputs) ? command.inputs : [];
    const coversScope = inputs.some(input => typeof input === 'string' && input !== '.scopeway/config.json' && scopes.some(scope => inside(scope, input)));
    const local = scopes.some(scope => inside(cwd, scope) || inside(scope, cwd));
    if (!requiredInputs && !(checks.test(id) && (local || coversScope))) return [];
    const score = (requiredInputs ? 1000 : 0) + (coversScope ? 100 : 0) + (cwd === '.' ? 0 : cwd.split('/').length);
    const missingInputs = requiredInputs ? [...requiredInputs].filter(input => !inputs.includes(input)) : [];
    return [{ id, cwd, score, ...(requiredInputs ? { requiredByTask: true, missingInputs } : {}) }];
  });
  matches.sort((left, right) => right.score - left.score || left.id.localeCompare(right.id));
  return { commands: matches.slice(0, limit).map(({ score, ...entry }) => entry), omitted: matches.length - Math.min(matches.length, limit),
    unregistered: [...bindings.keys()].filter(commandId => !Object.hasOwn(config.commands, commandId)) };
}

export async function route(root, options = {}) {
  const phase = options.phase === undefined ? 'implement' : options.phase;
  assert(['inspect', 'implement', 'verify', 'review'].includes(phase), 'Route phase must be inspect, implement, verify or review');
  const config = loadConfig(root);
  const compact = options.full !== true && (options.compact === true || options.brief === true);
  const budget = budgetFor(config, options.budget);
  const limit = finiteInteger(options.limit ?? 5, 'route limit', 1, 50);
  assert(options.query === undefined || typeof options.query === 'string' && options.query.length <= 500, 'Route query must be at most 500 characters');
  const changeSet = options.files !== undefined;
  assert(!changeSet || options.file === undefined, 'Use either file or files for routing');
  assert(!changeSet || Array.isArray(options.files) && options.files.length > 0 && options.files.length <= 100, 'Route files needs 1..100 exact files');
  const policy = sourcePolicy(root, config);
  const files = [...new Map((changeSet ? options.files : options.file === undefined ? [] : [options.file]).map(value => {
    assert(typeof value === 'string' && value.length > 0 && value.trim() === value && !value.endsWith('/') && !value.endsWith('\\'), 'Route file must be an exact repository-relative file');
    const relative = slash(value).replace(/^\.\//, '');
    const absolute = safePath(root, relative);
    const normalized = path.posix.normalize(relative);
    assert(!policy.reason(normalized), 'Route path is protected, generated, historical or unsupported');
    assert(!fs.existsSync(absolute) || fs.lstatSync(absolute).isFile(), 'Route file must be an ordinary file');
    return [fold(normalized), normalized];
  })).values()];
  const file = changeSet ? null : files[0] ?? null;
  const discovered = discover(root, { config });
  const modules = config.modules.length ? config.modules : discovered.modules;
  for (const module of modules) { assert(typeof module.id === 'string' && typeof module.path === 'string', 'Invalid configured module'); safePath(root, module.path, { allowRoot: true }); }
  if (options.module) assert(modules.some(module => module.id === options.module), 'Unknown module; inspect discovery or correct the module id');
  if (changeSet && options.module) assert(files.every(selectedFile => inside(modules.find(module => module.id === options.module).path, selectedFile)), 'Selected module does not cover every route file');
  const state = await taskRecords(root, options.task);
  const taskQuery = options.query ?? state.task?.title;
  const query = words(taskQuery);
  const taskClaims = state.task?.owns ?? [];
  const matched = modules.map(module => {
    const reasons = [];
    let score = 0;
    if (options.module) { if (module.id !== options.module) return null; score += 1000; reasons.push('exact module'); }
    if (files.length) { if (!files.some(selectedFile => inside(module.path, selectedFile))) return null; score += 100 + module.path.split('/').length * 5; reasons.push(changeSet ? 'selected files overlap module' : 'selected file is within module'); }
    if (!files.length && !options.module && taskClaims.length) {
      if (taskClaims.some(claim => module.path === '.' || inside(module.path, claim.replace(/\/$/, '')) || inside(claim.replace(/\/$/, ''), module.path))) { score += 50; reasons.push('overlaps task ownership'); }
    }
    const corpus = [module.id, module.path, module.language, ...(module.keywords ?? [])].join(' ').toLowerCase();
    for (const term of query) if (corpus.includes(term)) score += 10;
    if (query.length && !score) return null;
    if (query.length && score) reasons.push('matching metadata');
    return { ...module, score, reasons };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const selected = changeSet ? matched : matched.slice(0, limit);
  const claims = files.length ? files : options.task ? taskClaims : selected.map(module => module.path === '.' ? '.' : module.path.replace(/\/$/, '') + '/');
  const owners = ownersFor(state.tasks, claims);
  const fileTags = files.map(selectedFile => ({ file: selectedFile, tags: applicableTags(selected.filter(module => inside(module.path, selectedFile)), selectedFile, taskQuery, phase), exists: fs.existsSync(safePath(root, selectedFile)) }));
  const tags = changeSet ? [...new Set(fileTags.flatMap(entry => entry.tags))] : applicableTags(selected, file, taskQuery, phase);
  const existingUI = fileTags.some(entry => entry.exists && entry.tags.includes('frontend'));
  const newUI = fileTags.some(entry => !entry.exists && entry.tags.includes('frontend'));
  const rules = await ruleSuggestions(root, tags, compact ? 3 : 6, compact, phase, taskQuery, changeSet ? existingUI : Boolean(file && fs.existsSync(safePath(root,file))));
  if (changeSet && existingUI && newUI && ['inspect', 'implement'].includes(phase)) {
    const composition = await ruleSuggestions(root, tags, compact ? 3 : 6, compact, phase, taskQuery, false);
    rules.rules = [...new Map([...rules.rules, ...composition.rules].map(rule => [rule.id, rule])).values()];
    rules.priority = [...new Set([...rules.priority, ...composition.priority])];
  }
  const skills = await skillSuggestions(root, tags, 4, taskQuery);
  const scopes = files.length ? files : !options.module && taskClaims.length ? taskClaims : selected.map(module => module.path + '/');
  const selectedSources = scopes.map(scope => scope.endsWith('/') ? scope.replace(/^\.\//, '') + '__route_source__' : scope);
  const verification = verificationCommands(config, scopes.map(scope => scope.replace(/\/$/, '')), state.task, changeSet ? Infinity : compact ? 3 : limit);
  const preferenceTargets = files.length ? files : options.task ? taskClaims.filter(claim => !claim.endsWith('/') && !policy.reason(claim, true)) : [];
  const applicablePreferences = new Map();
  // Task claims may exceed the public per-call file bound; keep every exact match.
  for (let offset = 0; offset < Math.max(1, preferenceTargets.length); offset += 100) {
    for (const preference of readDesignPreferences(root, { targetFiles: preferenceTargets.slice(offset, offset + 100) }).preferences) applicablePreferences.set(preference.id, preference);
  }
  const warnings = [...discovered.warnings];
  if (skills.warning) warnings.push(skills.warning);
  const hasRootModule = modules.some(module => module.path === '.' && (module.manifests?.length || module.observed === false));
  const unmapped = hasRootModule ? [] : files.filter(selectedFile => !modules.some(module => module.path !== '.' && inside(module.path, selectedFile)));
  if (unmapped.length) warnings.push('Selected file has no module mapping; current instruction and ownership checks still apply.');
  if (!state.complete) warnings.push('Complete ownership inventory is unavailable; do not assume the selected path is unowned.');
  if (files.some(selectedFile => !fs.existsSync(safePath(root, selectedFile)))) warnings.push('Selected source does not exist yet; routing describes its declared boundary.');
  const coverage = compact ? { complete: discovered.coverage.complete, sourceFiles: discovered.coverage.sourceFiles, manifests: discovered.coverage.manifests, skipped: discovered.coverage.skipped } : discovered.coverage;
  const design = tags.includes('frontend') && config.rules?.selected?.includes('design') ? {
    principles: designPrinciplesPath(root),
    command: 'node tools/scopeway.mjs design brief',
    when: 'New or substantially redesigned UI'
  } : null;
  const packet = { schemaVersion: 1, kind: 'context-route', phase, rulePriority: rules.priority, ...(compact ? { view: 'brief', expand: 'Use route --full with the same selectors for complete routing metadata.' } : {}), selection: { ...(changeSet ? { files } : file ? { file } : {}), ...(options.module ? { module: options.module } : {}), ...(options.task ? { task: options.task } : {}), query: options.query ?? null },
    modules: compact ? selected.map(({ id, path: modulePath, language, reasons }) => ({ id, path: modulePath, language, reasons })) : selected, instructions: instructionPaths(root, selectedSources, config),
    ...(compact ? {} : { instructionDiscovery: 'Explicit toolkit routing with nearer overrides; verify host-native discovery separately.' }),
    ...(state.task ? { task: taskContract(state.task) } : {}),
    ...(design ? { design } : {}),
    ...(applicablePreferences.size ? { recordedPreferences: [...applicablePreferences.values()] } : {}),
    owners, ownership: { complete: state.complete, matchedOwners: owners.length, note: 'Cooperative claims are not authenticated identity or a distributed lock.' },
    unmapped, rules: rules.rules, skills: compact ? skills.skills.map(({ id, matchedTags, reference }) => ({ id, matchedTags, reference })) : skills.skills, tags,
    commands: verification.commands, ...(verification.unregistered.length ? { unregisteredProofCommands: verification.unregistered } : {}),
    navigation: { graph: 'scopeway graph status', source: { paths: files.length ? files : selected.map(module => module.path), command: 'scopeway search --path <path> --text <literal>' }, note: 'Graph indexing is explicit. Missing or stale graphs permit source search.' },
    coverage, warnings, omitted: { modules: matched.length - selected.length, rules: rules.count - rules.rules.length, skills: skills.count - skills.skills.length, commands: verification.omitted },
    nextAction: state.task?.nextAction ?? 'Inspect selected instructions, current source and complete acceptance before editing.' };
  return finish(packet, budget, changeSet ? compact ? ['skills'] : ['rules', 'skills'] : compact ? ['skills', 'modules', 'commands'] : ['rules', 'skills', 'modules', 'commands']);
}

export function search(root, options = {}) {
  const config = loadConfig(root);
  const budget = budgetFor(config, options.budget);
  const limit = finiteInteger(options.limit ?? 20, 'search result limit', 1, 200);
  assert(typeof options.text === 'string' && options.text.length > 0 && options.text.length <= 1000 && !/[\r\n\0]/.test(options.text), 'Search requires a single-line literal text of 1..1000 characters');
  const paths = Array.isArray(options.path) ? options.path : [options.path ?? '.'];
  const listing = inventory(root, { config, paths, maxFiles: 2000, maxFileBytes: 1048576 });
  const matches = [];
  const started = Date.now();
  let readBytes = 0, inspected = 0, totalMatches = 0, binary = 0;
  let reason = listing.reasons[0] ?? null;
  for (const file of listing.files) {
    if (Date.now() - started > 5000 || readBytes + file.bytes > 16777216) { reason = 'Source search read or time limit reached'; break; }
    const bytes = readSource(root, file.path, 1048576);
    readBytes += bytes.length; inspected++;
    if (bytes.includes(0)) { binary++; continue; }
    const lines = bytes.toString('utf8').split(/\r?\n/);
    for (let index = 0; index < lines.length; index++) {
      const column = lines[index].indexOf(options.text);
      if (column < 0) continue;
      totalMatches++;
      if (matches.length >= limit) continue;
      const start = Math.max(0, column - 80);
      const snippet = lines[index].slice(start, start + 400);
      matches.push({ path: file.path, line: index + 1, column: column + 1, text: snippet, textOmitted: start > 0 || start + snippet.length < lines[index].length });
    }
  }
  const packet = { schemaVersion: 1, kind: 'source-search', query: options.text, paths, method: 'bounded-local-literal', matches,
    complete: listing.complete && inspected === listing.files.length && totalMatches <= matches.length && binary === 0 && matches.every(match => !match.textOmitted),
    coverage: { sourceFiles: listing.files.length, inspectedFiles: inspected, readBytes, skipped: { ...listing.skipped, binary }, inventoryComplete: listing.complete },
    omitted: { matches: totalMatches - matches.length, unsearchedFiles: listing.files.length - inspected }, reason,
    limits: { ...listing.limits, results: limit, outputBytes: budget, readBytes: 16777216, textCharacters: 400 },
    nextAction: 'Expand an exact selected file or narrow the scope when results are incomplete.' };
  finish(packet, budget, ['matches']);
  if (packet.omitted.matches) packet.complete = false;
  return packet;
}

function graphLocation(root, config) {
  const relative = config.graph?.file ?? '.scopeway/graph.json';
  assert(relative === '.scopeway/graph.json' || typeof relative === 'string' && /^\.scopeway\/graphs\/.+\.json$/.test(relative), 'Graph output must be .scopeway/graph.json or a JSON file under .scopeway/graphs/');
  return { relative, absolute: safePath(root, relative) };
}

function graphScope(root, config, scope) {
  if (!scope) return config.source.roots?.length ? config.source.roots : ['.'];
  const modules = config.modules.length ? config.modules : discover(root, { config }).modules;
  const module = modules.find(value => value.id === scope);
  const relative = module?.path ?? slash(scope);
  safePath(root, relative, { allowRoot: true });
  assert(relative === '.' || !sourcePolicy(root, config).reason(relative, true), 'Graph scope is protected or excluded');
  return [relative];
}

function graphInputs(root, config, paths, bodies = false) {
  const listing = inventory(root, { config, paths, maxFiles: 10000, maxFileBytes: 4194304 });
  if (!listing.complete) return { complete: false, reason: listing.reasons.join('; '), files: [], coverage: listing };
  const ancestors = ancestorMetadata(root, paths, config);
  if (!ancestors.complete) return { complete: false, reason: 'Graph ancestor metadata inventory is incomplete', files: [], coverage: listing };
  const selected = [...new Map([...listing.files, ...ancestors.files].map(file => [file.path, file])).values()].sort((a, b) => a.path.localeCompare(b.path));
  const contents = new Map();
  const files = [];
  const started = Date.now();
  let totalBytes = 0;
  for (const file of selected) {
    if (Date.now() - started > 10000 || totalBytes + file.bytes > 67108864) return { complete: false, reason: 'Graph fingerprint time or byte limit reached', files: [], coverage: listing };
    let bytes;
    try { bytes = readSource(root, file.path); }
    catch { return { complete: false, reason: 'Graph input changed or became unsafe during fingerprinting', files: [], coverage: listing }; }
    totalBytes += bytes.length;
    files.push({ path: file.path, bytes: bytes.length, sha256: digest(bytes) });
    if (bodies && sourceExtensions.has(path.posix.extname(file.path))) contents.set(file.path, bytes.toString('utf8'));
  }
  return { complete: true, files, contents, totalBytes, fingerprint: digest(JSON.stringify({ engine: graphEngine, paths, policy: listing.policyFingerprint, files })), coverage: listing };
}

function integrity(graph) {
  return digest(JSON.stringify({ schemaVersion: graph.schemaVersion, engine: graph.engine, scope: graph.scope, sourceFingerprint: graph.sourceFingerprint, inputs: graph.inputs, nodes: graph.nodes, edges: graph.edges, coverage: graph.coverage }));
}

function validGraph(graph) {
  assert(graph?.schemaVersion === 1 && graph.engine === graphEngine && Array.isArray(graph.scope) && graph.scope.length > 0 && graph.scope.length <= 100 && graph.scope.every(value => typeof value === 'string'), 'Unsupported graph schema or engine');
  assert(typeof graph.sourceFingerprint === 'string' && /^[a-f0-9]{64}$/.test(graph.sourceFingerprint) && Array.isArray(graph.inputs) && graph.inputs.every(input => typeof input.path === 'string' && /^[a-f0-9]{64}$/.test(input.sha256)), 'Invalid graph input identity');
  assert(graph.coverage && typeof graph.coverage === 'object' && Array.isArray(graph.coverage.unsupportedExtensions), 'Invalid graph coverage');
  assert(Array.isArray(graph.nodes) && graph.nodes.every(node => typeof node.path === 'string') && Array.isArray(graph.edges) && graph.edges.every(edge => typeof edge.from === 'string' && typeof edge.to === 'string' && typeof edge.specifier === 'string'), 'Invalid graph nodes or edges');
  const nodes = new Set(graph.nodes.map(node => node.path));
  const inputs = new Set(graph.inputs.map(input => input.path));
  assert(inputs.size === graph.inputs.length && nodes.size === graph.nodes.length && graph.nodes.every(node => inputs.has(node.path)) && graph.edges.every(edge => nodes.has(edge.from) && nodes.has(edge.to)), 'Graph has duplicate nodes, missing input identities or dangling edges');
  assert(integrity(graph) === graph.integrity, 'Graph content integrity mismatch');
  return graph;
}

function graphFallback(reason, scope = ['.']) {
  return { reason, paths: scope, command: 'scopeway search --path <selected-path> --text <literal>', note: 'Continue with current source; indexing and engine installation are explicit actions.' };
}

export function graphStatus(root) {
  const config = loadConfig(root);
  if (config.graph?.engine && !['builtin', graphEngine].includes(config.graph.engine)) return { schemaVersion: 1, status: 'unavailable', engine: config.graph.engine, fallback: graphFallback('The configured optional graph engine has no installed adapter.') };
  const location = graphLocation(root, config);
  if (!fs.existsSync(location.absolute)) return { schemaVersion: 1, status: 'missing', engine: graphEngine, graph: location.relative, fallback: graphFallback('No index exists.') };
  let graph;
  try { graph = validGraph(readJson(root, location.relative, 8388608)); }
  catch (error) { return { schemaVersion: 1, status: 'invalid', engine: graphEngine, graph: location.relative, fallback: graphFallback(error.message) }; }
  let current;
  try { current = graphInputs(root, config, graph.scope); }
  catch (error) { return { schemaVersion: 1, status: 'unverified', engine: graphEngine, graph: location.relative, fallback: graphFallback(error.message, graph.scope) }; }
  if (!current.complete) return { schemaVersion: 1, status: 'unverified', engine: graphEngine, graph: location.relative, fallback: graphFallback(current.reason, graph.scope) };
  if (current.fingerprint !== graph.sourceFingerprint) return { schemaVersion: 1, status: 'stale', engine: graphEngine, graph: location.relative, fallback: graphFallback('Source, resolution inputs or source policy changed.', graph.scope) };
  return { schemaVersion: 1, status: 'current', engine: graphEngine, graph: location.relative, scope: graph.scope, sourceFingerprint: graph.sourceFingerprint, nodes: graph.nodes.length, edges: graph.edges.length, coverage: graph.coverage,
    note: 'Approximate static relative-import navigation; this is not runtime or ownership evidence.' };
}

function imports(body) {
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const matches = [...clean.matchAll(/\b(?:import|export)\s+(?:[^;"'`]*?\s+from\s*)?["']([^"'\r\n]+)["']|\b(?:require|import)\s*\(\s*["']([^"'\r\n]+)["']\s*\)/g)];
  return [...new Set(matches.map(match => match[1] ?? match[2]))];
}

function resolveImport(source, specifier, nodes) {
  if (!specifier.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(source), specifier.split(/[?#]/)[0]));
  if (base === '..' || base.startsWith('../')) return null;
  const candidates = [base, ...[...sourceExtensions].map(extension => base + extension), ...[...sourceExtensions].map(extension => base + '/index' + extension)];
  const extension = path.posix.extname(base);
  for (const alternate of { '.js': ['.ts', '.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] }[extension] ?? []) {
    candidates.push(base.slice(0, -extension.length) + alternate);
  }
  return candidates.find(candidate => nodes.has(candidate)) ?? null;
}

export function graphIndex(root, options = {}) {
  const config = loadConfig(root);
  assert(!config.graph?.engine || ['builtin', graphEngine].includes(config.graph.engine), 'Configured graph engine is unavailable; use source search or select the built-in engine explicitly');
  const location = graphLocation(root, config);
  const paths = graphScope(root, config, options.scope);
  const before = graphInputs(root, config, paths, true);
  assert(before.complete, `${before.reason}; narrow indexing or continue with source search`);
  assert(before.files.length, 'No eligible graph inputs; continue with scoped source inspection');
  const nodes = before.files.map(file => ({ path: file.path, parsed: sourceExtensions.has(path.posix.extname(file.path)) }));
  const names = new Set(nodes.map(node => node.path));
  const edges = [];
  let unresolved = 0, nonrelative = 0;
  for (const [source, body] of before.contents) for (const specifier of imports(body)) {
    if (!specifier.startsWith('.')) { nonrelative++; continue; }
    const target = resolveImport(source, specifier, names);
    if (target) edges.push({ from: source, to: target, specifier, approximate: true });
    else unresolved++;
  }
  const after = graphInputs(root, config, paths);
  assert(after.complete && before.fingerprint === after.fingerprint, 'Graph inputs changed during indexing; preserve the old graph and continue with source search');
  const graph = { schemaVersion: 1, engine: graphEngine, scope: paths, sourceFingerprint: before.fingerprint, inputs: before.files, nodes, edges,
    coverage: { sourceFiles: nodes.length, parsedFiles: before.contents.size, unparsedFiles: nodes.length - before.contents.size, unsupportedExtensions: [...new Set(nodes.filter(node => !node.parsed).map(node => path.posix.extname(node.path) || '(none)'))].sort(), unresolvedRelativeImports: unresolved, nonrelativeImports: nonrelative,
      limitations: ['Only literal JavaScript and TypeScript relative imports are approximated.', 'Framework wiring, package aliases, runtime-computed imports and other languages require source inspection.', 'A missing edge is not proof of no runtime connection.'] } };
  graph.integrity = integrity(graph);
  bounded(graph, 4194304);
  let unchanged = false;
  if (fs.existsSync(location.absolute)) try { unchanged = validGraph(readJson(root, location.relative, 8388608)).integrity === graph.integrity; } catch {}
  if (!unchanged) writeAtomic(root, location.relative, graph);
  return { schemaVersion: 1, status: 'current', engine: graphEngine, graph: location.relative, changed: !unchanged, scope: paths, sourceFingerprint: graph.sourceFingerprint, nodes: nodes.length, edges: edges.length, coverage: graph.coverage };
}

function selectedNode(nodes, value) {
  if (!value) return null;
  if (nodes.has(value)) return value;
  const matches = [...nodes].filter(node => path.posix.basename(node) === value);
  assert(matches.length <= 1, 'Graph node name is ambiguous; select its exact repository-relative path');
  return matches[0] ?? null;
}

export function graphQuery(root, options = {}) {
  const config = loadConfig(root);
  const budget = budgetFor(config, options.budget);
  for (const field of ['from', 'to']) assert(options[field] === undefined || typeof options[field] === 'string' && options[field].length > 0 && options[field].length <= 1000, `Graph ${field} must be a bounded source selector`);
  const operation = options.operation ?? (options.from && options.to ? 'path' : 'query');
  assert(['query', 'explain', 'path', 'affected'].includes(operation), 'Graph operation must be query, explain, path or affected');
  const status = graphStatus(root);
  if (status.status !== 'current') return finish(status, budget);
  const graph = validGraph(readJson(root, graphLocation(root, config).relative, 8388608));
  const nodes = new Set(graph.nodes.map(node => node.path));
  const selected = selectedNode(nodes, options.from ?? (operation === 'explain' || operation === 'affected' ? options.query : null));
  const target = selectedNode(nodes, options.to);
  let matches = [], edges = [], routePath = null;
  if (operation === 'path') {
    assert(options.from && options.to, 'Graph path requires --from and --to');
    if (selected && target) {
      const adjacency = new Map();
      for (const edge of graph.edges) { if (!adjacency.has(edge.from)) adjacency.set(edge.from, []); adjacency.get(edge.from).push(edge.to); }
      const previous = new Map([[selected, null]]);
      const queue = [selected];
      for (let index = 0; index < queue.length && !previous.has(target); index++) for (const next of adjacency.get(queue[index]) ?? []) if (!previous.has(next)) { previous.set(next, queue[index]); queue.push(next); }
      if (previous.has(target)) { routePath = []; for (let current = target; current !== null; current = previous.get(current)) routePath.unshift(current); }
    }
  } else if (operation === 'explain') {
    assert(options.from ?? options.query, 'Graph explain requires a source path');
    edges = graph.edges.filter(edge => edge.from === selected || edge.to === selected);
    matches = selected ? [{ path: selected }] : [];
  } else if (operation === 'affected') {
    assert(options.from ?? options.query, 'Graph affected requires a source path');
    const visited = new Set(selected ? [selected] : []);
    const queue = [...visited];
    const incoming = new Map();
    for (const edge of graph.edges) { if (!incoming.has(edge.to)) incoming.set(edge.to, []); incoming.get(edge.to).push(edge.from); }
    for (let index = 0; index < queue.length; index++) for (const next of incoming.get(queue[index]) ?? []) if (!visited.has(next)) { visited.add(next); queue.push(next); }
    matches = [...visited].map(value => ({ path: value }));
  } else {
    assert(typeof options.query === 'string' && options.query.length > 0 && options.query.length <= 500, 'Graph query requires 1..500 characters');
    const terms = words(options.query);
    matches = graph.nodes.filter(node => terms.every(term => node.path.toLowerCase().includes(term)));
    const matched = new Set(matches.map(node => node.path));
    edges = graph.edges.filter(edge => matched.has(edge.from) || matched.has(edge.to));
  }
  const packet = { schemaVersion: 1, status: 'current', engine: graphEngine, operation, matches: matches.slice(0, 20), edges: edges.slice(0, 30), ...(operation === 'path' ? { path: routePath } : {}), coverage: graph.coverage,
    omitted: { matches: Math.max(0, matches.length - 20), edges: Math.max(0, edges.length - 30) },
    fallback: graphFallback(routePath === null && operation === 'path' ? 'No static path was found; inspect current source and unresolved runtime connections.' : 'Confirm inferred edges in current source.', graph.scope) };
  return finish(packet, budget, ['edges', 'matches']);
}
