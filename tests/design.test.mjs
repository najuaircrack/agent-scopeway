import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {designBrief} from '../src/design.mjs';
import {run} from '../src/cli.mjs';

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
  assert.equal(packet.evidence.rendered,'not-observed');
  assert.equal(packet.evidence.interactions,'not-observed');
  assert(Buffer.byteLength(JSON.stringify(packet))<6000);
  assert(packet.read.every(file=>!file.startsWith('.scopeway/')));
  fs.mkdirSync(path.join(root,'.scopeway/runtime/docs'),{recursive:true});
  assert(designBrief(root).read.every(file=>file.startsWith('.scopeway/runtime/')));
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
