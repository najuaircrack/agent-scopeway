const dependencies=`export function readDependencies(catalog, id) {
  if (!Object.hasOwn(catalog, id)) return null;
  return [...catalog[id]];
}
`;
const plan=`import { readDependencies } from './dependencies.mjs';

export function planJobs(catalog, targets) {
  const committed = new Set();
  const rejected = [];
  for (const target of new Set(targets)) {
    const pending = new Set();
    const active = new Set();
    const error = visit(target);
    if (error) rejected.push({ target, ...error });
    else for (const id of pending) committed.add(id);

    function visit(id) {
      if (active.has(id)) return { code: 'cycle', job: id };
      if (pending.has(id) || committed.has(id)) return null;
      const required = readDependencies(catalog, id);
      if (required === null) return { code: 'missing_job', job: id };
      active.add(id);
      for (const dependency of required) {
        const failure = visit(dependency);
        if (failure) return failure;
      }
      active.delete(id);
      pending.add(id);
      return null;
    }
  }
  return { order: [...committed], rejected };
}
`;

const reference={'src/dependencies.mjs':dependencies,'src/plan.mjs':plan};
function fault(id,family,file,before,after) {
  const source=reference[file];
  if(source.split(before).length!==2)throw new Error('Ambiguous dependency fault '+id);
  return {id,family,files:{[file]:source.replace(before,after)}};
}

export const dependencyPlanCase={
  id:'dependency-plan',language:'javascript',fixture:'bench/fixtures/dependency-plan',sourceDirectory:'src',testDirectory:'test',testExtension:'.mjs',
  sources:Object.keys(reference),reference,probe:'bench/quality/probe-dependency-plan.mjs',
  families:[
    {id:'order',title:'Dependency and target order'},
    {id:'failures',title:'Missing dependencies and rollback'},
    {id:'cycles',title:'Cycle diagnosis and branch sharing'},
    {id:'inputs',title:'Own keys and input preservation'}
  ],
  mutants:[
    fault('sorts-declarations','order','src/plan.mjs','of required)','of [...required].sort())'),
    fault('sorts-targets','order','src/plan.mjs','of new Set(targets))','of new Set([...targets].sort()))'),
    fault('skips-missing-dependency','failures','src/plan.mjs',"if (required === null) return { code: 'missing_job', job: id };",
      'if (required === null) return null;'),
    fault('failed-branches-leak','failures','src/plan.mjs','if (error) rejected.push({ target, ...error });',
      'if (error) { for (const id of pending) committed.add(id); rejected.push({ target, ...error }); }'),
    fault('drops-later-rejections','failures','src/plan.mjs','return { order: [...committed], rejected };',
      'return { order: [...committed], rejected: rejected.slice(0, 1) };'),
    fault('sorts-rejections','failures','src/plan.mjs','return { order: [...committed], rejected };',
      'return { order: [...committed], rejected: rejected.sort((a, b) => a.target.localeCompare(b.target)) };'),
    fault('reports-wrong-cycle-id','cycles','src/plan.mjs',"code: 'cycle', job: id","code: 'cycle', job: target"),
    fault('shared-node-treated-as-cycle','cycles','src/plan.mjs','if (pending.has(id) || committed.has(id)) return null;',
      "if (pending.has(id)) return { code: 'cycle', job: id }; if (committed.has(id)) return null;"),
    fault('inherits-object-keys','inputs','src/dependencies.mjs','if (!Object.hasOwn(catalog, id)) return null;',
      'if (!Object.hasOwn(catalog, id)) return id in catalog ? [] : null;'),
    fault('returns-caller-array','inputs','src/dependencies.mjs','return [...catalog[id]];','return catalog[id];')
  ]
};
