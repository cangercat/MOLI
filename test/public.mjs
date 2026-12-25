// Download the original releases into the ignored test directory. Never run the JARs.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir, readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const mods = '.qa/yacl/mods';
await mkdir(mods, {recursive:true});
for (const [repo, tag, name, sha512] of [
  ['FabricMC/fabric','0.92.2+1.20.1','fabric-api-0.92.2+1.20.1.jar',
   'a9b461e9e28871002072337adc69e829f5a59c05a39ffe1f6a27df7daff392ac25c8e5a6c01ff340b3eef99cecc42b21c012766a7c87446ca442f9ea1b04aca6'],
  ['isXander/YetAnotherConfigLib','3.6.2+1.20.1-fabric','YetAnotherConfigLib-3.6.2+1.20.1-fabric.jar',
   'f155e42f9af56e552b422fe8906331366de0c957f2bf3910820bc6531980ce9004fe61e61f2b7860fe56ceb63da4cac84a807f8017e309cc3fe01c2f1ef8d031']
]) {
  execFileSync('gh',['release','download',tag,'--repo',repo,'--pattern',name,'--dir',mods,'--skip-existing'],{stdio:'inherit'});
  const file=await readFile(mods+'/'+name);
  assert.equal(createHash('sha512').update(file).digest('hex'),sha512,name);
  console.log('Verified',name);
}
