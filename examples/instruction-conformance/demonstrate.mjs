import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {demoTask} from './setup.mjs';
import {root} from './serve.mjs';
import {getTask,mutateTask,taskProofStatus} from '../../src/tasks.mjs';
import {runCommand} from '../../src/commands.mjs';

const id=demoTask.id;let task=getTask(root,id);
if(task.state==='done'){console.log(JSON.stringify(taskProofStatus(root,id),null,2));process.exitCode=taskProofStatus(root,id).passed?0:1;}
else{
  const changedFiles=['site/index.html','site/style.css','site/main.js','app.mjs'];
  const submission=receipt=>({summary:'Compare exact instructions with observed geometry, data and interactions',changedFiles,criteria:task.criteria.map(criterion=>({id:criterion.id,status:'passed',evidence:'Claimed conforming implementation; executed proof must support this claim.'})),checks:[{command:'node check.mjs',cwd:'.',exitCode:0,outcome:'Geometry, data and interaction checks',criteria:task.criteria.map(item=>item.id),...(receipt?{receipt}:{})}],review:{actor:'example',method:'source-and-browser',evidence:'Check the real rendered values and deliberately faulty temporary DOM states.'},nextAction:'Complete only with current proof for every required instruction.'});
  if(task.state==='active'){
    task=mutateTask(root,'submit',id,submission(),{actor:'example',expect:task.revision});
    assert(task.criteria.every(criterion=>criterion.status==='unmet'));
    assert.throws(()=>mutateTask(root,'complete',id,{}, {actor:'example',expect:task.revision}),/unfinished/);
  }
  const run=await runCommand(root,'check:browser');
  assert.equal(run.exitCode,0,'Real browser conformance did not pass; keep this task unfinished.');
  task=mutateTask(root,'submit',id,submission(run.receipt),{actor:'example',expect:task.revision});
  assert(task.criteria.every(criterion=>criterion.status==='passed'));
  task=mutateTask(root,'complete',id,{summary:'All explicit example requirements have current executed proof and rejected fault controls.'},{actor:'example',expect:task.revision});
  const report={schemaVersion:1,task:task.id,state:task.state,proseOnlySubmission:'rejected as unmet',receipt:run.receipt,proofStatus:taskProofStatus(root,id),browserReport:path.posix.join(path.posix.dirname(run.receipt),'report.json')};
  fs.mkdirSync(path.join(root,'.work'),{recursive:true});fs.writeFileSync(path.join(root,'.work/demonstration.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
