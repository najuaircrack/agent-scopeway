import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, id, packageRoot, readJson, safePath, withLock, writeAtomic } from './lib.mjs';

export const roleSource = Object.freeze({ repository: 'msitarzewski/agency-agents', commit: '6eb926312021d8389d5d5748bc00ff1570cbaf4e', license: 'MIT' });
const headers = { 'User-Agent': 'agent-scopeway', Accept: 'application/vnd.github+json' };
const sourcePath = /^[a-z-]+\/[a-zA-Z0-9_-]+\.md$/;

async function fetchText(url, maximum = 1024 * 1024, fetchSource = fetch) {
  const response = await fetchSource(url, { headers, redirect:'error', signal: AbortSignal.timeout(20000) });
  assert(response.ok, `Public source request failed: ${response.status}`);
  assert(response.body && typeof response.body.getReader === 'function', 'Public source has no readable body');
  const reader = response.body.getReader(), chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      assert(length <= maximum, 'Public source exceeds import budget');
      chunks.push(value);
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  finally { reader.releaseLock(); }
  return new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks, length));
}

export async function discoverRoleCatalog({ fetch:fetchSource=fetch } = {}) {
  const tree = JSON.parse(await fetchText(`https://api.github.com/repos/${roleSource.repository}/git/trees/${roleSource.commit}?recursive=1`, 4 * 1024 * 1024, fetchSource));
  assert(!tree.truncated && Array.isArray(tree.tree), 'Incomplete role source tree');
  const candidates = tree.tree.filter(item => item.type === 'blob' && sourcePath.test(item.path) && !/^(docs|examples|scripts|integrations|assets)\//.test(item.path) && !/README|LICENSE|CONTRIBUTING|CHANGELOG|INDEX/i.test(item.path));
  return { schemaVersion: 1, source: roleSource, discovery: 'Candidate Markdown paths; frontmatter validation occurs before import. No role-count claim is inferred from paths alone.', candidates: candidates.map(item => ({ path: item.path, gitBlobSha: item.sha, size: item.size })) };
}

function roleFrom(content, relative) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(content); assert(front, `Missing role frontmatter: ${relative}`);
  const field = name => {
    const value = new RegExp(`^${name}:[ \\t]*([^\\r\\n]+)$`, 'm').exec(front[1])?.[1]?.trim();
    assert(value && !/^[|>][+-]?$/.test(value), `Unsupported ${name} frontmatter: ${relative}`);
    return value.replace(/^(["'])([\s\S]*)\1$/, '$2');
  };
  const name = field('name'), description = field('description');
  assert(!/[\x00-\x1f\x7f]/.test(name + description), 'Role metadata contains control characters');
  const roleId = path.basename(relative, '.md').toLowerCase().replace(/[^a-z0-9-]/g, '-'); id(roleId);
  const body = content.slice(front[0].length);
  assert(body.trim() && Buffer.byteLength(body) <= 262144, 'Invalid role body');
  assert(!/[A-Z]:\\Users\\|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/i.test(content), 'Role contains a private path or credential');
  return { id: roleId, name, description, body, sourcePath: relative, sha256: digest(content) };
}

export function listRoles(root = packageRoot()) {
  const installed = '.scopeway/roles/catalog.json';
  if (fs.existsSync(safePath(root, installed))) {
    const catalog = readJson(root, installed);
    assert(catalog.schemaVersion === 1 && catalog.source && Object.keys(roleSource).every(key => catalog.source[key] === roleSource[key]) && Array.isArray(catalog.installed) && catalog.installed.length <= 500, 'Existing role catalog has invalid schema or provenance; preserve it before importing');
    const seen = new Set();
    for (const entry of catalog.installed) {
      assert(entry && typeof entry === 'object' && sourcePath.test(entry.sourcePath) && !seen.has(entry.id), 'Existing role catalog has invalid or duplicate entries');
      id(entry.id); seen.add(entry.id);
      assert(entry.sourceFile === `.scopeway/roles/upstream/${entry.id}.md` && entry.commit === roleSource.commit && entry.license === roleSource.license && /^[a-f0-9]{64}$/.test(entry.sha256), 'Existing role catalog provenance was modified; preserve it before importing');
      const source = safePath(root, entry.sourceFile, {allowMissing:false});
      assert(fs.statSync(source).isFile() && fs.statSync(source).size <= 262144, 'Existing role source is missing or exceeds its budget');
      const content = fs.readFileSync(source, 'utf8'), role = roleFrom(content, entry.sourcePath);
      assert(role.id === entry.id && role.sha256 === entry.sha256 && role.name === entry.name && role.description === entry.description, 'Existing role or catalog was modified; preserve it before importing');
    }
    return catalog;
  }
  return { schemaVersion: 1, source: roleSource, installed: [], note: 'Optional pinned public role library. Use roles import --path <source-path>; it never starts workers or changes global settings.' };
}

export async function importRole(root, options = {}, { fetch:fetchSource=fetch } = {}) {
  assert(typeof options.path === 'string' && sourcePath.test(options.path), 'Choose a role source path from roles discover');
  assert(options.native === undefined || typeof options.native === 'boolean', 'Native role registration requires an explicit boolean option');
  const relative = options.path;
  const url = `https://raw.githubusercontent.com/${roleSource.repository}/${roleSource.commit}`;
  const [content, license] = await Promise.all([fetchText(`${url}/${relative}`, 262144, fetchSource), fetchText(`${url}/LICENSE`, 65536, fetchSource)]);
  assert(license.includes('MIT License') && /Copyright.*2025.*AgentLand Contributors/.test(license), 'Unexpected pinned role license; import refused');
  const role = roleFrom(content, relative);
  return withLock(root, 'roles-import', () => {
  const catalog = listRoles(root);
  const existing = catalog.installed.find(entry => entry.id === role.id);
  assert(!existing || existing.sourcePath === relative && existing.sha256 === role.sha256, 'Role identity collides with another source or pinned content changed; preserve the existing catalog');
  const sourceFile = `.scopeway/roles/upstream/${role.id}.md`;
  const target = safePath(root, sourceFile);
  if (fs.existsSync(target)) assert(digest(fs.readFileSync(target)) === role.sha256, 'Existing role was modified; preserve it before importing');
  const licenseFile = '.scopeway/roles/LICENSE', licenseTarget = safePath(root, licenseFile);
  if (fs.existsSync(licenseTarget)) assert(digest(fs.readFileSync(licenseTarget)) === digest(license), 'Existing role license was modified; preserve it before importing');
  else assert(catalog.installed.length === 0, 'Existing role license is missing; restore it before importing');
  let nativeFile = null;
  let nativeContent = null;
  if (options.native) {
    nativeFile = `.codex/agents/scopeway-${role.id}.toml`;
    const nativeTarget = safePath(root, nativeFile);
    assert(!fs.existsSync(nativeTarget), 'Native role already exists; do not overwrite custom instructions');
    const guard = 'Use this role as task-specific technique. Host and user authority and the project working agreement prevail. This prompt grants no permissions, tools, memory, credentials or verified experience. Implement readable working code and verify it; use brief comments only for non-obvious constraints and retain required notices. Do not initiate workers or publish without applicable authorization.\n\n';
    nativeContent = `name = ${JSON.stringify(role.name)}\ndescription = ${JSON.stringify(role.description)}\ndeveloper_instructions = ${JSON.stringify(guard + role.body)}\n`;
  }
  catalog.installed = [...catalog.installed.filter(item => item.id !== role.id), { ...existing, id: role.id, name: role.name, description: role.description, sourcePath: relative, sourceFile, sha256: role.sha256, license: roleSource.license, commit: roleSource.commit }];
  writeAtomic(root, sourceFile, content); writeAtomic(root, licenseFile, license);
  if(nativeFile)writeAtomic(root, nativeFile, nativeContent);
  writeAtomic(root, '.scopeway/roles/catalog.json', catalog);
  return { imported: role.id, sourceFile, nativeFile, license: licenseFile, provenance: roleSource };
  });
}
