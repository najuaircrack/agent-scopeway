import http from 'node:http';
import assert from 'node:assert/strict';
import {start,previewPort} from './serve.mjs';

const preview=await start(previewPort,{reuse:true});
try{
  const response=await fetch(preview.origin+'/');
  assert.equal(response.status,200);
  assert((await response.text()).includes('Find a room with seats.'));
  const second=await start(previewPort,{reuse:true});
  assert.equal(second.server,null);assert.equal(second.origin,preview.origin);
  const identity=await(await fetch(preview.origin+'/__scopeway_fixture')).json();
  for(const [payload,expected] of [[{kind:'unrelated-fixture'},/unrelated preview/],[{...identity,serverIdentity:'stale'},/stale server code/]]){
    const foreign=http.createServer((request,response)=>{response.writeHead(200,{'Content-Type':'application/json'});response.end(JSON.stringify(payload));});
    await new Promise(resolve=>foreign.listen(0,'127.0.0.1',resolve));
    try{await assert.rejects(start(foreign.address().port,{reuse:true}),expected);}
    finally{await new Promise(resolve=>foreign.close(resolve));}
  }
  console.log(JSON.stringify({passed:true,origin:preview.origin,checks:['actual default origin responds','recognized preview reused','unrelated listener refused','stale server revision refused']}));
}finally{if(preview.server)await new Promise(resolve=>preview.server.close(resolve));}
