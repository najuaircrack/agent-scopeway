import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, exists, finiteInteger, packageRoot, readJson, readText, rootOf, safePath } from './lib.mjs';
import { designSkillIds, loadConfig } from './config.mjs';

const skillId = /^[a-z][a-z0-9-]{0,62}$/;
const hash = /^[a-f0-9]{64}$/;

export const toolkitDiscovery = {
  path: '.agents/skills/scopeway-toolkit/SKILL.md',
  name: 'scopeway-toolkit',
  description: 'Use this repository\'s Scopeway toolkit for scoped implementation, debugging, testing, review or task continuation; load only skills relevant to the current request.'
};

export function toolkitEntrypoint() {
  return `---
name: ${toolkitDiscovery.name}
description: ${JSON.stringify(toolkitDiscovery.description)}
---

For new substantial work, run \`node tools/scopeway.mjs route --file <path> --phase inspect\`. Read the scoped instructions and note the registered checks. Load an applicable skill with \`node tools/scopeway.mjs skills show <id>\`.

For interrupted work, use \`node tools/scopeway.mjs status --details\` to find the task if its ID is unknown, then \`node tools/scopeway.mjs resume <id> --full\`.

For new or substantially redesigned interfaces, follow \`design brief\` before choosing a composition and inspect the actual rendered journey before handoff.

For a known small local change, inspect the diff, nearest instructions, affected source, callers and tests, then use the ordinary check. Repository instructions and current user authority govern all actions.
`;
}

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

function textSupport(relative) {
  return typeof relative === 'string' && relative.split('/').every(part => /^[\w-][\w.-]*$/.test(part)) &&
    (['.md', '.txt'].includes(path.posix.extname(relative)) || ['LICENSE', 'NOTICE', 'COPYING', 'COPYRIGHT'].includes(path.posix.basename(relative)));
}

export function validateSkillCatalog(catalog) {
  assert(catalog?.schemaVersion === 1, `Unsupported skill catalog version: ${catalog?.schemaVersion}`);
  assert(Array.isArray(catalog.skills) && catalog.skills.length <= 1000, 'Invalid skill catalog entries');
  const seen = new Set();
  for (const entry of catalog.skills) {
    assert(entry && typeof entry.id === 'string' && skillId.test(entry.id), 'Invalid skill id');
    assert(entry.id !== 'toolkit', 'The toolkit skill id is reserved for native discovery');
    assert(!seen.has(entry.id), `Duplicate skill id: ${entry.id}`);
    seen.add(entry.id);
    assert(entry.path === `${entry.id}/SKILL.md`, `Invalid skill entry path: ${entry.id}`);
    assert(typeof entry.description === 'string' && entry.description.length > 0 && entry.description.length <= 2000, `Invalid skill description: ${entry.id}`);
    stringList(entry.tags, `Invalid skill tags: ${entry.id}`);
    assert(entry.tags.every(tag => skillId.test(tag)), `Invalid skill tags: ${entry.id}`);
    if (entry.triggers !== undefined) {
      stringList(entry.triggers, `Invalid skill triggers: ${entry.id}`);
      assert(entry.triggers.every(trigger => trigger.length <= 120), `Skill trigger exceeds its bound: ${entry.id}`);
    }
    assert(hash.test(entry.sha256), `Invalid skill hash: ${entry.id}`);
    assert(typeof entry.license === 'string' && entry.license.length > 0, `Missing skill license: ${entry.id}`);
    assert(['original', 'imported', 'adapted'].includes(entry.origin), `Invalid skill origin: ${entry.id}`);
    const paths = new Map([[entry.path.toLowerCase(), entry.path]]);
    if (entry.files !== undefined) {
      assert(Array.isArray(entry.files) && entry.files.length <= 1000, `Invalid supporting files: ${entry.id}`);
      for (const file of entry.files) {
        assert(file && textSupport(file.path) && file.path.startsWith(`${entry.id}/`) && hash.test(file.sha256), `Invalid supporting skill text file: ${entry.id}`);
        const key = file.path.toLowerCase();
        assert(!paths.has(key), `Duplicate supporting file: ${entry.id}`);
        paths.set(key, file.path);
      }
    }
    if (entry.notices !== undefined) {
      stringList(entry.notices, `Invalid skill notices: ${entry.id}`);
      assert(entry.notices.every(notice => notice !== entry.path && paths.get(notice.toLowerCase()) === notice), `Skill notices require matching supporting file hashes: ${entry.id}`);
    }
    if (entry.origin !== 'original') {
      const provenance = entry.provenance;
      assert(provenance && typeof provenance.url === 'string' && /^https:\/\//.test(provenance.url), `Missing upstream URL: ${entry.id}`);
      assert(typeof provenance.revision === 'string' && provenance.revision.length > 0 && !['main', 'master', 'latest', 'HEAD'].includes(provenance.revision), `Missing immutable upstream revision: ${entry.id}`);
      assert(typeof provenance.path === 'string' && provenance.path.length > 0 && hash.test(provenance.sha256), `Missing upstream file identity: ${entry.id}`);
      stringList(entry.notices, `Missing imported notices: ${entry.id}`);
      assert(entry.notices.length > 0, `Missing imported notices: ${entry.id}`);
      assert(typeof entry.adaptation === 'string' && entry.adaptation.length > 0, `Missing adaptation record: ${entry.id}`);
    }
  }
  assert(textSupport(catalog.licenseFile) && !catalog.licenseFile.includes('/') && hash.test(catalog.licenseSha256), 'Missing or invalid skill collection license identity');
  return catalog;
}

function resolveSkills(root, options) {
  const project = rootOf(root);
  const source = sourceAt(project);
  const catalog = validateSkillCatalog(readJson(source.root, 'catalog.json'));
  const selected = stringList(loadConfig(project).skills.selected, 'Invalid selected skills');
  const available = new Set(catalog.skills.map(entry => entry.id));
  for (const id of selected) assert(available.has(id), `Unknown selected skill: ${id}`);
  const requested = options.ids === undefined ? null : stringList(options.ids, 'Invalid requested skills');
  if (requested) for (const id of requested) assert(available.has(id), `Unknown requested skill: ${id}`);
  const tags = options.tags === undefined ? null : stringList(options.tags, 'Invalid skill tags');
  assert(options.category === undefined || options.category === 'design', 'Unknown skill category');
  const entries = catalog.skills.filter(entry => (requested ? requested.includes(entry.id) : options.all || selected.includes(entry.id)) &&
    (!tags?.length || entry.tags.some(tag => tags.includes(tag))) && (!options.category || designSkillIds.includes(entry.id)));
  return { project, source, catalog, selected, entries };
}

function frontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert(match, 'Missing skill frontmatter');
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^(name|description|license): +(\S.*?) *$/);
    assert(field, 'Skill frontmatter can only declare single-line name, description and license strings');
    assert(!Object.hasOwn(fields, field[1]), `Duplicate skill frontmatter: ${field[1]}`);
    const value = field[2];
    if (value.startsWith('"')) fields[field[1]] = JSON.parse(value);
    else if (/^'(?:[^']|'')*'$/.test(value)) fields[field[1]] = value.slice(1, -1).replace(/''/g, "'");
    else {
      assert(/^[a-z][^\r\n]*$/i.test(value) && !/\s#|:(?:\s|$)/.test(value) && !/^(?:true|false|null|yes|no|on|off)$/i.test(value),
        'Expected a plain or quoted skill metadata string');
      fields[field[1]] = value;
    }
    assert(typeof fields[field[1]] === 'string' && fields[field[1]].trim() && !/[\x00-\x1f\x7f]/.test(fields[field[1]]), 'Invalid skill metadata string');
  }
  return { fields, body: text.slice(match[0].length) };
}

export function validateSkillInstructions(entry, text) {
  const { fields, body } = frontmatter(text);
  assert(fields.name === entry.id, 'Skill frontmatter name differs from catalog');
  assert(fields.description === entry.description, 'Skill frontmatter description differs from catalog');
  assert(fields.license === entry.license, 'Skill frontmatter license differs from catalog');
  assert(body.trim(), 'Missing skill instructions');
  assert(!/![ \t]*`/.test(body), `Skill cannot use dynamic command expansion: ${entry.id}`);
  if (entry.origin === 'original' && designSkillIds.includes(entry.id)) {
    assert(entry.origin === 'original' && entry.license === 'MIT' && !entry.files?.length && !entry.notices?.length,
      `Design skill must be original instruction-only content: ${entry.id}`);
  }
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

function reference(root, file) {
  const relative = path.relative(rootOf(root), file).replaceAll('\\', '/');
  return relative === '..' || relative.startsWith('../') || path.isAbsolute(relative) ? file : relative;
}

export function skillIndex(root, options = {}) {
  const result = listSkills(root, options);
  return { schemaVersion: 1, kind: 'skill-index', source: result.source, count: result.skills.length,
    skills: result.skills.map(({ id, description, origin }) => ({ id, description, origin })),
    load: 'skills show <id>', expand: 'skills list --full', note: 'Metadata only; no skill bodies were loaded or certified.' };
}

export function readSkill(root, id) {
  assert(typeof id === 'string' && skillId.test(id), 'Invalid skill id');
  const checked = verifySkills(root, { ids: [id] });
  assert(checked.ok, `Skill integrity failed: ${checked.errors.map(error => error.message).join('; ')}`);
  const { skills } = listSkills(root, { ids: [id] });
  const entry = skills[0];
  const instructions = readText(rootOf(path.dirname(entry.path)), path.basename(entry.path));
  assert(digest(Buffer.from(instructions)) === entry.sha256, 'Skill changed while loading');
  return { schemaVersion: 1, kind: 'loaded-skill', id, reference: reference(root, entry.path), license: entry.license, origin: entry.origin,
    ...(entry.provenance ? { provenance: entry.provenance, adaptation: entry.adaptation } : {}),
    sha256: entry.sha256, instructions, note: 'Verified bytes and metadata; this is not a security verdict or proof of live agent behavior.' };
}

const normalize = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const terms = value => new Set(normalize(value).split(' ').filter(Boolean).map(term => term.length > 4 && term.endsWith('s') && !term.endsWith('ss') ? term.slice(0,-1) : term));

export function matchSkills(root, options = {}) {
  assert(typeof options.query === 'string' && options.query.trim() && options.query.length <= 1000, 'Skill query must be 1..1000 characters');
  const limit = finiteInteger(Number(options.limit ?? 3), 'skill match limit', 1, 10);
  const query = normalize(options.query), queryTerms = terms(options.query);
  const result = listSkills(root);
  const matches = result.skills.map(entry => {
    const matchedTags = entry.tags.filter(tag => [...terms(tag)].every(term => queryTerms.has(term)));
    const matchedPhrases = (entry.triggers ?? []).filter(trigger => ` ${query} `.includes(` ${normalize(trigger)} `));
    return { id: entry.id, description: entry.description, reference: reference(root, entry.path), matchedTags, matchedPhrases,
      score: matchedTags.length + matchedPhrases.length * 10 };
  }).filter(entry => entry.score > 0).sort((a,b) => b.score - a.score || a.id.localeCompare(b.id));
  return { schemaVersion: 1, kind: 'skill-matches', query: options.query, matches: matches.slice(0,limit), omitted: Math.max(0,matches.length-limit),
    load: 'skills show <id>', note: 'Bounded keyword and phrase routing, not semantic judgment. Bodies load only when requested; no match does not require a new skill.' };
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
      if (entry.path === toolkitDiscovery.path) {
        native.mode = 'codex-toolkit-index'; native.checked++;
        try {
          const text = readText(state.project, entry.path);
          assert(hash.test(entry.new?.hash) && digest(Buffer.from(text)) === entry.new.hash, 'Native toolkit entry differs from installation receipt');
          assert(text === toolkitEntrypoint(), 'Native toolkit entry differs from the canonical dispatcher');
        } catch (error) { errors.push({ path: entry.path, message: error.message }); }
        continue;
      }
      const match = entry.path?.match(/^\.agents\/skills\/scopeway-([a-z][a-z0-9-]{0,62})\/SKILL\.md$/);
      if (!match || !state.entries.some(skill => skill.id === match[1])) continue;
      native.mode = 'codex-generated-entry';
      native.checked++;
      try {
        const text = readText(state.project, entry.path);
        assert(hash.test(entry.new?.hash), 'Missing native entry receipt identity');
        assert(digest(Buffer.from(text)) === entry.new.hash, 'Native entry differs from installation receipt');
        const { fields } = frontmatter(text);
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
      const stat = fs.lstatSync(file);
      assert(stat.isFile() && stat.nlink === 1 && stat.size <= 4 * 1024 * 1024, `Not a bounded ordinary skill file: ${relative}`);
      const bytes = fs.readFileSync(file);
      assert(digest(bytes) === expected, 'Skill file hash mismatch');
      const text = bytes.toString('utf8');
      assert(!bytes.includes(0) && Buffer.from(text, 'utf8').equals(bytes), 'Expected UTF-8 skill text');
      return text;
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
        validateSkillInstructions(entry, text);
      } catch (error) {
        errors.push({ skill: entry.id, path: entry.path, message: error.message });
      }
    }
    for (const file of entry.files ?? []) checkFile(file.path, file.sha256, entry.id);
  }
  const native = inspectNative(state, errors);
  return { ok: errors.length === 0, source: state.source.source, checked: state.entries.length, errors, warnings: [], native };
}

export function skillSuggestions(root, tags = [], options = {}) {
  stringList(tags, 'Invalid suggestion tags');
  if (tags.length === 0) return [];
  const query = ` ${normalize(options.query ?? '')} `;
  return listSkills(root).skills
    .map(({ id, description, tags: skillTags, triggers = [], selected, path: entryPath }) => ({ id, description, tags: skillTags, matchedTags: skillTags.filter(tag => tags.includes(tag)), matchedPhrases: triggers.filter(trigger => query.includes(` ${normalize(trigger)} `)), selected, path: entryPath }))
    .filter(entry => entry.matchedTags.length > 0 || entry.matchedPhrases.length > 0)
    .sort((a, b) => (b.matchedTags.length + b.matchedPhrases.length * 10) - (a.matchedTags.length + a.matchedPhrases.length * 10) || a.id.localeCompare(b.id));
}
