import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkUpgrade,parseTarget,hashForUpgrade} from '../src/upgrade.mjs';
import {digest} from '../src/core.mjs';
const t=parseTarget('1.21.1','Fabric');
const hash=n=>n.toString(16).padStart(128,'0');
const item=n=>({file:'private-folder-'+n+'.jar',name:'local name',sha512:hash(n),version:'1.0'});
const version=(n,target,opts={})=>({
  id:'v'+n,project_id:'p'+n,version_type:'release',version_number:target?'2.0':'1.0',
  loaders:['fabric'],game_versions:[target?'1.21.1':'1.20.1'],files:[{hashes:{sha512:hash(target?n+500:n)}}],...opts
});
function mock(map,calls=[]){
  return async (url,init)=>{
    const {hashes,algorithm,...filters}=JSON.parse(init.body);
    assert.equal(algorithm,'sha512');
    assert.equal(init.method,'POST');
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    assert(!init.body.includes('private-folder'));
    const updating=url.endsWith('/update');
    assert.equal(url,'https://api.modrinth.com/v2/version_files'+(updating?'/update':''));
    assert.deepEqual(filters,updating?{loaders:['fabric'],game_versions:['1.21.1'],version_types:['release']}:{});
    calls.push(hashes.length);
    const result=Object.fromEntries(hashes.map(h=>[h,map(parseInt(h,16),updating)]));
    return Response.json(result);
  };
}
test('match by exact installed file, project, release channel, game and loader',async()=>{
  const calls=[];
  const data=await checkUpgrade([...Array.from({length:8},(_,i)=>item(i+1)),{file:'bad.jar'}],t,{request:mock((n,up)=>{
    if(n===1)return version(1,false,{game_versions:['1.21.1']});
    if(n===4)return undefined;
    if(n===8&&!up)return version(8,false,{files:[]});
    if(!up)return version(n,false);
    if(n===2)return version(n,true);
    if(n===3)return undefined;
    if(n===5)return version(n,true,{project_id:'different'});
    if(n===6)return version(n,true,{loaders:['forge']});
    return version(n,true,{version_type:'beta'});
  },calls)});
  assert.deepEqual(calls,[8,5]);
  assert.deepEqual(data.items.map(x=>x.status),['current','available','waiting','unknown','unknown','unknown','unknown','unknown','unknown']);
  assert.equal(data.items[1].targetVersion,'2.0');
  assert.deepEqual(data.counts,{current:1,available:1,waiting:1,unknown:6});
  assert.equal(data.allListed,false);
  assert(!JSON.stringify(data).includes(hash(1)));
});
test('deduplicates across batches and retains local rows',async()=>{
  const calls=[];
  const data=await checkUpgrade([...Array.from({length:103},(_,i)=>item(i)),item(0)],t,{request:mock((n,up)=>version(n,up),calls)});
  assert.deepEqual(calls,[100,100,3,3]);
  assert.equal(data.items.length,104);
  assert.equal(data.allListed,true);
});
test('network problems and stale or malformed results cannot become a green light',async()=>{
  for(const request of [async()=>Response.json({}, {status:429}),async()=>{throw Error('offline')},async()=>Response.json([])]){
    const data=await checkUpgrade([item(1),item(2)],t,{request});
    assert.equal(data.counts.unknown,2);
    assert.equal(data.allListed,false);
    assert.ok(data.errors.length);
  }
  const data=await checkUpgrade([item(1)],t,{request:async(url,init)=>url.endsWith('/update')?Response.json({}, {status:503}):mock(n=>version(n,false))(url,init)});
  assert.equal(data.counts.waiting,0);
  assert.equal(data.counts.unknown,1);
  const ctrl=new AbortController();ctrl.abort();
  await assert.rejects(checkUpgrade([item(1)],t,{signal:ctrl.signal}),{name:'AbortError'});
});
test('guards stale scan, no entries, unsupported targets',async()=>{
  const bytes=new Uint8Array([1,3,5]);
  assert.equal((await hashForUpgrade(bytes,await digest(bytes))).length,128);
  await assert.rejects(hashForUpgrade(bytes,'f'.repeat(64)),/变化/);
  assert.throws(()=>parseTarget('','Forge'));
  assert.throws(()=>parseTarget('1.21/?','forge'));
  assert.throws(()=>parseTarget('1.20.1','unsupported'));
  assert.deepEqual(parseTarget(' 26.4.1 ','NeoForge'),{game:'26.4.1',loader:'neoforge'});
  await assert.rejects(checkUpgrade([],t));
});
