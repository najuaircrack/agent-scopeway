import fs from 'node:fs';
import { assert, json, readText, safePath, withLock, writeAtomic } from './lib.mjs';
import { sourcePolicy } from './discovery.mjs';

const storePath = '.scopeway/design-preferences.json';
const storeLimit = 32 * 1024;
const preferenceLimit = 50;

function text(value, label, maximum) {
  assert(typeof value === 'string' && value.length > 0 && [...value].length <= maximum && value.trim() === value && !/[\x00-\x1f\x7f]/.test(value), `Invalid design preference ${label}`);
  return value;
}

function repositoryFile(value, label = 'target file') {
  text(value, label, 1000);
  assert(value.length <= 1000 && !/[\\:*?<>|]/.test(value) && value.split('/').every(part => part && part !== '.' && part !== '..' && !part.endsWith(' ') && !part.endsWith('.') && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)), `Invalid design preference ${label}`);
  return value;
}

function currentFile(root, value, policy, label = 'target file') {
  repositoryFile(value, label);
  assert(!policy.reason(value, true), `Design preference ${label} is protected, generated or historical`);
  const file = safePath(root, value);
  assert(!fs.existsSync(file) || fs.statSync(file).isFile(), `Design preference ${label} must be an exact file`);
  return value;
}

function validatePreference(value) {
  assert(value && typeof value === 'object' && !Array.isArray(value), 'Invalid design preference');
  assert(Object.keys(value).every(key => ['id', 'kind', 'area', 'instruction', 'source', 'targetFiles'].includes(key)), 'Unsupported design preference field');
  assert(['id', 'kind', 'area', 'instruction', 'source'].every(key => Object.hasOwn(value, key)), 'Missing design preference field');
  assert(typeof value.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value.id), 'Invalid design preference ID');
  assert(['prefer', 'avoid'].includes(value.kind), 'Invalid design preference kind');
  assert(['visual', 'copy', 'interaction', 'workflow', 'code'].includes(value.area), 'Invalid design preference area');
  text(value.instruction, 'instruction', 1200);
  text(value.source, 'source provenance', 500);
  let targetFiles;
  if (value.targetFiles !== undefined) {
    assert(Array.isArray(value.targetFiles) && value.targetFiles.length > 0 && value.targetFiles.length <= 20, 'Design preference targetFiles needs 1..20 exact files');
    targetFiles = Array.from(value.targetFiles, file => repositoryFile(file));
    assert(new Set(targetFiles).size === targetFiles.length, 'Duplicate design preference target file');
  }
  return {
    id: value.id,
    kind: value.kind,
    area: value.area,
    instruction: value.instruction,
    source: value.source,
    ...(targetFiles ? { targetFiles } : {})
  };
}

function readStored(root) {
  const file = safePath(root, storePath);
  if (!fs.existsSync(file)) return [];
  const raw = readText(root, storePath, storeLimit);
  const stored = JSON.parse(raw);
  assert(stored && typeof stored === 'object' && !Array.isArray(stored) && Object.keys(stored).every(key => ['schemaVersion', 'preferences'].includes(key)), 'Invalid design preference store');
  assert(stored.schemaVersion === 1 && Array.isArray(stored.preferences) && stored.preferences.length <= preferenceLimit, 'Invalid design preference store version or list');
  // Validate saved scopes lexically so later policy or layout changes cannot prevent removal.
  const preferences = stored.preferences.map(item => validatePreference(item));
  assert(new Set(preferences.map(item => item.id)).size === preferences.length, 'Duplicate design preference ID in store');
  return preferences;
}

function targetList(root, value, policy) {
  assert(Array.isArray(value) && value.length <= 100, 'targetFiles must be an array of at most 100 exact files');
  const result = Array.from(value, file => currentFile(root, file, policy, 'task target file'));
  assert(new Set(result).size === result.length, 'Duplicate task target file');
  return result;
}

export function readDesignPreferences(root, { targetFiles = [] } = {}) {
  const policy = sourcePolicy(root);
  const targets = targetList(root, targetFiles, policy);
  const preferences = readStored(root).filter(item => !item.targetFiles || item.targetFiles.some(file => targets.includes(file)));
  return { schemaVersion: 1, preferences, warnings: [] };
}

export function listDesignPreferences(root) {
  return { schemaVersion: 1, preferences: readStored(root), warnings: [] };
}

function saveStored(root, preferences) {
  const store = { schemaVersion: 1, preferences };
  assert(Buffer.byteLength(json(store)) <= storeLimit, `Design preference store exceeds ${storeLimit} bytes`);
  writeAtomic(root, storePath, store);
}

export function recordDesignPreference(root, item) {
  const policy = sourcePolicy(root);
  const preference = validatePreference(item);
  for (const file of preference.targetFiles ?? []) currentFile(root, file, policy);
  return withLock(root, 'design-preferences', () => {
    const preferences = readStored(root);
    const existing = preferences.find(candidate => candidate.id === preference.id);
    if (existing) {
      assert(JSON.stringify(existing) === JSON.stringify(preference), `Design preference ID already exists: ${preference.id}`);
      return { schemaVersion: 1, recorded: false, preference: existing };
    }
    assert(preferences.length < preferenceLimit, `Design preference store exceeds ${preferenceLimit} entries`);
    preferences.push(preference);
    saveStored(root, preferences);
    return { schemaVersion: 1, recorded: true, preference };
  });
}

export function removeDesignPreference(root, id) {
  assert(typeof id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(id), 'Invalid design preference ID');
  return withLock(root, 'design-preferences', () => {
    const preferences = readStored(root);
    const remaining = preferences.filter(item => item.id !== id);
    const removed = remaining.length !== preferences.length;
    if (removed) saveStored(root, remaining);
    return { schemaVersion: 1, removed, id };
  });
}
