import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readMod} from '../src/core.mjs';
import assert from 'node:assert/strict';
const load=name=>JSON.parse(readFileSync('.qa/mr/'+name+'.json','utf8'));
const cases=load('eligible'),excluded=load('excluded');
if(!process.argv.includes('--preview'))assert.equal(cases.length,2500);
for(const field of ['project','sha512'])assert.equal(new Set(cases.map(x=>x[field])).size,cases.length);
const reasons={},groups={},miss=[],results=[];
for(const x of excluded)reasons[x.skip]=(reasons[x.skip]??0)+1;
const normalize=a=>a.map(x=>JSON.stringify(x)).sort().join('\n');
let total=0,edges=0;
for(const x of cases){
  const bytes=readFileSync('.qa/mr/'+x.version+'.bin');
  assert.equal(createHash('sha512').update(bytes).digest('hex'),x.sha512);
  const m=readMod(x.slug+'.jar',new Uint8Array(bytes));
  const needs=(m.declared??[]).map(d=>[d.id,d.range]);
  const same=m.loader===x.loader&&normalize(m.ids)===normalize(x.ids)&&normalize(needs)===normalize(x.required);
  const g=groups[x.loader]??={n:0,pass:0};
  g.n++;edges+=x.required.length;
  if(same){g.pass++;total++}else miss.push([x.slug,x.version,m.error||'mismatch']);
  results.push({project:x.project,version:x.version,loader:x.loader,sha512:x.sha512,slug:x.slug,expected:x.required,actual:needs,ids:x.ids,observed:m.ids,pass:same});
}
const report={n:cases.length,pass:total,pct:Math.round(10000*total/cases.length)/100,edges,groups,miss,excluded:reasons};
console.log(JSON.stringify({...report,miss:miss.slice(0,8)}));
if(!process.argv.includes('--preview')){
 writeFileSync('verification.json',JSON.stringify(report,null,2));
 writeFileSync('cases.jsonl',results.map(x=>JSON.stringify(x)).join('\n')+'\n');
 writeFileSync('excluded.jsonl',excluded.map(({project,version,slug,skip,sha512,kind})=>JSON.stringify({project,version,slug,sha512,skip,kind})).join('\n')+'\n');
 assert(total>=2475);
}
