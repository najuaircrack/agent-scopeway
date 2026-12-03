import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execute} from '../src/commands.mjs';
import {packageRoot,within,snapshot} from '../src/lib.mjs';
import {definitions,writeFiles,probe,gradeImporter,auditQuality} from '../bench/quality/runner.mjs';

const base=path.join(packageRoot(),'.work/quality-tests');
function fixture(t,definition) {
  fs.mkdirSync(base,{recursive:true});const root=fs.mkdtempSync(path.join(base,'case-'));
  const original=path.join(packageRoot(),definition.fixture);
  fs.cpSync(original,root,{recursive:true,filter:file=>!file.includes('__pycache__')});
  t.after(()=>{within(base,root);assert.notEqual(root,base);fs.rmSync(root,{recursive:true,force:true});});
  return root;
}
async function pythonAvailable(t) {
  try {const result=await execute('python',['--version'],{cwd:packageRoot(),timeoutMs:10000});if(result.exitCode===0)return true;}
  catch {}
  t.skip('The optional Python quality scenario requires a Python runtime');return false;
}

for(const definition of Object.values(definitions)) {
  test(`${definition.id}: independent correct reference passes and every curated fault violates its intended family`,async t=>{
    if(definition.language==='python'&&!await pythonAvailable(t))return;
    const root=fixture(t,definition);writeFiles(root,definition.reference);
    const correct=await probe(definition,root);assert.equal(correct.passed,true,JSON.stringify(correct.cases.filter(item=>!item.passed)));
    for(const family of definition.families)assert(correct.cases.some(item=>item.family===family.id),family.id);
    for(const mutation of definition.mutants) {
      writeFiles(root,{...definition.reference,...mutation.files});
      const faulty=await probe(definition,root);
      assert(faulty.cases.some(item=>item.family===mutation.family&&!item.passed),mutation.id+': '+JSON.stringify(faulty.cases.filter(item=>!item.passed)));
    }
  });
}

test('Python public smoke passes while independent quality grading rejects the original and leaves it unchanged',async t=>{
  if(!await pythonAvailable(t))return;
  const definition=definitions['quality-importer'],root=fixture(t,definition);
  const files=[...definition.sources,'inventory/__init__.py','tests/test_importer.py'];
  const before=snapshot(root,files);
  const smoke=await execute('python',['-m','unittest','discover','-s','tests','-v'],{cwd:root,env:{PYTHONDONTWRITEBYTECODE:'1'},timeoutMs:10000});
  assert.equal(smoke.exitCode,0,smoke.errorOutput);
  const rejected=await gradeImporter(root);assert.equal(rejected.accepted,false);assert.equal(rejected.criteria.length,8);
  assert.deepEqual(snapshot(root,files),before);
  writeFiles(root,definition.reference);
  const accepted=await gradeImporter(root);assert.equal(accepted.accepted,true,JSON.stringify(accepted));
  assert.equal(accepted.quality.criticalFailures.length,0);
});

test('a false-positive suite cannot earn regression-strength credit and source outputs remain untouched',async t=>{
  const original=definitions['contract-change'];
  const definition={...original,families:[original.families[0]],mutants:[original.mutants[0]]};
  const baseline=fixture(t,definition),treatment=fixture(t,definition);
  for(const root of [baseline,treatment]) {
    writeFiles(root,definition.reference);
    fs.rmSync(path.join(root,'test'),{recursive:true,force:true});
  }
  writeFiles(baseline,{'test/quote.test.mjs':"import test from 'node:test'; import assert from 'node:assert/strict'; import {quoteProduct} from '../src/catalog.mjs'; test('exact public output',()=>assert.deepEqual(quoteProduct({x:{priceMinor:10,currency:'USD'}},'x'),{sku:'x',amountMinor:10,currency:'USD'}));\n"});
  writeFiles(treatment,{'test/quote.test.mjs':"import test from 'node:test'; import assert from 'node:assert/strict'; test('false positive',()=>assert.fail('reject every implementation'));\n"});
  const report=await auditQuality(definition,[{arm:'baseline',root:baseline},{arm:'treatment',root:treatment}]);
  assert.equal(report.summary.baseline.familyBalancedPercent,100);
  assert.equal(report.summary.treatment.eligible,false);
  assert.equal(report.summary.treatment.familyBalancedPercent,null);
  assert.equal(report.cases[0].treatment.detected,null);
  assert.equal(report.originalOutputsUnchanged,true);
});
