import fs from 'node:fs';
import path from 'node:path';
import { assert, exists, id, matchesGlob, nonempty, packageRoot, readJson, readText, safePath, slash, writeAtomic } from './lib.mjs';

const BLUEPRINTS_DIR = '.scopeway/blueprints';

function stringList(values, label, { required = false, max = 30 } = {}) {
  if (values === undefined) {
    assert(!required, `Missing ${label}`);
    return [];
  }
  assert(Array.isArray(values) && values.length <= max, `Invalid ${label}`);
  if (required) assert(values.length > 0, `${label} requires at least one entry`);
  return values.map(item => nonempty(item, label, 500));
}

function validateSources(values) {
  if (values === undefined) return [];
  assert(Array.isArray(values) && values.length <= 20, 'Invalid blueprint sources');
  return values.map(entry => {
    assert(entry && typeof entry === 'object' && !Array.isArray(entry), 'Invalid blueprint source entry');
    const title = nonempty(entry.title, 'source title', 200);
    const url = nonempty(entry.url, 'source url', 500);
    const parsed = new URL(url);
    assert(parsed.protocol === 'https:', `Blueprint source must use https: ${url}`);
    return { title, url };
  });
}

export function validateBlueprint(spec) {
  assert(spec && typeof spec === 'object' && !Array.isArray(spec), 'Blueprint must be an object');
  const blueprintId = id(spec.id, 'blueprint id');
  const title = nonempty(spec.title, 'blueprint title', 160);
  const files = stringList(spec.files, 'blueprint file globs', { required: true, max: 30 }).map(slash);
  const example = spec.example ? slash(nonempty(spec.example, 'example file path', 300)) : null;
  const companions = stringList(spec.companions, 'blueprint companion files').map(slash);
  const why = spec.why ? nonempty(spec.why, 'architectural rationale', 1000) : null;
  const rules = stringList(spec.rules, 'blueprint rules', { max: 30 });
  const avoid = stringList(spec.avoid, 'blueprint anti-patterns', { max: 30 });
  const sources = validateSources(spec.sources);
  const author = spec.author ? nonempty(spec.author, 'author', 100) : null;
  assert(example || rules.length > 0, 'Blueprint needs an example file or at least one concrete rule');
  return {
    schemaVersion: 2,
    id: blueprintId,
    title,
    files,
    example,
    ...(companions.length ? { companions } : {}),
    why,
    rules,
    avoid,
    ...(sources.length ? { sources } : {}),
    author,
    updatedAt: spec.updatedAt ?? new Date().toISOString()
  };
}

export function addBlueprint(root, spec) {
  const blueprint = validateBlueprint({ ...spec, updatedAt: new Date().toISOString() });
  if (blueprint.example) {
    safePath(root, blueprint.example, { allowMissing: false });
  }
  for (const file of blueprint.companions ?? []) safePath(root, file, { allowMissing: false });
  const relative = `${BLUEPRINTS_DIR}/${blueprint.id}.json`;
  writeAtomic(root, relative, blueprint);
  return { schemaVersion: 2, saved: relative, blueprint };
}

export function listBlueprints(root) {
  const directory = safePath(root, BLUEPRINTS_DIR);
  if (!exists(directory)) return { schemaVersion: 2, blueprints: [] };
  const files = fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort();
  const blueprints = files.map(name => {
    const bp = validateBlueprint(readJson(root, `${BLUEPRINTS_DIR}/${name}`));
    return {
      id: bp.id,
      title: bp.title,
      files: bp.files,
      example: bp.example,
      rulesCount: bp.rules.length,
      avoidCount: bp.avoid.length,
      sourcesCount: bp.sources?.length ?? 0
    };
  });
  return { schemaVersion: 2, blueprints };
}

export function showBlueprint(root, blueprintId, { includeCode = true, maxLines = 150 } = {}) {
  const cleanId = id(blueprintId, 'blueprint id');
  const relative = `${BLUEPRINTS_DIR}/${cleanId}.json`;
  const blueprint = validateBlueprint(readJson(root, relative));
  let exampleCode = null;
  let exampleTruncated = false;
  if (includeCode && blueprint.example && exists(safePath(root, blueprint.example))) {
    const lines = readText(root, blueprint.example).split(/\r?\n/);
    exampleTruncated = lines.length > maxLines;
    exampleCode = lines.slice(0, maxLines).join('\n');
  }
  return {
    schemaVersion: 2,
    blueprint,
    ...(exampleCode !== null ? { exampleCode, exampleTruncated } : {})
  };
}

export function matchBlueprints(root, targetFiles) {
  assert(Array.isArray(targetFiles) && targetFiles.length > 0, 'Provide at least one target file');
  const directory = safePath(root, BLUEPRINTS_DIR);
  if (!exists(directory)) {
    return {
      schemaVersion: 2,
      files: targetFiles.map(slash),
      matches: [],
      guidance: 'No blueprints recorded yet. Save one with `npx scopeway blueprint add` or install a starter pack with `npx scopeway blueprint use <preset>`.'
    };
  }
  const normalizedTargets = targetFiles.map(file => slash(file).replace(/^\.\//, ''));
  const all = fs
    .readdirSync(directory)
    .filter(name => name.endsWith('.json'))
    .sort()
    .map(name => validateBlueprint(readJson(root, `${BLUEPRINTS_DIR}/${name}`)));

  const matches = [];
  for (const bp of all) {
    const matchedFiles = normalizedTargets.filter(file => bp.files.some(pattern => matchesGlob(file, pattern)));
    if (matchedFiles.length > 0) {
      matches.push({
        id: bp.id,
        title: bp.title,
        matchedFiles,
        example: bp.example,
        ...(bp.companions?.length ? { companions: bp.companions } : {}),
        ...(bp.companions?.length ? { companions: bp.companions } : {}),
        why: bp.why,
        rules: bp.rules,
        avoid: bp.avoid,
        ...(bp.sources?.length ? { sources: bp.sources } : {}),
        showCommand: `npx scopeway blueprint show ${bp.id}`
      });
    }
  }
  return {
    schemaVersion: 2,
    files: normalizedTargets,
    matches,
    guidance: matches.length
      ? 'Read the reference example file(s) and match their exact structure, naming, and error handling.'
      : 'No matching blueprint for these files. Keep changes consistent with neighboring code.'
  };
}

export function removeBlueprint(root, blueprintId) {
  const cleanId = id(blueprintId, 'blueprint id');
  const relative = `${BLUEPRINTS_DIR}/${cleanId}.json`;
  const target = safePath(root, relative);
  const removed = exists(target);
  if (removed) fs.unlinkSync(target);
  return { schemaVersion: 2, id: cleanId, removed };
}

export function listPresets() {
  const presetsRoot = path.join(packageRoot(), 'presets');
  if (!exists(presetsRoot)) return { schemaVersion: 2, presets: [] };
  const files = fs.readdirSync(presetsRoot).filter(name => name.endsWith('.json')).sort();
  const presets = files.map(name => {
    const bp = validateBlueprint(readJson(packageRoot(), `presets/${name}`));
    return {
      id: bp.id,
      title: bp.title,
      files: bp.files,
      example: bp.example,
      sources: bp.sources ?? []
    };
  });
  return { schemaVersion: 2, presets };
}

export function usePreset(root, presetId, { force = false } = {}) {
  const cleanId = id(presetId, 'preset id');
  const pkgRoot = packageRoot();
  const presetFile = `presets/${cleanId}.json`;
  assert(exists(safePath(pkgRoot, presetFile)), `Unknown blueprint preset: ${cleanId}`);
  const preset = validateBlueprint(readJson(pkgRoot, presetFile));

  const targetBlueprint = `${BLUEPRINTS_DIR}/${cleanId}.json`;
  assert(force || !exists(safePath(root, targetBlueprint)), `Blueprint already exists: ${cleanId} (pass --force to overwrite)`);

  const files = [preset.example, ...(preset.companions ?? [])].filter(Boolean).map(file => {
    assert(file.startsWith('examples/'), `Preset reference must be in examples/: ${file}`);
    return { target: `${BLUEPRINTS_DIR}/${file}`, content: readText(pkgRoot, `presets/${file}`) };
  });
  for (const { target, content } of files) {
    if (exists(safePath(root, target)) && readText(root, target) === content) continue;
    assert(force || !exists(safePath(root, target)), `Preset file already exists: ${target} (pass --force to overwrite)`);
  }
  for (const { target, content } of files) {
    if (!exists(safePath(root, target)) || readText(root, target) !== content) writeAtomic(root, target, content);
  }
  const installedExample = preset.example ? files[0].target : null;

  const saved = {
    ...preset,
    example: installedExample,
    ...(preset.companions?.length ? { companions: files.slice(preset.example ? 1 : 0).map(file => file.target) } : {}),
    updatedAt: new Date().toISOString()
  };
  writeAtomic(root, targetBlueprint, saved);
  return {
    schemaVersion: 2,
    preset: cleanId,
    saved: targetBlueprint,
    example: installedExample,
    blueprint: saved
  };
}
