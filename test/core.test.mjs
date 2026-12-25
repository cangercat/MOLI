import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {mkdtemp,writeFile,readFile,mkdir,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readMod,analyze,mergeKeys,migration,snapshot} from '../src/core.mjs';
import {selectJars,importSnapshot} from '../src/import.mjs';
import {plan,scan,change} from '../src/cli.mjs';

const manifest=(id,extra={})=>strToU8(JSON.stringify({schemaVersion:1,id,name:id,version:'1.1.0',...extra}));
const jar=(key,extra={})=>zipSync({'fabric.mod.json':manifest(key,extra)});
const mod=(key,depends={},extra={})=>readMod(key+'.jar',jar(key,{depends,...extra}));
test('transitive and shared relationships are independent',()=>{
 const all=[mod('core'),mod('x',{core:'*'}),mod('y',{x:'*'}),mod('z',{core:'*'})];
 const r=analyze(all,['x.jar']);assert.deepEqual(r.affected.map(m=>m.name),['y']);
 assert.deepEqual(r.shared,['core ← z']);assert(!r.canDisable);
 assert(analyze(all,['x.jar','y.jar']).canDisable);
 assert.deepEqual(analyze(all,['y.jar']).unused,['x']);
});
test('cycles terminate, optional dependencies do not cascade',()=>{
 const a=analyze([mod('aa',{bb:'*'}),mod('bb',{aa:'*'}),mod('cc',{},{recommends:{aa:'*'}})],['aa.jar']);
 assert.equal(a.affected.length,1);assert.deepEqual(a.optional,['cc · aa']);
});
test('nested JARs and aliases are supplied by their owner',()=>{
 const data=zipSync({'fabric.mod.json':manifest('big',{jars:[{file:'a.jar'}]}),'a.jar':jar('inner',{provides:['alias']})});
 const all=[readMod('big.jar',data),mod('leaf',{alias:'*'})];
 assert.equal(analyze(all).problems.length,0);assert.equal(analyze(all,['big.jar']).affected[0].name,'leaf');
});
test('alternative providers and duplicate roots',()=>{
 const all=[mod('cat',{}, {provides:['alias']}),mod('dog',{}, {provides:['alias']}),mod('tea',{alias:'*'})];
 assert(analyze(all,['cat.jar']).canDisable);
 assert(!analyze([...all,mod('cat')],['dog.jar']).canDisable);
});
test('malformed or missing dependencies block changes',()=>{
 const bad=readMod('bad.jar',new Uint8Array([1,2]));
 assert(!analyze([mod('abc'),bad],['abc.jar']).canDisable);
 assert(!analyze([mod('abc',{missing:'*'})],['abc.jar']).canDisable);
 assert.equal(analyze([mod('abc',{leaf:'>=2.0.0'}),mod('leaf')]).problems.length,1);
});
test('multi-loader manifest needs explicit choice, server dependencies ignored',()=>{
 const s=strToU8('[[mods]]\nmodId="neo"\nversion="2"\n[[dependencies.neo]]\nmodId="servermod"\nside="SERVER"\n[[dependencies.neo]]\nmodId="lib"\ntype="REQUIRED"');
 const data=zipSync({'fabric.mod.json':manifest('fab'),'META-INF/neoforge.mods.toml':s});
 assert(!analyze([readMod('a.jar',data)],['a.jar']).canDisable);
 const n=readMod('a.jar',data,'NeoForge');assert.deepEqual(n.ids,['neo']);assert.deepEqual(n.needs.map(x=>x.id),['lib']);
});
test('new keybinds only, preserve target settings, detect conflicts',()=>{
 const a='key_jump:key.keyboard.g\nkey_mod:key.keyboard.c\n',b='renderDistance:9\r\nkey_jump:key.keyboard.space\r\nkey_menu:key.keyboard.g\r\n';
 const k=mergeKeys(a,b);assert.equal(k.conflicts.length,1);assert.equal(k.extra.length,1);
 assert.equal(mergeKeys(a,b,new Set(['key_jump'])).output,b);
 assert.equal(k.output,b.replace('keyboard.space','keyboard.g'));
 assert.throws(()=>mergeKeys(a+a,b));
});
test('compare three baselines and retain local-only changes',()=>{
 const m=id=>({...mod(id),hash:'a'.repeat(64)});
 const before=[m('a')],mine=[m('a'),m('b'),m('c')],next=[m('a'),m('c')];
 assert.deepEqual(migration(before,mine,next).map(r=>r.action),['额外添加，待迁移','新版已收录']);
 assert.equal(importSnapshot(snapshot(mine)).length,3);
});
test('select one mods directory and ignore launcher libraries',()=>{
 const f=path=>({name:path.split('/').at(-1),webkitRelativePath:path});
 assert.equal(selectJars([f('root/libraries/lib.jar'),f('root/mods/m.jar')]).length,1);
 assert.throws(()=>selectJars([f('a/mods/a.jar'),f('b/mods/b.jar')]));
});
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'moli-check-'));const dir=join(root,'mods');
 t.after(async()=>{assert(root.startsWith(join(tmpdir(),'moli-check-')));await rm(root,{recursive:true,force:true})});
 await mkdir(dir);await writeFile(join(dir,'a.jar'),jar('aa'));
 await writeFile(join(dir,'b.jar'),jar('bb',{depends:{aa:'*'}}));
 return {dir,root};
}
test('disable and restore in a disposable copy, no overwrite',async t=>{
 const {dir,root}=await fixture(t),before=await scan(root);
 assert.throws(()=>plan(before,['a.jar']));assert.throws(()=>plan(before,['../a.jar']));
 const p=plan(before,['b.jar']);await change(dir,p);
 assert.deepEqual((await readdir(dir)).sort(),['a.jar','b.jar.disabled']);await change(root,p,true);
 assert.deepEqual(await scan(dir),before);
 await writeFile(join(dir,'b.jar.disabled'),'preserved');
 await assert.rejects(change(dir,p));assert.equal(await readFile(join(dir,'b.jar.disabled'),'utf8'),'preserved');
});
test('stale plans and edited backups fail without touching contents',async t=>{
 const {dir}=await fixture(t),p=plan(await scan(dir),['b.jar']);
 await writeFile(join(dir,'extra.jar'),jar('extra'));await assert.rejects(change(dir,p));
 const next=plan(await scan(dir),['b.jar']);await change(dir,next);
 await writeFile(join(dir,'b.jar.disabled'),'changed');await assert.rejects(change(dir,next,true));
 assert.equal(await readFile(join(dir,'b.jar.disabled'),'utf8'),'changed');
});
