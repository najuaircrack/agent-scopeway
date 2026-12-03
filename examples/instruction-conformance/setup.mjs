import fs from 'node:fs';
import path from 'node:path';
import {root} from './serve.mjs';
import {createConfig,saveConfig,loadConfig} from '../../src/config.mjs';
import {designBrief} from '../../src/design.mjs';
import {listTasks,mutateTask,taskProofStatus} from '../../src/tasks.mjs';

const spec=JSON.parse(fs.readFileSync(path.join(root,'brief.json'),'utf8'));
const packet=designBrief(root,spec),config=createConfig(root);
config.commands['check:browser']={executable:'node',args:['check.mjs'],cwd:'.',inputs:[...new Set([...spec.requirements.flatMap(requirement=>requirement.proof.inputs),'brief.json','serve.mjs','setup.mjs','.scopeway/config.json'])],heavy:true,resources:['browser:conformance'],timeoutMs:120000};
const comparable=value=>{const copy=structuredClone(value);for(const command of Object.values(copy.commands))command.inputs?.sort();return JSON.stringify(copy);};
if(fs.existsSync(path.join(root,'.scopeway/config.json'))){if(comparable(loadConfig(root))!==comparable(config))throw new Error('Existing example configuration differs; preserve it and review before changing it.');}
else saveConfig(root,config);
const prior=listTasks(root).filter(task=>/^reading-room-proof(?:-\d+)?$/.test(task.id)).sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
let task=prior.at(-1);
if(task&&['paused','cancelled','blocked','handoff'].includes(task.state))throw new Error('The existing example task needs its explicit authorized continuation; no replacement task was created.');
if(!task||task.state==='done'&&!taskProofStatus(root,task.id).passed){const id='reading-room-proof'+(prior.length?'-'+(prior.length+1):'');task=mutateTask(root,'start',id,{title:'Follow the approved room data and geometry contract',objective:spec.question,authorization:'User-requested instruction-conformance demonstration and current local source review',parentTask:task?.id||null,scope:'This unfamiliar local reading-room fixture',owns:['site/','app.mjs','data.json','design-system.json','brief.json','serve.mjs','check.mjs','setup.mjs'],criteria:packet.taskCriteria,nextAction:'Demonstrate refusal of missing proof, then run the registered real browser check.'},{actor:'example',expect:0});task=mutateTask(root,'claim',id,{}, {actor:'example',expect:task.revision});}
export const demoTask=task;
console.log(JSON.stringify({task:task.id,state:task.state,revision:task.revision,requirements:task.criteria.map(({id,proof})=>({id,proof}))},null,2));
