// On demand only. Public Modrinth hashes from the fixed verification corpus, no local inventory.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {checkUpgrade,parseTarget} from '../src/upgrade.mjs';
const input=(await readFile('cases.jsonl','utf8')).trim().split('\n').map(row=>JSON.parse(row));
assert.equal(new Set(input.map(i=>i.sha512)).size,2500);
const target=process.argv[2]||'1.21.1';
const result=[];
const stats={at:new Date().toISOString(),target,groups:{},matched:0,verifiedListings:0,errors:[]};
const request=async(...args)=>{await pause(280);return fetch(...args)};
await mkdir('.qa',{recursive:true});
for(const loader of ['Fabric','Forge','NeoForge']){
  const group=input.filter(i=>i.loader===loader);
  const report=await checkUpgrade(group.map(i=>({file:i.slug+'.jar',sha512:i.sha512})),parseTarget(target,loader),{request});
  const rows=report.items.map((row,k)=>({slug:group[k].slug,loader,expected:group[k].project,matched:row.project===group[k].project,...row}));
  stats.groups[loader]={n:group.length,matched:rows.filter(x=>x.matched).length,...report.counts};
  stats.matched+=stats.groups[loader].matched;
  stats.errors.push(...report.errors);
  result.push(...rows);
  console.log(loader,stats.groups[loader]);
}
assert.equal(result.length,2500);
const positives=result.filter(x=>x.versionId);
for(let i=0;i<positives.length;i+=50){
  const batch=positives.slice(i,i+50);
  const url=new URL('https://api.modrinth.com/v2/versions');
  url.searchParams.set('ids',JSON.stringify(batch.map(x=>x.versionId)));
  const response=await request(url,{headers:{'User-Agent':'MOLI/0.3.0 (https://github.com/cangercat/MOLI)'},signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200);
  const records=new Map((await response.json()).map(v=>[v.id,v]));
  for(const r of batch){
    const official=records.get(r.versionId);
    r.verified=!!official&&official.project_id===r.expected&&official.version_type==='release'&&
      official.game_versions.includes(target)&&official.loaders.includes(r.loader.toLowerCase());
    if(r.verified)stats.verifiedListings++;
  }
}
stats.listings=positives.length;
console.log(JSON.stringify(stats));
await writeFile('.qa/upgrade-summary.json',JSON.stringify(stats,null,2));
await writeFile('.qa/upgrade-cases.jsonl',result.map(row=>JSON.stringify(row)).join('\n')+'\n');
assert(stats.matched>=2475);
assert.equal(stats.listings,stats.verifiedListings);
assert.deepEqual(stats.errors,[]);
