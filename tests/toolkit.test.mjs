import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaults, createConfig, designSkillIds, loadConfig, saveConfig } from '../src/config.mjs';
import { applyInstall, applyRemove, applyUpgrade, planUpgrade, verifyInstall } from '../src/install.mjs';
import { digest, packageRoot, within } from '../src/lib.mjs';
import { listSkills, matchSkills, readSkill, skillIndex, toolkitDiscovery, verifySkills } from '../src/skills.mjs';
import { route } from '../src/context.mjs';
import { mutateTask } from '../src/tasks.mjs';

const scratch=path.join(packageRoot(),'.work/toolkit-tests');
const legacy=['repository-setup','task-planning','systematic-debugging','verification','resume-handoff','change-review','design-preferences','workflow-improvement','skill-maintenance'];
function fixture(t) {
  fs.mkdirSync(scratch,{recursive:true});
  const root=fs.mkdtempSync(path.join(scratch,'case-'));
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({name:'unfamiliar-tool',type:'module'}));
  fs.writeFileSync(path.join(root,'AGENTS.md'),'# Project agreement\nKeep this project rule.\n');
  fs.writeFileSync(path.join(root,'app.mjs'),'export const unchanged = true;\n');
  t.after(()=>{within(scratch,root);assert.notEqual(root,scratch);fs.rmSync(root,{recursive:true,force:true});});
  return root;
}
function cli(root,...args) {
  return spawnSync(process.execPath,['tools/scopeway.mjs',...args],{cwd:root,encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:1048576});
}
function nativeMetadata(root) {
  const directory=path.join(root,'.agents/skills');
  return fs.readdirSync(directory).filter(name=>name.startsWith('scopeway-')).sort().map(name=>{
    const text=fs.readFileSync(path.join(directory,name,'SKILL.md'),'utf8');
    return text.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1];
  });
}

test('new installation ships the complete licensed library with one verified discovery entry', t=>{
  const root=fixture(t), original=fs.readFileSync(path.join(root,'app.mjs'));
  applyInstall(root);
  const selected=listSkills(root).skills;
  assert.equal(selected.length,54);
  const design=listSkills(root,{category:'design'}).skills;
  assert.equal(design.length,30);
  assert.deepEqual(design.map(entry=>entry.id).sort(),[...designSkillIds].sort());
  assert.deepEqual(design.filter(entry=>entry.origin!=='original').map(entry=>entry.id).sort(),['boardui','shadcn']);
  assert(design.every(entry=>entry.license==='MIT'&&(entry.origin==='adapted' ? entry.files.length>5 : !entry.files&&!entry.notices)));
  for(const [id,publisher] of [['boardui','BoardUI/boardui'],['shadcn','shadcn-ui/ui']]) {
    const loaded=cli(root,'skills','show',id);
    assert.equal(loaded.status,0,loaded.stderr);
    const skill=JSON.parse(loaded.stdout);
    assert.equal(skill.origin,'adapted');
    assert.equal(skill.provenance.url,'https://github.com/'+publisher);
    assert.match(skill.provenance.revision,/^[a-f0-9]{40}$/);
    assert(skill.instructions.length>8000);
  }
  assert.deepEqual(selected.map(skill=>skill.id).sort(),[...defaults.skills.selected].sort());
  for(const entry of selected) assert(fs.existsSync(entry.path),entry.id);
  const inspector=selected.find(skill=>skill.id==='skill-inspector');
  for(const file of inspector.files) assert.equal(digest(fs.readFileSync(path.join(root,'.scopeway/runtime/skills',file.path))),file.sha256);
  assert.equal(nativeMetadata(root).length,1);
  assert.equal(verifySkills(root).ok,true);
  assert.equal(verifySkills(root).native.mode,'codex-toolkit-index');
  assert.equal(verifyInstall(root).passed,true);
  const guidance=fs.readFileSync(path.join(root,'AGENTS.md'),'utf8');
  assert(guidance.startsWith('# Project agreement\nKeep this project rule.\n'));
  const workflow = fs.readFileSync(path.join(root, 'docs/agent/README.md'), 'utf8');
  const dispatcher = fs.readFileSync(path.join(root, toolkitDiscovery.path), 'utf8');
  for (const command of ['route --file <path> --phase inspect', 'status --details', 'resume <id> --full']) {
    const invocation = 'node tools/scopeway.mjs ' + command;
    assert(guidance.includes(invocation), invocation);
    assert(workflow.includes(invocation), invocation);
    assert(dispatcher.includes(invocation), invocation);
  }
  assert.match(guidance,/design brief/);
  assert.match(guidance,/swapping the brand and image/);
  assert(fs.existsSync(path.join(root,'.scopeway/runtime/docs/design/principles.md')));
  assert(fs.existsSync(path.join(root,'.scopeway/runtime/docs/benchmarks/README.md')));
  assert(!fs.existsSync(path.join(root,'.scopeway/runtime/docs/benchmarks/pilot.md')));
  const visual=cli(root,'route','--query','Redesign a landing page');
  assert.equal(visual.status,0,visual.stderr);
  assert.equal(JSON.parse(visual.stdout).design.principles,'.scopeway/runtime/docs/design/principles.md');
  assert.deepEqual(fs.readFileSync(path.join(root,'app.mjs')),original);
  const full=cli(root,'verify','--full','--budget','64000');
  assert.equal(full.status,0,full.stdout+full.stderr);
});

test('the installed entry point routes a task to its scoped instructions and rejects stale proof', testContext=>{
  const root=fixture(testContext),task='dispatch-limit';
  const source='src/dispatch/limit.mjs',testFile='test/dispatch.test.mjs',instructions='src/dispatch/AGENTS.md';
  fs.mkdirSync(path.join(root,'src/dispatch'),{recursive:true});
  fs.mkdirSync(path.join(root,'test'),{recursive:true});
  fs.writeFileSync(path.join(root,instructions),'Dispatch accepts exact counts including zero and the documented maximum.\n');
  const broken='export const acceptsCount = value => Number.isInteger(value) && value > 0 && value <= 30;\n';
  fs.writeFileSync(path.join(root,source),broken);
  fs.writeFileSync(path.join(root,testFile),[
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import {acceptsCount} from '../src/dispatch/limit.mjs';",
    "test('inclusive dispatch bounds',()=>{for(const value of [0,30])assert.equal(acceptsCount(value),true);",
    "  for(const value of [-1,31,'2'])assert.equal(acceptsCount(value),false);});\n"
  ].join('\n'));
  const config=createConfig(root);
  config.commands['dispatch-test']={executable:'node',args:['--test',testFile],cwd:'.',inputs:[source,testFile,instructions,'.scopeway/config.json']};
  saveConfig(root,config);
  applyInstall(root);
  const criterion={id:'Boundary',outcome:'Accept zero and 30, reject counts outside that range and reject strings.',
    proof:{commands:['dispatch-test'],inputs:[source,testFile,instructions]}};
  const nextAction = 'Run the dispatch check against the current guard.';
  mutateTask(root,'start',task,{title:'Repair dispatch count validation',authorization:'Fixture request',owns:[source],criteria:[criterion],nextAction},{actor:'owner',expect:0});
  const claimed=mutateTask(root,'claim',task,{},{actor:'owner',expect:1});
  const status = cli(root, 'status', '--details');
  assert.equal(status.status, 0, status.stderr);
  assert(JSON.parse(status.stdout).tasks.some(entry => entry.id === task && entry.nextAction === nextAction));
  const resume = cli(root, 'resume', task, '--full');
  assert.equal(resume.status, 0, resume.stderr);
  const resumed = JSON.parse(resume.stdout).task;
  assert.equal(resumed.nextAction, nextAction);
  assert.equal(resumed.criteria[0].outcome, criterion.outcome);
  assert.deepEqual(resumed.criteria[0].proof, criterion.proof);
  const routing=cli(root,'route','--task',task,'--phase','verify');
  assert.equal(routing.status,0,routing.stderr);
  const packet=JSON.parse(routing.stdout);
  assert(packet.instructions.includes(instructions));
  assert.equal(packet.task.criteria[0].outcome,criterion.outcome);
  assert.deepEqual(packet.commands[0],{id:'dispatch-test',cwd:'.',requiredByTask:true,missingInputs:[]});
  const failed=cli(root,'run',packet.commands[0].id);
  assert.equal(failed.status,1,failed.stdout+failed.stderr);
  assert.equal(JSON.parse(failed.stdout).exitCode,1);
  fs.writeFileSync(path.join(root,source),broken.replace('value > 0','value >= 0'));
  const checked=cli(root,'run',packet.commands[0].id);
  assert.equal(checked.status,0,checked.stderr+checked.stdout);
  const receipt=JSON.parse(checked.stdout).receipt;
  assert(receipt);
  const submitted=mutateTask(root,'submit',task,{
    summary:'Repair inclusive validation.',changedFiles:[source],
    criteria:[{id:'Boundary',status:'passed',evidence:'The normal dispatch count test passed.'}],
    checks:[{command:'run dispatch-test',cwd:'.',exitCode:0,outcome:'Executed the inclusive and rejected-count checks.',criteria:['Boundary'],receipt}],
    review:{actor:'owner',method:'local',evidence:'Reviewed the public dispatch guard.'},nextAction:'Complete after checking current proof.'
  },{actor:'owner',expect:claimed.revision});
  assert.equal(cli(root,'task','verify',task).status,0);
  fs.writeFileSync(path.join(root,source),broken);
  const drift=cli(root,'task','verify',task);
  assert.equal(drift.status,1);
  assert.match(JSON.parse(drift.stdout).proofs[0].reason,/stale/);
  assert.equal(cli(root,'task','complete',task,'--actor','owner','--expect',String(submitted.revision)).status,1);
});

test('focused loading verifies the selected bytes without reading unrelated broken bodies', t=>{
  const root=fixture(t);applyInstall(root);
  const file=path.join(root,'.scopeway/runtime/skills/feature-delivery/SKILL.md');
  fs.appendFileSync(file,'\nChanged after installation.\n');
  assert.equal(readSkill(root,'verification').id,'verification');
  assert.throws(()=>readSkill(root,'feature-delivery'),/integrity/);
  fs.unlinkSync(file);
  assert.throws(()=>readSkill(root,'feature-delivery'),/integrity/);
  assert.throws(()=>readSkill(root,'../outside'),/Invalid/);
  assert.throws(()=>readSkill(root,'not-a-skill'),/integrity/);
  assert.equal(verifySkills(root).ok,false);
});

test('bounded skill routing distinguishes programming, skill inspection and small local work', ()=>{
  const cases=[
    ['Please implement a feature for exporting selected rows','feature-delivery'],
    ['Can you make it faster without changing the results?','performance-profiling'],
    ['Design regression tests for invalid neighboring inputs','test-design'],
    ['Review a downloaded skill: is it safe to install?','skill-inspector'],
    ['Perform a security review of the tenant boundary','security-review'],
    ['Reverse engineer this local binary for format compatibility','binary-analysis'],
    ['Plan a security mitigation for a confirmed dependency advisory','security-mitigation'],
    ['This fails in CI but passes on Windows','ci-troubleshooting'],
    ['Resume the task after interruption','resume-handoff'],
    ['Prepare a schema migration and bounded backfill','database-migrations']
  ];
  for(const [query,id] of cases) assert.equal(matchSkills(packageRoot(),{query}).matches[0]?.id,id,query);
  assert.equal(matchSkills(packageRoot(),{query:'Fix one spelling mistake'}).matches.length,0);
  assert(!matchSkills(packageRoot(),{query:'Perform a security review of the tenant boundary'}).matches.some(skill=>skill.id==='skill-inspector'));
  const result=matchSkills(packageRoot(),{query:'review verification regression testing',limit:1});
  assert.equal(result.matches.length,1);assert(result.omitted>0);
  for(const query of ['',null,'x'.repeat(1001)]) assert.throws(()=>matchSkills(packageRoot(),{query}));
  assert.throws(()=>matchSkills(packageRoot(),{query:'testing',limit:0}));
});

test('normal routing reuses phrase matches without reading the complete library', async t=>{
  const root=fixture(t);applyInstall(root);
  const result=await route(root,{file:'app.mjs',query:'please make it faster',compact:true,budget:14000});
  assert(result.skills.some(skill=>skill.id==='performance-profiling'));
  assert(result.skills.length<=4);
  assert(result.skills.every(skill=>skill.instructions===undefined));
});

test('design routing stays specific and leaves adjacent backend and asset requests alone', async t=>{
  const root=fixture(t);applyInstall(root);
  const selected=cli(root,'skills','list','--category','design');
  assert.equal(selected.status,0,selected.stderr);
  assert.equal(JSON.parse(selected.stdout).count,30);
  for(const [query,id] of [
    ['Build a Kanban board with keyboard card moves','dashboard-layout'],
    ['Compose BoardUI components for an operations dashboard','boardui'],
    ['Compose shadcn dialog triggers in this dashboard','shadcn'],
    ['Give each icon-only button an accessible name','accessible-icons'],
    ['Inspect a visual regression in the compact theme','visual-qa'],
    ['Keep the design tokens consistent across themes','design-tokens'],
    ['Preserve focus during reduced motion','motion-design']
  ]) assert.equal(matchSkills(root,{query}).matches[0]?.id,id,query);
  const routeResult=await route(root,{file:'app.mjs',query:'Build a Kanban board',compact:true,budget:12000});
  assert.equal(routeResult.skills[0].id,'dashboard-layout');
  assert(routeResult.skills.length<=4);
  for(const query of ['Change the server pagination cursor','Move icon binaries to a different asset folder']) {
    assert(!matchSkills(root,{query}).matches.some(skill=>designSkillIds.includes(skill.id)),query);
  }
});

test('legacy selections and individual discovery survive an upgrade without silent expansion', t=>{
  const root=fixture(t),config=createConfig(root);
  config.skills.selected=legacy;
  delete config.adapters.codex.skillDiscovery;
  saveConfig(root,config);applyInstall(root);applyUpgrade(root);
  assert.deepEqual(loadConfig(root).skills.selected,legacy);
  assert.equal(listSkills(root).skills.length,9);
  assert.equal(nativeMetadata(root).length,9);
  assert.equal(fs.existsSync(path.join(root,toolkitDiscovery.path)),false);
  assert.equal(fs.existsSync(path.join(root,'.scopeway/runtime/skills/skill-inspector')),false);
  assert.equal(verifySkills(root).ok,true);
});

test('compact discovery materially reduces actual frontmatter bytes against the prior nine-entry surface', t=>{
  const modern=fixture(t);applyInstall(modern);
  const previous=fixture(t),config=createConfig(previous);
  config.skills.selected=legacy;config.adapters.codex.skillDiscovery='individual';
  saveConfig(previous,config);applyInstall(previous);
  const before=nativeMetadata(previous),after=nativeMetadata(modern);
  const bytes=values=>values.reduce((sum,value)=>sum+Buffer.byteLength(value),0);
  assert.equal(before.length,9);assert.equal(after.length,1);
  assert(bytes(after)<bytes(before)/2);
  const index=skillIndex(modern),expanded=listSkills(modern);
  assert.equal(index.skills.length,expanded.skills.length);
  assert(Buffer.byteLength(JSON.stringify(index))<12000);
  assert(Buffer.byteLength(JSON.stringify(index))<Buffer.byteLength(JSON.stringify(expanded))/2);
  assert(index.skills.every(skill=>!Object.hasOwn(skill,'instructions')&&!Object.hasOwn(skill,'cases')));
});

test('discovery mode switches safely and edited native entries remain explicit conflicts', t=>{
  const root=fixture(t);applyInstall(root);
  const config=loadConfig(root);config.adapters.codex.skillDiscovery='individual';saveConfig(root,config);
  applyUpgrade(root);
  assert.equal(nativeMetadata(root).length,54);
  assert.equal(fs.existsSync(path.join(root,toolkitDiscovery.path)),false);
  config.adapters.codex.skillDiscovery='index';saveConfig(root,config);applyUpgrade(root);
  assert.equal(nativeMetadata(root).length,1);
  fs.appendFileSync(path.join(root,toolkitDiscovery.path),'\nA local alteration.\n');
  assert.equal(verifySkills(root).ok,false);
  assert(planUpgrade(root).conflicts.some(conflict=>conflict.path===toolkitDiscovery.path));
  assert.throws(()=>applyUpgrade(root),/conflict/i);
});

test('installed CLI lists compact metadata, matches and loads only an explicit verified entry', t=>{
  const root=fixture(t);applyInstall(root);
  const listed=cli(root,'skills','list');assert.equal(listed.status,0,listed.stderr);
  const index=JSON.parse(listed.stdout);assert.equal(index.count,54);assert(Buffer.byteLength(listed.stdout)<=15000);
  const expanded=cli(root,'skills','list','--full');assert.equal(expanded.status,0,expanded.stderr);
  assert(JSON.parse(expanded.stdout).skills.find(skill=>skill.id==='skill-inspector').provenance);
  const matched=cli(root,'skills','match','--query','make it faster');assert.equal(matched.status,0,matched.stderr);
  assert.equal(JSON.parse(matched.stdout).matches[0].id,'performance-profiling');
  const loaded=cli(root,'skills','show','skill-inspector');assert.equal(loaded.status,0,loaded.stderr);
  assert.equal(JSON.parse(loaded.stdout).license,'Apache-2.0');
  assert.equal(cli(root,'skills','show','not-a-skill').status,1);
});

test('removing the toolkit preserves application source and unrelated native skills', t=>{
  const root=fixture(t),unrelated=path.join(root,'.agents/skills/project-helper');
  fs.mkdirSync(unrelated,{recursive:true});fs.writeFileSync(path.join(unrelated,'SKILL.md'),'# Project helper\n');
  applyInstall(root);applyRemove(root);
  assert.equal(fs.existsSync(path.join(root,toolkitDiscovery.path)),false);
  assert.equal(fs.existsSync(path.join(root,'.scopeway/runtime/skills')),false);
  assert.equal(fs.readFileSync(path.join(root,'AGENTS.md'),'utf8'),'# Project agreement\nKeep this project rule.\n');
  assert.equal(fs.readFileSync(path.join(unrelated,'SKILL.md'),'utf8'),'# Project helper\n');
  assert(fs.existsSync(path.join(root,'app.mjs')));
});
