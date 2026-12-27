import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve,dirname} from 'node:path';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {zipSync,strToU8,unzipSync} from 'fflate';
import assert from 'node:assert/strict';

const executablePath=process.env.CHROME_PATH||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium','/usr/bin/google-chrome'
].find(existsSync);
if(!executablePath)throw new Error('Set CHROME_PATH to a local Chromium browser executable.');
const index=JSON.stringify({formatVersion:1,game:'minecraft',files:[],name:'海边小镇 · 春季更新'});
const cfg={
  '.minecraft/options.txt':'music:0.5',
  '.minecraft/config/sodium-options.json':'{"quality":"medium"}',
  '.minecraft/config/map/map.toml':'distance=1000',
  '.minecraft/config/keys.json':'{}',
  '.minecraft/config/cookies.json':'not a setting',
  '.minecraft/config/language.json':'{}',
  '.minecraft/shaderpacks/quiet.zip.txt':'bloom=true',
  '.minecraft/saves/level.dat':'test data',
  'mrpack/overrides.txt':'config/map/map.toml\noptions.txt\n',
  'mrpack/client-overrides.txt':'config/sodium-options.json\nshaderpacks/quiet.zip.txt\n',
  'mrpack/modrinth.index.json':index
};
const update=zipSync({
  'modrinth.index.json':strToU8(index),
  'overrides/options.txt':strToU8('music:1.0'),
  'overrides/config/sodium-options.json':strToU8('{}'),
  'client-overrides/config/sodium-options.json':strToU8(cfg['.minecraft/config/sodium-options.json']),
  'overrides/config/keys.json':strToU8('{"new":1}')
});
await mkdir('.qa',{recursive:true});
const instance=await mkdtemp(resolve('.qa/海边小镇 '));
for(const [name,value] of Object.entries(cfg)){
  const path=resolve(instance,name);
  await mkdir(dirname(path),{recursive:true});await writeFile(path,value);
}
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--no-first-run']});
try{
  const page=await browser.newPage({offline:true,viewport:{width:1250,height:865}});
  page.setDefaultTimeout(10000);
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('network')});
  const action=n=>page.locator('[data-act="'+n+'"]');
  const report=page.locator('.pack-report');
  const pack=(buffer)=>({name:'新版.mrpack',mimeType:'application/zip',buffer:Buffer.from(buffer)});
  const choose=async(name,input)=>{
    const [file]=await Promise.all([page.waitForEvent('filechooser'),action(name).click()]);
    await file.setFiles(input);
    await page.waitForFunction(()=>!document.getElementById('app').hasAttribute('aria-busy'));
  };
  const view=async width=>{
    await page.setViewportSize({width,height:865});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  await page.goto(pathToFileURL(resolve('dist/MOLI.html')).href);
  await page.click('[data-tab="1"]');await action('packmode-config').click();
  await choose('instance',instance);
  await choose('updatepack',pack(update));
  await report.waitFor();
  assert.match(await report.textContent(),/4 项配置可能变化/);
  assert.match(await report.textContent(),/内容相同 1 项/);
  assert.doesNotMatch(await report.textContent(),/cookies|level.dat/);
  assert(await action('savepack').isDisabled());
  await action('markrisks').click();
  assert.equal(await report.locator('input:checked').count(),4);
  await page.screenshot({path:'.qa/pack-result.png',fullPage:true});
  await view(390);await page.screenshot({path:'.qa/pack-mobile.png',fullPage:true});
  await view(320);await view(960);
  await report.locator('.row').filter({hasText:'options.txt'}).click();
  await action('packmode-mods').click();await page.locator('[data-act=dir-1]').waitFor();
  await action('packmode-config').click();
  assert.equal(await report.locator('input:checked').count(),3);
  const [d]=await Promise.all([page.waitForEvent('download'),action('savepack').click()]);
  const files=unzipSync(await readFile(await d.path()));
  assert.deepEqual(Object.keys(files).sort(),['config/keys.json','config/map/map.toml','shaderpacks/quiet.zip.txt']);
  for(const [path,body] of Object.entries(files))assert.equal(new TextDecoder().decode(body),cfg['.minecraft/'+path]);
  await choose('updatepack',pack('bad'));
  assert.match(await page.locator('#message').innerText(),/整合包目录/);
  assert.equal(await report.count(),0);
  await choose('updatepack',pack(update));await report.waitFor();
  assert.equal(await report.locator('input:checked').count(),0);
  await choose('instance',resolve(instance,'.minecraft'));
  await report.waitFor();assert.match(await page.locator('#app').innerText(),/无法确认移除风险/);
  assert.match(await report.innerText(),/2 项配置可能变化/);
  assert.match(await report.innerText(),/需核对 3 项/);
  await action('forget-instance').click();
  assert.equal(await report.count(),0);
  assert.deepEqual(issues,[]);
  for(const [path,body] of Object.entries(cfg))assert.equal(await readFile(resolve(instance,path),'utf8'),body);
  console.log('PASS · offline Prism settings, client overrides, missing manifest, ZIP selection, stale inputs, mobile and local originals');
}finally{await browser.close()}
