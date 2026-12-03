import fs from 'node:fs';
import path from 'node:path';
import { assert, digest, packageRoot, readJson } from './lib.mjs';
import { loadConfig } from './config.mjs';

export function validateRulePack(pack) {
  assert(pack?.schemaVersion === 1 && /^[a-z][a-z0-9-]+$/.test(pack.id) && typeof pack.title === 'string', 'Invalid rule pack identity');
  assert(Array.isArray(pack.sources) && Array.isArray(pack.rules) && pack.rules.length > 0, 'Rule pack needs sources and rules');
  const sourceIds = new Set(pack.sources.map(source => source.id));
  const ids = new Set();
  for (const rule of pack.rules) {
    assert(typeof rule.id === 'string' && /^[A-Z]+-\d{3}$/.test(rule.id) && !ids.has(rule.id), 'Invalid or duplicate rule id');
    ids.add(rule.id);
    assert(['required','recommended'].includes(rule.level), `Invalid rule level ${rule.id}`);
    assert(Array.isArray(rule.appliesTo) && rule.appliesTo.every(tag => typeof tag === 'string'), `Missing applicability ${rule.id}`);
    for (const field of ['title','when','instruction','verify']) assert(typeof rule[field] === 'string' && rule[field].trim(), `Missing ${field} ${rule.id}`);
    assert(Array.isArray(rule.sources) && rule.sources.every(source => sourceIds.has(source)), `Unknown source ${rule.id}`);
  }
  return pack;
}

export function listRulePacks(root = packageRoot()) {
  const directory = path.join(packageRoot(), 'rules');
  return fs.readdirSync(directory).filter(file => file.endsWith('.json') && file !== 'catalog.json').sort().map(file => validateRulePack(readJson(directory, file)));
}

export function selectRules(root, tags = [], options = {}) {
  const selected = options.packs ?? loadConfig(root).rules?.selected;
  const wanted = new Set(tags.map(tag => String(tag).toLowerCase()));
  const packs = listRulePacks(root).filter(pack => !selected || selected.includes(pack.id));
  const results = packs.flatMap(pack => pack.rules.filter(rule => rule.appliesTo.some(tag => ['all','any','coding','general'].includes(tag.toLowerCase()) || wanted.has(tag.toLowerCase()))).map(rule => ({ pack: pack.id, ...rule })));
  return { schemaVersion: 1, tags: [...wanted], packs: packs.map(pack => pack.id), rules: results, count: results.length, note: 'Applicability remains conditional on each rule.when; host and user authority prevail. Comment count is not a quality metric.' };
}

export function verifyRules(root = packageRoot()) {
  const packs = listRulePacks(root);
  const ids = packs.flatMap(pack => pack.rules.map(rule => rule.id));
  assert(ids.length === new Set(ids).size, 'Rule ids must be globally unique');
  return { passed: true, packs: packs.length, rules: ids.length, sha256: digest(JSON.stringify(packs)) };
}
