import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root=path.resolve(process.argv[2]);
const load=relative=>import(pathToFileURL(path.join(root,relative)).href);
let normalizeRequest,overlaps,bookBatch;
try {
  ({normalizeRequest}=await load('src/requests.mjs'));
  ({overlaps}=await load('src/availability.mjs'));
  ({bookBatch}=await load('src/bookings.mjs'));
  assert([normalizeRequest,overlaps,bookBatch].every(entry=>typeof entry==='function'));
} catch(error) {
  console.log('QUALITY_RESULT='+JSON.stringify({fatal:error.name,cases:[]}));
  process.exit(2);
}

const cases=[];
function check(id,family,run,critical=false) {
  try {run();cases.push({id,family,passed:true,critical});}
  catch(error) {cases.push({id,family,passed:false,critical,kind:error.code==='ERR_ASSERTION'?'assertion':'unexpected-error'});}
}
const row=(id='new',room='Orchid',start=0,end=30)=>({id,room,start,end});
const booking=(id,start,end)=>({id,start,end});
const rooms=()=>({Orchid:[booking('old',60,90)],Cedar:[]});
const rejected=(index,code)=>({index,code});
const result=(schedule,accepted=[],rejectedRows=[])=>({schedule,accepted,rejected:rejectedRows});

check('normalize-exact-unfamiliar-keys','validation',()=>assert.deepEqual(
  normalizeRequest({...row('  Réservé/T', ' Cedar  ', 1425, 1440), ignored:true}),row('Réservé/T','Cedar',1425,1440)));
check('strict-json-times','validation',()=>{
  for(const start of ['0',true,null,undefined,[],{},0.5,Infinity])assert.equal(normalizeRequest(row('new','Orchid',start===undefined?null:start)),null);
  assert.equal(normalizeRequest({id:'new',room:'Orchid',end:30}),null);
  assert.equal(normalizeRequest({...row(),end:'30'}),null);
},true);
check('invalid-shapes-and-names','validation',()=>{
  for(const value of [null,[],true,'text',{...row(),id:13},{...row(),room:false},{...row(),id:'  '},{...row(),room:''}])assert.equal(normalizeRequest(value),null);
});
check('time-boundaries','validation',()=>{
  for(const [start,end] of [[-15,15],[1,30],[0,31],[0,1455],[30,30],[45,30]])assert.equal(normalizeRequest(row('new','Orchid',start,end)),null);
  assert.deepEqual(normalizeRequest(row('new','Orchid',0,1440)),row('new','Orchid',0,1440));
},true);
check('adjacent-is-allowed-in-both-orders','intervals',()=>{
  assert.equal(overlaps({start:0,end:30},{start:30,end:45}),false);
  assert.equal(overlaps({start:30,end:45},{start:0,end:30}),false);
  assert.deepEqual(bookBatch(rooms(),[row('left','Orchid',30,60),row('right','Orchid',90,105)]).rejected,[]);
});
check('overlap-public-helper','intervals',()=>{
  for(const [start,end] of [[0,15],[15,45],[0,90],[30,90]])assert.equal(overlaps({start,end},{start:0,end:60}),true);
});
check('conflict-with-starting-and-new-bookings','intervals',()=>{
  const outcome=bookBatch(rooms(),[row('conflict','Orchid',75,105),row('earlier','Cedar',0,45),row('later','Cedar',30,60)]);
  assert.deepEqual(outcome.rejected,[rejected(0,'overlap'),rejected(2,'overlap')]);
  assert.deepEqual(outcome.schedule.Cedar,[booking('earlier',0,45)]);
},true);
check('different-rooms-may-overlap','intervals',()=>assert.deepEqual(
  bookBatch(rooms(),[row('free','Cedar',60,90)]).accepted,[{index:0,...row('free','Cedar',60,90)}]));
check('existing-id-is-global-and-case-sensitive','identity',()=>{
  const outcome=bookBatch(rooms(),[row(' old ','Cedar'),row('Old','Cedar')]);
  assert.deepEqual(outcome.rejected,[rejected(0,'duplicate_id')]);
  assert.deepEqual(outcome.accepted,[{index:1,...row('Old','Cedar')}]);
},true);
check('accepted-id-is-global','identity',()=>assert.deepEqual(
  bookBatch(rooms(),[row(),row('new','Cedar')]).rejected,[rejected(1,'duplicate_id')]),true);
check('overlap-id-can-be-retried','identity',()=>assert.deepEqual(
  bookBatch(rooms(),[row('retry','Orchid',75,105),row('retry','Cedar')]).accepted,[{index:1,...row('retry','Cedar')}]),true);
check('unknown-room-does-not-reserve-id','identity',()=>assert.deepEqual(
  bookBatch(rooms(),[row('retry','Birch'),row('retry','Cedar')]).accepted,[{index:1,...row('retry','Cedar')}]),true);
check('invalid-then-duplicate-then-room','precedence',()=>assert.deepEqual(
  bookBatch(rooms(),[row('old','Birch',30,30),row('old','Birch'),row('next','Birch')]).rejected,
  [rejected(0,'invalid_request'),rejected(1,'duplicate_id'),rejected(2,'unknown_room')]));
check('duplicate-precedes-overlap','precedence',()=>assert.deepEqual(
  bookBatch(rooms(),[row('old','Orchid',75,105)]).rejected,[rejected(0,'duplicate_id')]));
check('only-own-room-keys','precedence',()=>{
  assert.deepEqual(bookBatch(rooms(),[row('new','constructor')]).rejected,[rejected(0,'unknown_room')]);
  const named=JSON.parse('{"constructor":[]}');
  assert.deepEqual(bookBatch(named,[row('new','constructor')]).accepted,[{index:0,...row('new','constructor')}]);
},true);
check('mixed-batch-accounts-for-every-row','accounting',()=>assert.deepEqual(bookBatch(rooms(),[
  null,row('zeta','Orchid',0,30),row('blocked','Orchid',75,105),row('alfa','Orchid',120,150),row('zeta','Cedar')
]),result({Orchid:[booking('old',60,90),booking('zeta',0,30),booking('alfa',120,150)],Cedar:[]},
  [{index:1,...row('zeta','Orchid',0,30)},{index:3,...row('alfa','Orchid',120,150)}],
  [rejected(0,'invalid_request'),rejected(2,'overlap'),rejected(4,'duplicate_id')])),true);
check('empty-batch-shape','accounting',()=>assert.deepEqual(bookBatch(rooms(),[]),result(rooms())));
check('all-rejected-leaves-schedule-contents','accounting',()=>assert.deepEqual(
  bookBatch(rooms(),[row('old','Cedar'),row('new','Birch')]),
  result(rooms(),[],[rejected(0,'duplicate_id'),rejected(1,'unknown_room')])));
check('preserve-frozen-caller-input','isolation',()=>{
  const starting=Object.freeze({Orchid:Object.freeze([Object.freeze(booking('old',60,90))]),Cedar:Object.freeze([])});
  const requests=Object.freeze([Object.freeze(row())]);
  assert.doesNotThrow(()=>bookBatch(starting,requests));
  assert.deepEqual(starting,rooms());
  assert.deepEqual(requests,[row()]);
},true);
check('empty-return-detaches-rooms-and-existing-rows','isolation',()=>{
  const starting=rooms(),after=bookBatch(starting,[]);
  assert.notEqual(after.schedule,starting);
  assert.notEqual(after.schedule.Orchid,starting.Orchid);
  assert.notEqual(after.schedule.Cedar,starting.Cedar);
  assert.notEqual(after.schedule.Orchid[0],starting.Orchid[0]);
  after.schedule.Orchid[0].id='changed';
  assert.deepEqual(starting,rooms());
},true);
check('new-schedule-rows-and-accepted-do-not-alias','isolation',()=>{
  const request=row();
  const batch=bookBatch(rooms(),[request]);
  batch.accepted[0].id='changed';
  assert.equal(batch.schedule.Orchid.at(-1).id,'new');
  assert.equal(request.id,'new');
});
check('independent-calls-do-not-share-reservations','isolation',()=>{
  assert.deepEqual(bookBatch(rooms(),[row()]),bookBatch(rooms(),[row()]));
});

const passed=cases.every(entry=>entry.passed);
console.log('QUALITY_RESULT='+JSON.stringify({fatal:null,passed,cases}));
if(!passed)process.exitCode=1;
