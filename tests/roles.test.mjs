import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {discoverRoleCatalog,importRole,listRoles,roleSource} from '../src/roles.mjs';
import {digest,packageRoot,safePath} from '../src/lib.mjs';

const license = 'MIT License\n\nCopyright (c) 2025 AgentLand Contributors\n\nPermission is hereby granted to use this synthetic test fixture.\n';
const rolePath = 'engineering/synthetic-reviewer.md';
const content = '---\nname: Synthetic reviewer\ndescription: Review the current patch\n---\nInspect current code and report observed behavior.\n';

function fixture(t) {
  const base = safePath(packageRoot(),'.work/roles-tests');
  fs.mkdirSync(base,{recursive:true});
  const root = fs.mkdtempSync(path.join(base,'case-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.equal(path.dirname(resolved),fs.realpathSync(base));
    assert.match(path.basename(resolved),/^case-[a-z0-9]+$/i);
    fs.rmSync(resolved,{recursive:true,force:true});
  });
  return root;
}

function source(role = content, notices = license) {
  return {fetch:async(url,options) => {
    assert.equal(options.redirect,'error');
    assert.equal(url.startsWith(`https://raw.githubusercontent.com/${roleSource.repository}/${roleSource.commit}/`),true);
    return new Response(url.endsWith('/LICENSE') ? notices : role);
  }};
}

function files(root) {
  const output = {};
  const visit = directory => {
    for(const item of fs.readdirSync(directory,{withFileTypes:true})) {
      const file = path.join(directory,item.name);
      if(item.isDirectory())visit(file);
      else output[path.relative(root,file).replaceAll('\\','/')] = fs.readFileSync(file,'utf8');
    }
  };
  visit(root);
  return output;
}

test('pinned role import preserves source, license and opt-in authority guard without changing project settings', async t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root,'.codex'),{recursive:true});
  fs.writeFileSync(path.join(root,'.codex/config.toml'),'project_setting = "preserve"\n');
  const result = await importRole(root,{path:rolePath,native:true},source());
  assert.equal(fs.readFileSync(path.join(root,result.sourceFile),'utf8'),content);
  assert.equal(fs.readFileSync(path.join(root,result.license),'utf8'),license);
  assert.equal(fs.readFileSync(path.join(root,'.codex/config.toml'),'utf8'),'project_setting = "preserve"\n');
  const entry = listRoles(root).installed[0];
  assert.equal(entry.sha256,digest(content));
  assert.equal(entry.commit,roleSource.commit);
  const native = fs.readFileSync(path.join(root,result.nativeFile),'utf8');
  assert.match(native,/Host and user authority and the project working agreement prevail/);
  assert.match(native,/Do not initiate workers or publish without applicable authorization/);
  assert.equal(Object.keys(files(root)).length,5);
});

test('native target collisions reject before any role files or catalog changes', async t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root,'.codex/agents'),{recursive:true});
  fs.writeFileSync(path.join(root,'.codex/agents/scopeway-synthetic-reviewer.toml'),'custom role\n');
  const before = files(root);
  await assert.rejects(importRole(root,{path:rolePath,native:true},source()),/Native role already exists/);
  assert.deepEqual(files(root),before);
});

test('modified source, license and provenance catalog prevent unrelated imports without mutation', async t => {
  const mutations = [
    ['.scopeway/roles/upstream/synthetic-reviewer.md',text=>text+'Local customization\n'],
    ['.scopeway/roles/LICENSE',text=>text+'Local notice\n'],
    ['.scopeway/roles/catalog.json',text=>{const value=JSON.parse(text);value.installed[0].commit='0'.repeat(40);return JSON.stringify(value);}],
    ['.scopeway/roles/catalog.json',text=>{const value=JSON.parse(text);value.installed[0].name='Changed metadata';return JSON.stringify(value);}]
  ];
  for(const [relative,change] of mutations) {
    const root = fixture(t);
    await importRole(root,{path:rolePath},source());
    const file = path.join(root,relative);
    fs.writeFileSync(file,change(fs.readFileSync(file,'utf8')));
    const before = files(root);
    await assert.rejects(importRole(root,{path:'engineering/another-reviewer.md'},source()),/modified|provenance/);
    assert.deepEqual(files(root),before);
  }
});

test('repeat filesystem imports preserve existing metadata and never create native agents implicitly', async t => {
  const root = fixture(t);
  await importRole(root,{path:rolePath},source());
  const before = files(root);
  await importRole(root,{path:rolePath},source());
  assert.deepEqual(files(root),before);
  assert.equal(fs.existsSync(path.join(root,'.codex')),false);
  await assert.rejects(importRole(root,{path:'../outside.md'},source()),/source path/);
  await assert.rejects(importRole(root,{path:rolePath,native:'false'},source()),/boolean/);
});

test('a normalized identifier cannot replace a different imported source path', async t => {
  const root = fixture(t);
  await importRole(root,{path:rolePath},source());
  const before = files(root);
  await assert.rejects(importRole(root,{path:'design/synthetic_reviewer.md'},source()),/identity collides/);
  assert.deepEqual(files(root),before);
});

test('untrusted source validation and network errors leave repository files untouched', async t => {
  const root = fixture(t);
  for(const options of [
    source(content,'Different license'),
    source('---\nname:\ndescription: Invalid metadata\n---\nBody\n'),
    source(content.replace('Inspect current code','BEGIN PRIVATE KEY placeholder')),
    {fetch:async()=>new Response('no',{status:403})},
    source(content+'x'.repeat(262144))
  ]) {
    await assert.rejects(importRole(root,{path:rolePath},options));
    assert.deepEqual(files(root),{});
  }
});

test('catalog discovery reports pinned valid candidate paths and rejects incomplete source inventories', async () => {
  const fetch = async url => {
    assert.equal(url,`https://api.github.com/repos/${roleSource.repository}/git/trees/${roleSource.commit}?recursive=1`);
    return new Response(JSON.stringify({truncated:false,tree:[
      {type:'blob',path:rolePath,sha:'a'.repeat(40),size:100},
      {type:'blob',path:'docs/readme.md'}, {type:'blob',path:'engineering/README.md'},
      {type:'blob',path:'engineering/../../outside.md'}
    ]}));
  };
  const catalog = await discoverRoleCatalog({fetch});
  assert.deepEqual(catalog.candidates.map(entry=>entry.path),[rolePath]);
  await assert.rejects(discoverRoleCatalog({fetch:async()=>new Response(JSON.stringify({truncated:true,tree:[]}))}),/Incomplete/);
});
