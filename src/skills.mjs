import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, exists, packageRoot, readJson, readText, rootOf, safePath } from './lib.mjs';
import { loadConfig } from './config.mjs';

const skillId = /^[a-z][a-z0-9-]{0,62}$/;
const hash = /^[a-f0-9]{64}$/;

function sourceAt(root) {
  const installed = safePath(root, '.scopeway/runtime/skills');
  return exists(safePath(root, '.scopeway/runtime'))
    ? { root: installed, source: 'installed' }
    : { root: path.join(packageRoot(), 'skills'), source: 'package' };
}

function stringList(value, message) {
  assert(Array.isArray(value) && value.length <= 1000 && value.every(item => typeof item === 'string' && item.length > 0), message);
  assert(new Set(value).size === value.length, message);
  return value;
}

function loadCatalog(source) {
  const catalog = readJson(source.root, 'catalog.json');
  assert(catalog?.schemaVersion === 1, `Unsupported skill catalog version: ${catalog?.schemaVersion}`);
  assert(Array.isArray(catalog.skills) && catalog.skills.length <= 1000, 'Invalid skill catalog entries');
  const seen = new Set();
  for (const entry of catalog.skills) {
    assert(entry && skillId.test(entry.id), 'Invalid skill id');
    assert(!seen.has(entry.id), `Duplicate skill id: ${entry.id}`);
    seen.add(entry.id);
    assert(entry.path === `${entry.id}/SKILL.md`, `Invalid skill entry path: ${entry.id}`);
    assert(typeof entry.description === 'string' && entry.description.length > 0 && entry.description.length <= 2000, `Invalid skill description: ${entry.id}`);
    stringList(entry.tags, `Invalid skill tags: ${entry.id}`);
    assert(entry.tags.every(tag => skillId.test(tag)), `Invalid skill tags: ${entry.id}`);
    assert(hash.test(entry.sha256), `Invalid skill hash: ${entry.id}`);
    assert(typeof entry.license === 'string' && entry.license.length > 0, `Missing skill license: ${entry.id}`);
    assert(['original', 'imported', 'adapted'].includes(entry.origin), `Invalid skill origin: ${entry.id}`);
    if (entry.origin !== 'original') {
      const provenance = entry.provenance;
      assert(provenance && typeof provenance.url === 'string' && /^https:\/\//.test(provenance.url), `Missing upstream URL: ${entry.id}`);
      assert(typeof provenance.revision === 'string' && provenance.revision.length > 0 && !['main', 'master', 'latest', 'HEAD'].includes(provenance.revision), `Missing immutable upstream revision: ${entry.id}`);
      assert(typeof provenance.path === 'string' && provenance.path.length > 0 && hash.test(provenance.sha256), `Missing upstream file identity: ${entry.id}`);
      stringList(entry.notices, `Missing imported notices: ${entry.id}`);
      assert(entry.notices.length > 0, `Missing imported notices: ${entry.id}`);
      assert(typeof entry.adaptation === 'string' && entry.adaptation.length > 0, `Missing adaptation record: ${entry.id}`);
    }
    if (entry.files !== undefined) {
      assert(Array.isArray(entry.files) && entry.files.length <= 1000, `Invalid supporting files: ${entry.id}`);
      const paths = new Set();
      for (const file of entry.files) {
        assert(file && typeof file.path === 'string' && file.path.startsWith(`${entry.id}/`) && hash.test(file.sha256), `Invalid supporting file: ${entry.id}`);
        assert(!paths.has(file.path) && file.path !== entry.path, `Duplicate supporting file: ${entry.id}`);
        paths.add(file.path);
        safePath(source.root, file.path);
      }
    }
  }
  assert(typeof catalog.licenseFile === 'string' && hash.test(catalog.licenseSha256), 'Missing skill collection license identity');
  safePath(source.root, catalog.licenseFile);
  return catalog;
}

function resolveSkills(root, options) {
  const project = rootOf(root);
  const source = sourceAt(project);
  const catalog = loadCatalog(source);
  const selected = stringList(loadConfig(project).skills.selected, 'Invalid selected skills');
  const available = new Set(catalog.skills.map(entry => entry.id));
  for (const id of selected) assert(available.has(id), `Unknown selected skill: ${id}`);
  const requested = options.ids === undefined ? null : stringList(options.ids, 'Invalid requested skills');
  if (requested) for (const id of requested) assert(available.has(id), `Unknown requested skill: ${id}`);
  const tags = options.tags === undefined ? null : stringList(options.tags, 'Invalid skill tags');
  const entries = catalog.skills.filter(entry => (requested ? requested.includes(entry.id) : options.all || selected.includes(entry.id)) && (!tags?.length || entry.tags.some(tag => tags.includes(tag))));
  return { project, source, catalog, selected, entries };
}

function frontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert(match, 'Missing skill frontmatter');
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([a-z][a-z-]*):\s*(.*?)\s*$/);
    if (!field) continue;
    assert(!Object.hasOwn(fields, field[1]), `Duplicate skill frontmatter: ${field[1]}`);
    const value = field[2];
    fields[field[1]] = value.startsWith('"') ? JSON.parse(value) : value.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
  }
  return fields;
}

export function listSkills(root, options = {}) {
  const state = resolveSkills(root, options);
  return {
    schemaVersion: 1,
    source: state.source.source,
    catalogPath: path.join(state.source.root, 'catalog.json'),
    skills: state.entries.map(entry => ({ ...entry, selected: state.selected.includes(entry.id), path: safePath(state.source.root, entry.path) }))
  };
}

function inspectNative(state, errors) {
  const native = { mode: 'filesystem', checked: 0, liveDiscovery: 'not-tested' };
  const receiptPath = safePath(state.project, '.scopeway/install.json');
  if (!exists(receiptPath)) return native;
  try {
    const receipt = readJson(state.project, '.scopeway/install.json', 128 * 1024 * 1024);
    const entries = receipt.entries ?? receipt.files ?? [];
    assert(Array.isArray(entries), 'Invalid installation receipt entries');
    for (const entry of entries) {
      const match = entry.path?.match(/^\.agents\/skills\/scopeway-([a-z][a-z0-9-]{0,62})\/SKILL\.md$/);
      if (!match || !state.entries.some(skill => skill.id === match[1])) continue;
      native.mode = 'codex-generated-entry';
      native.checked++;
      try {
        const text = readText(state.project, entry.path);
        assert(hash.test(entry.new?.hash), 'Missing native entry receipt identity');
        assert(digest(Buffer.from(text)) === entry.new.hash, 'Native entry differs from installation receipt');
        const fields = frontmatter(text);
        const canonical = state.entries.find(skill => skill.id === match[1]);
        assert(fields.name === `scopeway-${canonical.id}` && fields.description === canonical.description, 'Native skill metadata differs from canonical skill');
        assert(text.includes(`.scopeway/runtime/skills/${canonical.id}/SKILL.md`), 'Native entry does not reference canonical skill');
      } catch (error) {
        errors.push({ skill: match[1], path: entry.path, message: error.message });
      }
    }
  } catch (error) {
    errors.push({ path: '.scopeway/install.json', message: error.message });
  }
  return native;
}

export function verifySkills(root, options = {}) {
  const errors = [];
  let state;
  try { state = resolveSkills(root, options); }
  catch (error) { return { ok: false, checked: 0, errors: [{ message: error.message }], warnings: [], native: { mode: 'unknown', checked: 0, liveDiscovery: 'not-tested' } }; }
  const checkFile = (relative, expected, skill) => {
    try {
      const file = safePath(state.source.root, relative, { allowMissing: false });
      const size = fs.statSync(file).size;
      assert(size <= 4 * 1024 * 1024, `Skill file exceeds 4 MiB: ${relative}`);
      const bytes = fs.readFileSync(file);
      assert(digest(bytes) === expected, 'Skill file hash mismatch');
      return bytes.toString('utf8');
    } catch (error) {
      errors.push({ ...(skill ? { skill } : {}), path: relative, message: error.message });
      return null;
    }
  };
  checkFile(state.catalog.licenseFile, state.catalog.licenseSha256);
  for (const entry of state.entries) {
    const text = checkFile(entry.path, entry.sha256, entry.id);
    if (text !== null) {
      try {
        const fields = frontmatter(text);
        assert(fields.name === entry.id, 'Skill frontmatter name differs from catalog');
        assert(fields.description === entry.description, 'Skill frontmatter description differs from catalog');
        assert(fields.license === entry.license, 'Skill frontmatter license differs from catalog');
        assert(text.slice(text.indexOf('---', 3) + 3).trim().length > 0, 'Missing skill instructions');
      } catch (error) {
        errors.push({ skill: entry.id, path: entry.path, message: error.message });
      }
    }
    for (const file of entry.files ?? []) checkFile(file.path, file.sha256, entry.id);
    for (const notice of entry.notices ?? []) {
      try { readText(state.source.root, notice); }
      catch (error) { errors.push({ skill: entry.id, path: notice, message: error.message }); }
    }
  }
  const native = inspectNative(state, errors);
  return { ok: errors.length === 0, source: state.source.source, checked: state.entries.length, errors, warnings: [], native };
}

export function skillSuggestions(root, tags = []) {
  stringList(tags, 'Invalid suggestion tags');
  if (tags.length === 0) return [];
  return listSkills(root).skills
    .map(({ id, description, tags: skillTags, selected, path: entryPath }) => ({ id, description, tags: skillTags, matchedTags: skillTags.filter(tag => tags.includes(tag)), selected, path: entryPath }))
    .filter(entry => entry.matchedTags.length > 0)
    .sort((a, b) => b.matchedTags.length - a.matchedTags.length || a.id.localeCompare(b.id));
}
