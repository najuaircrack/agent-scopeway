import fs from 'node:fs';
import path from 'node:path';
import { packageRoot, safePath, walk } from './lib.mjs';
import { loadConfig } from './config.mjs';
import { verifyRules } from './rules.mjs';
import { execute } from './commands.mjs';
import { schemaStructureErrors } from './schema.mjs';

export async function doctor(root) {
  const probes = [];
  for (const executable of ['git','codex']) {
    try {
      const result = await execute(executable, ['--version'], { cwd: root, timeoutMs: 10000, maxOutputBytes: 4096 });
      probes.push({ executable, available: result.exitCode === 0, version: result.output.trim(), required: executable === 'git' ? 'recommended' : 'optional' });
    } catch (error) { probes.push({ executable, available:false, reason:error.message, required:'optional' }); }
  }
  return { schemaVersion:1, node:process.version, nodeSupported:Number(process.versions.node.split('.')[0]) >= 22, platform:process.platform, installed:fs.existsSync(safePath(root,'.scopeway/install.json')), tools:probes, note:'A client version probe is not a successful model session, browser check or production observation.' };
}

function verifyLinks(sourceRoot, files) {
  const errors = [];
  for (const relative of files.filter(file => file.endsWith('.md'))) {
    const text = fs.readFileSync(safePath(sourceRoot,relative),'utf8');
    for (const match of text.matchAll(/\[[^\]\n]+\]\(([^\s)]+)(?:\s+"[^"\n]*")?\)/g)) {
      const target = match[1].replace(/^<|>$/g,'').split('#')[0];
      if (!target || /^(?:https?:|mailto:|urn:|app:|plugin:)/i.test(target) || target.includes('<')) continue;
      let absolute;
      try { absolute = path.resolve(path.dirname(safePath(sourceRoot,relative)), decodeURIComponent(target)); }
      catch { errors.push({file:relative,target,reason:'Invalid link encoding'}); continue; }
      if (!fs.existsSync(absolute)) errors.push({file:relative,target,reason:'Missing local link'});
    }
  }
  return errors;
}

export async function verify(root, options = {}) {
  const errors = [], checks = [];
  try { loadConfig(root); checks.push({name:'configuration',passed:true}); } catch(error) { errors.push({name:'configuration',message:error.message}); }
  try { const result = verifyRules(); checks.push({name:'rule packs',passed:true,...result}); } catch(error) { errors.push({name:'rule packs',message:error.message}); }
  try {
    const {verifySkills} = await import('./skills.mjs'); const result = await verifySkills(root,{all:Boolean(options.all)});
    checks.push({name:'skills',passed:result.ok ?? result.passed,...result});
    if (!(result.ok ?? result.passed)) errors.push({name:'skills',message:JSON.stringify(result.errors)});
  } catch(error) { errors.push({name:'skills',message:error.message}); }
  try {
    const {listTasks} = await import('./tasks.mjs'); const tasks = listTasks(root);
    checks.push({name:'task records',passed:true,count:tasks.length});
  } catch(error) { errors.push({name:'task records',message:error.message}); }
  try {
    const loaderFile = safePath(root,'tools/scopeway.mjs');
    const installed = fs.existsSync(safePath(root,'.scopeway/install.json')) || fs.existsSync(safePath(root,'.scopeway/runtime')) ||
      fs.existsSync(loaderFile) && fs.statSync(loaderFile).size < 4096 && fs.readFileSync(loaderFile,'utf8').includes('.scopeway/runtime/bin/scopeway.mjs');
    if (installed) {
      const { verifyInstall } = await import('./install.mjs');
      const result = verifyInstall(root);
      checks.push({name:'managed installation',passed:result.passed,version:result.package?.version,managedEntries:result.managedEntries});
      errors.push(...result.errors.map(error=>({name:'managed installation',...error})));
    }
  } catch(error) { errors.push({name:'managed installation',message:error.message}); }
  const sourceRoot = packageRoot();
  try {
    const directory = safePath(sourceRoot, 'schemas', { allowMissing: false });
    const schemas = fs.readdirSync(directory).filter(file => file.endsWith('.schema.json'));
    const structureErrors = schemas.flatMap(file => schemaStructureErrors(JSON.parse(fs.readFileSync(safePath(directory, file), 'utf8')))
      .map(error => ({ file: `schemas/${file}`, ...error })));
    checks.push({ name: 'JSON Schema structure', passed: structureErrors.length === 0, count: schemas.length });
    errors.push(...structureErrors.map(error => ({ name: 'JSON Schema structure', ...error })));
  } catch (error) { errors.push({ name: 'JSON Schema structure', message: error.message }); }
  if (options.full || path.resolve(root) === sourceRoot) {
    const files = walk(sourceRoot,'',{exclude:['.git','.work','.scopeway','node_modules'],maximum:20000});
    const links = verifyLinks(sourceRoot,files);
    checks.push({name:'local documentation links',passed:links.length === 0,count:files.filter(file=>file.endsWith('.md')).length});
    errors.push(...links.map(value=>({name:'documentation',...value})));
    for (const file of files.filter(file=>file.endsWith('.json'))) {
      try { JSON.parse(fs.readFileSync(safePath(sourceRoot,file),'utf8')); }
      catch(error) { errors.push({name:'JSON syntax',file,message:error.message}); }
    }
  }
  return {schemaVersion:1,passed:errors.length===0,checks,errors,limitations:['Schema structure checks resolve local references and directly forbidden required properties; they are not full JSON Schema validation.', 'Metadata checks do not establish application behavior, native host discovery, authenticated evidence or performance improvement.']};
}
