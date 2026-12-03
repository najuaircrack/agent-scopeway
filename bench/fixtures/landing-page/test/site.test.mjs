import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the settled brief and real local documentation are present',()=>{
  const brief=JSON.parse(fs.readFileSync('brief.json','utf8'));
  assert.equal(brief.schemaVersion,1);
  assert(brief.facts.length>0 && brief.interactions.length===3);
  for(const file of ['site/docs/quickstart.html','site/docs/evidence.html'])assert(fs.readFileSync(file,'utf8').includes('../index.html'));
});
