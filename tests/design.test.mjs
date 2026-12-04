import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {designBrief} from '../src/design.mjs';
import {run} from '../src/cli.mjs';
import {recordDesignPreference, removeDesignPreference} from '../src/preferences.mjs';

const brief = () => ({schemaVersion:1,audience:'First-time library visitors',question:'Is a seat available?',primaryAction:'Find available seats',returnPath:'Return to the catalogue',direction:'Existing public-library visual identity',facts:['Availability is a local fixture'],constraints:['Do not imply live reservations'],interactions:[{id:'seats',action:'Choose a room',expected:'The room capacity and availability update together',failure:'A room with no seats reports no availability without claiming a reservation'}]});

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'scopeway-design-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}

test('a compact design packet preserves an unfamiliar brief and leaves browser evidence unobserved', t=>{
  const root=fixture(t),spec=brief(),before=structuredClone(spec),packet=designBrief(root,spec);
  assert.deepEqual(spec,before);
  assert.deepEqual(packet.brief,spec);
  assert.equal(packet.acceptance.find(item=>item.id==='interaction.seats').negativeControl,spec.interactions[0].failure);
  assert.match(packet.acceptance.find(item=>item.id==='composition').outcome,/structural mismatch/);
  assert(packet.workflow.some(instruction=>/compare two layouts with real content/.test(instruction)));
  assert.equal(packet.evidence.rendered,'not-observed');
  assert.equal(packet.evidence.interactions,'not-observed');
  assert(Buffer.byteLength(JSON.stringify(packet))<6000);
  assert(packet.read.every(file=>!file.startsWith('.scopeway/')));
  assert(packet.read.includes('docs/design/principles.md'));
  fs.mkdirSync(path.join(root,'.scopeway/runtime/docs'),{recursive:true});
  assert(designBrief(root).read.every(file=>file.startsWith('.scopeway/runtime/')));
  assert(designBrief(root).read.includes('.scopeway/runtime/docs/design/principles.md'));
});

test('malformed briefs fail without inferring missing product choices or dropping inputs', t=>{
  const root=fixture(t);
  for(const spec of [null,[],{...brief(),schemaVersion:2},{...brief(),question:''},{...brief(),facts:[]},{...brief(),constraints:['x\ncommand']},{...brief(),interactions:[]},{...brief(),interactions:[brief().interactions[0],brief().interactions[0]]},{...brief(),unapproved:'choice'},{...brief(),direction:'x'.repeat(17000)},{...brief(),interactions:[{...brief().interactions[0],failure:null}]}])assert.throws(()=>designBrief(root,spec));
});

test('the public command emits a settled brief and refuses an output budget that would truncate it', async t=>{
  const root=fixture(t),output=[];
  fs.writeFileSync(path.join(root,'brief.json'),JSON.stringify(brief()));
  await run(['design','brief','brief.json','--root',root],{write:value=>output.push(value)});
  assert.deepEqual(JSON.parse(output.join('')).brief,brief());
  await assert.rejects(run(['design','brief','brief.json','--root',root,'--budget','1000'],{write:()=>{throw new Error('Partial output must not be written');}}),/Context exceeds/);
});

function governedBrief() {
  return {...brief(),requirements:[
    {id:'Shape',instruction:'Use the approved continuous corners: 16px actions and 12px surfaces.',source:'Approved design-system.json',proof:{commands:['check:browser'],inputs:['site/index.html','site/style.css','check.mjs','design-system.json']}},
    {id:'Data',instruction:'Show the measured occupied fraction; missing observations remain unknown.',source:'User requirement and fixtures/capacity.json',proof:{commands:['check:browser'],inputs:['site/main.js','check.mjs','fixtures/capacity.json']}}
  ],system:{name:'Project continuous geometry',source:'design-system.json',requirement:'Shape',cornerStyle:'continuous',radii:{action:16,surface:12},exceptions:['Keep the real capacity ring circular.']},references:[{url:'https://developer.apple.com/design/human-interface-guidelines/layout',principle:'Group by task and importance.',application:'Keep availability and its next action together on a narrow viewport.'}],data:[{id:'capacity',source:'fixtures/capacity.json',question:'How many seats are available?',relationship:'capacity',representation:'ring',unit:'seats',missing:'Unknown remains unknown; a zero denominator has no ratio.',denominator:'capacity',requirement:'Data'}]};
}

test('explicit instructions, project geometry, references and data bindings survive as executable task criteria',t=>{
  const root=fixture(t),spec=governedBrief(),packet=designBrief(root,spec);
  assert.deepEqual(packet.brief.system,spec.system);assert.deepEqual(packet.brief.references,spec.references);assert.deepEqual(packet.brief.data,spec.data);
  assert.deepEqual(packet.taskCriteria.map(item=>item.outcome),spec.requirements.map(item=>item.instruction));
  assert.deepEqual(packet.taskCriteria[0].proof,spec.requirements[0].proof);
  assert.equal(packet.brief.requirements[0].source,'Approved design-system.json');
  assert.equal(packet.evidence.rendered,'not-observed');
});

test('a declared profile or data graphic cannot silently escape required proof coverage',t=>{
  const root=fixture(t);
  for(const mutate of [
    spec=>delete spec.requirements,
    spec=>{spec.system.requirement='Missing';},
    spec=>{spec.data[0].requirement='Missing';},
    spec=>{spec.requirements[0].required=false;},
    spec=>{spec.system.radii.action=Infinity;},
    spec=>{spec.requirements[0].proof.inputs=spec.requirements[0].proof.inputs.filter(file=>file!=='design-system.json');},
    spec=>{spec.requirements[1].proof.inputs=spec.requirements[1].proof.inputs.filter(file=>file!=='fixtures/capacity.json');},
    spec=>{spec.requirements[0].proof.inputs=['../outside'];},
    spec=>{spec.requirements[0].proof.commands=['node; arbitrary'];},
    spec=>{spec.references[0].url='javascript:alert(1)';},
    spec=>{spec.data[0].relationship='trend';},
    spec=>{delete spec.data[0].denominator;}
  ]){const spec=governedBrief();mutate(spec);assert.throws(()=>designBrief(root,spec));}
});

test('the unfamiliar governed example retains every requirement inside the default output budget',()=>{
  const spec=JSON.parse(fs.readFileSync(new URL('../examples/instruction-conformance/brief.json',import.meta.url),'utf8'));
  const packet=designBrief('.',spec);
  assert.deepEqual(packet.taskCriteria.map(item=>item.id),spec.requirements.map(item=>item.id));
  assert(Buffer.byteLength(JSON.stringify(packet,null,2)+'\n')<=10000);
});

const preference = overrides => ({id:'concise-labels',kind:'prefer',area:'copy',instruction:'Use concise labels that name the available action.',source:'Explicit user decision in the project design review',...overrides});

test('design briefs carry only project-wide and exact target preferences with their provenance',t=>{
  const root=fixture(t),project=preference(),scoped=preference({id:'quiet-seat-map',kind:'avoid',area:'visual',instruction:'Avoid animated decoration around seat availability.',targetFiles:['site/seat-map.tsx']}),other=preference({id:'admin-density',instruction:'Use compact rows in the management table.',targetFiles:['site/admin.tsx']});
  for(const item of [project,scoped,other])recordDesignPreference(root,item);
  assert.deepEqual(designBrief(root).recordedPreferences,[project]);
  assert.deepEqual(designBrief(root,brief()).recordedPreferences,[project]);
  const spec={...governedBrief(),targetFiles:['site/seat-map.tsx','site/style.css']},before=structuredClone(spec),packet=designBrief(root,spec);
  assert.deepEqual(packet.recordedPreferences,[project,scoped]);
  assert.deepEqual(packet.brief.targetFiles,spec.targetFiles);
  assert.deepEqual(packet.brief.requirements,before.requirements.map(item=>({...item,required:true})));
  assert.deepEqual(spec,before);
  assert.equal(packet.preferences,designBrief(fixture(t)).preferences);
  assert.deepEqual(designBrief(root,{...brief(),targetFiles:['site/seat-map.tsx.backup']}).recordedPreferences,[project]);
  removeDesignPreference(root,'concise-labels');
  assert.equal(designBrief(root).recordedPreferences,undefined);
  assert.deepEqual(designBrief(root,spec).recordedPreferences,[scoped]);
});

test('brief target validation applies without storage and preserves the supported list boundary',t=>{
  const root=fixture(t),targetFiles=Array.from({length:100},(_,index)=>`site/view-${index}.tsx`);
  assert.deepEqual(designBrief(root,{...brief(),targetFiles}).brief.targetFiles,targetFiles);
  assert.deepEqual(designBrief(root,{...brief(),targetFiles:[]}).brief.targetFiles,[]);
  for(const targets of [null,'site/view.tsx',[false],['../outside.tsx'],['site/'],['site/*.tsx'],['./site/view.tsx'],['site/view.tsx','site/view.tsx'],[...targetFiles,'site/overflow.tsx']])assert.throws(()=>designBrief(root,{...brief(),targetFiles:targets}));
  assert.equal(fs.existsSync(path.join(root,'.scopeway')),false);
});

test('a malformed preference store cannot masquerade as a brief with no recorded decisions',t=>{
  const root=fixture(t);
  fs.mkdirSync(path.join(root,'.scopeway'));
  fs.writeFileSync(path.join(root,'.scopeway/design-preferences.json'),'{broken');
  assert.throws(()=>designBrief(root));
  assert.throws(()=>designBrief(root,brief()));
});

test('the public brief command retains applicable preferences and refuses to truncate their instructions',async t=>{
  const root=fixture(t),scoped=preference({targetFiles:['site/seat-map.tsx']}),spec={...brief(),targetFiles:['site/seat-map.tsx']},output=[];
  recordDesignPreference(root,scoped);
  fs.writeFileSync(path.join(root,'brief.json'),JSON.stringify(spec));
  await run(['design','brief','brief.json','--root',root],{write:value=>output.push(value)});
  assert.deepEqual(JSON.parse(output.join('')).recordedPreferences,[scoped]);
  await assert.rejects(run(['design','brief','brief.json','--root',root,'--budget','1000'],{write:()=>assert.fail('Partial preference output')}),/Context exceeds/);
});
