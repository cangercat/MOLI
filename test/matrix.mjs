import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readMod} from '../src/core.mjs';
const src=JSON.parse(readFileSync('.qa/mr/matrix.json'));
assert.equal(new Set(src.map(x=>x.project)).size,2500);
const normal=a=>a.map(x=>JSON.stringify(x)).sort().join('\n');
let count=0,ok=0,mixed=0;
for(const x of src){
  const data=new Uint8Array(readFileSync('.qa/mr/'+x.version+'.bin'));
  assert.equal(createHash('sha512').update(data).digest('hex'),x.sha512);
  if(x.manifests.length>1)mixed++;
  for(const m of x.manifests){
    count++;
    if(m.invalid){m.pass=false;continue}
    const actual=readMod('sample.jar',data,m.loader);
    m.pass=!actual.error&&!actual.ambiguous&&actual.loader===m.loader&&normal(actual.ids)===normal(m.ids)&&normal(actual.declared.map(d=>[d.id,d.range]))===normal(m.required);
    if(m.pass)ok++;else m.reason=actual.reason||'mismatch';
  }
}
const bad=src.filter(x=>x.manifests.some(d=>!d.pass));
const report={projects:src.length,pass:src.length-bad.length,manifests:count,passedManifests:ok,mixed,miss:bad.map(m=>m.slug)};
writeFileSync('matrix.json',JSON.stringify(report,null,2));
writeFileSync('matrix.jsonl',src.map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log(report);
assert(report.pass>=2475);
