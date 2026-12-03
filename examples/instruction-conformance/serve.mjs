import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

export const root=path.dirname(fileURLToPath(import.meta.url));
export const previewPort=4191;
const rootIdentity=createHash('sha256').update(fs.realpathSync(root)).digest('hex');
const serverIdentity=createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
export async function start(port=previewPort,{reuse=false}={}){
  const server=http.createServer((request,response)=>{
    try{
      const url=new URL(request.url,'http://localhost');
      if(url.pathname==='/__scopeway_fixture'){response.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});response.end(JSON.stringify({kind:'reading-room-conformance',rootIdentity,serverIdentity}));return;}
      const relative=decodeURIComponent(url.pathname).replace(/^\/+/, '')||'site/index.html';
      const file=path.resolve(root,relative);
      if(!file.startsWith(root+path.sep)||relative.split(/[\\/]/).some(part=>part.startsWith('.'))||!types[path.extname(file)]||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404);response.end('Not found');return;}
      response.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});fs.createReadStream(file).pipe(response);
    }catch{response.writeHead(400);response.end('Bad request');}
  });
  try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});}
  catch(error){
    if(error.code!=='EADDRINUSE'||!reuse||port===0)throw error;
    const origin=`http://127.0.0.1:${port}`;
    const response=await fetch(origin+'/__scopeway_fixture',{signal:AbortSignal.timeout(2000)});
    const identity=await response.json();
    if(!response.ok||identity.kind!=='reading-room-conformance'||identity.rootIdentity!==rootIdentity)throw new Error('The requested port belongs to an unrelated preview; it was not reused.');
    if(identity.serverIdentity!==serverIdentity)throw new Error('The recognized preview runs stale server code; restart its owner before verification.');
    return {server:null,origin,reused:true};
  }
  return {server,origin:`http://127.0.0.1:${server.address().port}`,reused:false};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const {origin}=await start(Number(process.argv[2]||previewPort),{reuse:true});console.log('Instruction conformance example: '+origin);}
