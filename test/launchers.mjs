import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {zipSync,strToU8} from 'fflate';
await mkdir('.qa',{recursive:true});
const base=await mkdtemp(resolve('.qa/launcher-'));
const jar=zipSync({'fabric.mod.json':strToU8(JSON.stringify({schemaVersion:1,id:'flower',version:'1.0.0',name:'茉莉 </script> <script>other()</script>'}))});
const cases=['Prism/instances/模组 测试/.minecraft','MultiMC/instances/1/minecraft','HMCL/.minecraft/versions/1.20.1','PCL/.minecraft/versions/新包','ModrinthApp/profiles/First Pack','CurseForge/minecraft/Instances/Example','vanilla/.minecraft','custom/任意 目录'];
let report;
for(const layout of cases){
 const root=join(base,layout),dir=join(root,'mods');
 await mkdir(dir,{recursive:true});
 await writeFile(join(dir,'flower 01.jar'),jar);
 const call=(...args)=>JSON.parse(execFileSync(process.execPath,[resolve('dist/moli.mjs'),...args],{encoding:'utf8',env:{...process.env,INST_MC_DIR:root}}));
 const scan=call('scan',root);
 assert.deepEqual(scan.mods[0].ids,['flower']);assert.deepEqual(scan,call('scan',dir));
 assert.deepEqual(scan,call('prism'));
 const path=join(root,'report.html');
 call('report',root,path);report=await readFile(path,'utf8');
 assert(!report.includes('<script>other()'));
 assert(report.includes('moli-local'));
 const plan=join(root,'plan.json');
 call('plan',root,plan,'flower 01.jar');
 call('apply',root,plan,'--confirm');assert.equal(call('scan',root).mods.length,0);
 call('restore',root,plan,'--confirm');assert.deepEqual(call('scan',root),scan);
}
await writeFile('.qa/launcher-report.html',report);
console.log('PASS',cases.length,'synthetic layouts, built CLI, scan/plan/apply/restore/report');
