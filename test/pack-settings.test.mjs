import {test} from 'node:test';
import assert from 'node:assert/strict';
import {strToU8,unzipSync,zipSync} from 'fflate';
import {readInstance,readPack,compareSettings,backupSettings,isSetting} from '../src/pack-settings.mjs';
import {dropFiles} from '../src/import.mjs';

const index=(files=[])=>JSON.stringify({formatVersion:1,game:'minecraft',name:'New Pack',files});
const file=(path,data)=>Object.assign(new File([data],path.split('/').at(-1)),{relative:'Test/'+path});
const item=(path,text='value=original')=>file('.minecraft/'+path,text);
const list=(s,name='overrides')=>file('mrpack/'+name+'.txt',s);
const old=(items=[])=>file('mrpack/modrinth.index.json',index(items));
const archive=(entries={},options={})=>zipSync(Object.fromEntries(Object.entries({'modrinth.index.json':index(),...entries}).map(([path,data])=>[path,typeof data==='string'?strToU8(data):data])),options);
const pack=(entries,options)=>readPack(file('Version.mrpack',archive(entries,options)));
const names=(r,k)=>r.groups[k].map(i=>i.path);

test('client override wins, old lists identify removals, plain settings stay separate',async()=>{
  const local=await readInstance([old(),item('options.txt','local'),item('config/keep.toml','unchanged'),item('config/汉字/config.json5'),
    item('shaderpacks/light.zip.txt'),item('defaultconfigs/old.cfg'),list('defaultconfigs/old.cfg\r\noptions.txt\n'),
    list('shaderpacks/light.zip.txt','client-overrides')]);
  const newer=await pack({'overrides/options.txt':'local','client-overrides/options.txt':'client',
    'overrides/config/keep.toml':'unchanged','server-overrides/defaultconfigs/old.cfg':'ignored',
    'overrides/config/added.properties':'added'});
  const r=await compareSettings(local,newer);
  assert.equal(r.identical,1);assert.equal(r.risks,3);
  assert.deepEqual(names(r,'replace'),['options.txt']);
  assert.deepEqual(names(r,'remove'),['shaderpacks/light.zip.txt','defaultconfigs/old.cfg']);
  assert.deepEqual(names(r,'other'),['config/汉字/config.json5']);
  assert.equal(local.warnings.length,0);
  const zip=unzipSync(await backupSettings(r,new Set([0,3])));
  assert.deepEqual(Object.keys(zip),['options.txt','config/汉字/config.json5']);
  assert.equal(new TextDecoder().decode(zip['options.txt']),'local');
  await assert.rejects(backupSettings(r,new Set()),/勾选/);
  await assert.rejects(backupSettings(r,new Set([99])),/清单/);
});

test('missing or invalid old index suppresses removal, direct downloads remain uncertain',async()=>{
  const base=[item('options.txt'),item('config/a.toml'),list('config/a.toml')];
  const newer=await pack({'modrinth.index.json':index([{path:'options.txt'}])});
  for(const local of [base,[...base,file('mrpack/modrinth.index.json','{')],[old(),...base.slice(0,2)]]){
    const source=await readInstance(local);
    const r=await compareSettings(source,newer);
    assert.equal(r.risks,0);assert.equal(r.groups.unknown.length,2);assert(source.warnings.length);
  }
  const managed=await readInstance([old([{path:'config/a.toml'}]),item('config/a.toml'),list('config/b.cfg')]);
  assert.deepEqual(names(await compareSettings(managed,newer),'unknown'),['config/a.toml']);
  const fallback=await readInstance([file('config/a.cfg','a')]);
  assert.equal((await compareSettings(fallback,await pack({'overrides/config/a.cfg':'b'}))).risks,1);
});

test('worlds, auth files and unsafe paths are excluded from selectable settings',async()=>{
  for(const path of ['../options.txt','config/nul.toml','config/a.. /foo.json','config/<name>.cfg','config/../../x.cfg',
    'config/./x.cfg','config/C:\\bad.cfg','/config/a.txt','config/.private.txt','config/x:bad.json',
    'config/oauth.json','config/token.conf','config/accounts.txt','config/foo.jar','saves/test/options.txt',
    'logs/a.log','resourcepacks/options.txt','screenshots/x.txt','config/credentials/list.yml','config/auth.json','config/logs/chat.txt']){
    assert.equal(isSetting(path),false,path);
  }
  for(const path of ['config/a.json','config/nested/deep/more.yml','config/花.toml','optionsof.txt','optionsshaders.txt','shaderpacks/water.zip.txt'])assert(isSetting(path));
  const files=[item('options.txt'),item('config/access_token.txt'),item('saves/world/level.dat'),item('config/large.txt',new Uint8Array(4*1024**2+1))];
  const instance=await readInstance(files);
  assert.equal(instance.local.size,1);assert.match(instance.warnings.join(''),/4 MiB/);
  await assert.rejects(readInstance([item('config/settings.cfg'),item('config/Settings.cfg')]),/重名/);
  await assert.rejects(readInstance([item('options.txt'),file('minecraft/config/a.txt','abc')]),/多个/);
  await assert.rejects(readInstance([item('config/secret.txt')]),/没有/);
});

test('reject damaged, duplicate, oversized or escaping archive metadata',async()=>{
  await assert.rejects(pack({'modrinth.index.json':'{}'}),/索引/);
  await assert.rejects(pack({'modrinth.index.json':index([{path:'../config/x.yml'}])}),/路径/);
  await assert.rejects(pack({'overrides/../options.txt':'no'}),/不支持的路径/);
  await assert.rejects(pack({'overrides/config/a.cfg':'x','overrides/config/A.cfg':'b'}),/重复/);
  await assert.rejects(pack({'modrinth.index.json':new Uint8Array(4*1024**2+1)}),/整合包目录/);
  await assert.rejects(readPack(file('bad.mrpack',archive().slice(0,-2))),/整合包目录/);
  await assert.rejects(readPack(file('bad.zip','bad')),/\.mrpack/);
  const bad=archive({'overrides/options.txt':'z'}, {level:0});
  const marker=Buffer.from(bad).indexOf('overrides/options.txt')+'overrides/options.txt'.length;
  bad[marker]^=1;
  const result=await compareSettings(await readInstance([item('options.txt')]),await readPack(file('bad.mrpack',bad)));
  assert.equal(result.groups.unknown.length,1);
  assert.equal(result.risks,0);
});

test('only read matching entries, verify local content again on export',async()=>{
  const large=new Uint8Array(6*1024**2);
  const data=archive({'overrides/options.txt':'new','overrides/config/large.json':large,'overrides/mods/skip.jar':large},{level:0});
  const f=file('large.mrpack',data);
  let read=0;
  f.slice=(...args)=>{const b=Blob.prototype.slice.call(f,...args);read+=b.size;return b};
  const source=await readInstance([item('options.txt'),item('config/large.json')]);
  const report=await compareSettings(source,await readPack(f));
  assert.equal(report.groups.unknown.length,1);
  assert.equal(report.risks,1);assert(read<100000);
  report.rows[0].file=item('options.txt','value=modified');
  await assert.rejects(backupSettings(report,new Set([0])),/变化/);
});

test('dropping an instance only traverses settings and the Prism metadata',async()=>{
  function dir(name,children){
    let pending=children;
    return {name,isDirectory:true,createReader:()=>({readEntries:done=>{done(pending);pending=[]}})};
  }
  const leaf=(name)=>({name,isFile:true,file:done=>done(new File(['ok'],name))});
  const fake=dir('Test',[dir('minecraft',[dir('config',[dir('foo',[leaf('test.toml')])]),leaf('options.txt'),
    {name:'saves',isDirectory:true,createReader:()=>assert.fail('unexpected world data')}]),
    dir('mrpack',[leaf('overrides.txt'),leaf('modrinth.index.json')])]);
  const result=await dropFiles({items:[{webkitGetAsEntry:()=>fake}]},'instance');
  assert.deepEqual(result.map(f=>f.relative),['Test/minecraft/config/foo/test.toml','Test/minecraft/options.txt','Test/mrpack/overrides.txt','Test/mrpack/modrinth.index.json']);
});
