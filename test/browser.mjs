import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {unzipSync,zipSync,strToU8} from 'fflate';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const executablePath=process.env.CHROME_PATH||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium', '/usr/bin/google-chrome'
].find(existsSync);
if(!executablePath)throw new Error('Set CHROME_PATH to a local Chromium browser executable.');
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--no-first-run']});
const page=await browser.newPage({offline:true,viewport:{width:1380,height:870}});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('network')});
const act=a=>'[data-act="'+a+'"]';
const click=a=>page.click(act(a));
async function load(action,file){
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click(action)]);
 await chooser.setFiles(file);
 await page.waitForFunction(()=>!document.getElementById('app').hasAttribute('aria-busy'));
}
async function exportAs(action){
 const [f]=await Promise.all([page.waitForEvent('download'),click(action)]);
 return readFile(await f.path());
}
const resize=async width=>{await page.setViewportSize({width,height:870});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))};
try{
 page.setDefaultTimeout(4000);
 await mkdir('.qa/web/mods',{recursive:true});
 for(const [id,needs] of [['spring',{}],['orchard',{spring:'*'}],['seat',{}]]){
  await writeFile('.qa/web/mods/'+id+'.jar',zipSync({'fabric.mod.json':strToU8(JSON.stringify({id,name:id,schemaVersion:1,version:'1.0.0',depends:needs}))}));
 }
 await page.goto(pathToFileURL(resolve('dist/MOLI.html')).href);
 await page.screenshot({path:'.qa/home.png'});
 await resize(390);await page.screenshot({path:'.qa/mobile.png',fullPage:true});
 await click('demo');assert(await page.locator(act('plan')).isDisabled());await click('cascade');await click('clear');
 await resize(1280);await load('dir',resolve('.qa/web/mods'));
 assert.equal(await page.locator('.row').count(),3);
 const snap=await exportAs('snapshot');await writeFile('.qa/web/check.json',snap);
 await page.locator('.row').filter({hasText:'spring'}).click();
 assert(await page.locator(act('plan')).isDisabled());await click('cascade');
 const p=JSON.parse((await exportAs('plan')).toString('utf8'));
 assert.deepEqual(p.files.sort(),['orchard.jar','spring.jar']);
 assert.deepEqual(Object.keys(unzipSync(await exportAs('zip'))).sort(),['mods/orchard.jar.disabled','mods/seat.jar','mods/spring.jar.disabled']);
 await page.click('[data-tab="1"]');await click('reuse');
 await load('list-0','.qa/web/check.json');await load('dir-2',resolve('.qa/web/mods'));
 assert.deepEqual(JSON.parse((await exportAs('diff')).toString('utf8')),[]);
 await page.click('[data-tab="2"]');
 const opt=(key)=>({name:'options.txt',mimeType:'text/plain',buffer:Buffer.from('foo:1\nkey_jump:key.keyboard.'+key+'\n')});
 await load('txt-0',opt('r'));await load('txt-1',opt('w'));
 assert.equal((await exportAs('options')).toString('utf8'),'foo:1\nkey_jump:key.keyboard.r\n');
 await resize(390);await page.click('[data-tab="0"]');await resize(390);await click('clear');
 if(process.env.PUBLIC_FIXTURE){
  await resize(1280);await load('dir',resolve('.qa/yacl/mods'));
  assert.equal(await page.locator('.row').count(),2);
  await page.locator('.row').filter({hasText:'Fabric API'}).click();
  assert(await page.locator('#report').getByText(/YetAnotherConfigLib/).count()>0);
  await page.screenshot({path:'.qa/deps.png'});
 }
 if(process.env.AUDIT){
   await page.goto(pathToFileURL(resolve('dist/MOLI-audit.html')).href);
   await page.selectOption('#state','未通过');assert.equal(await page.locator('tbody tr').count(),16);
   await page.selectOption('#state','通过');assert.match(await page.textContent('#n'),/^2484 /);
   await page.selectOption('#state','未入样');assert.match(await page.textContent('#n'),/^269 /);
   await page.goto(pathToFileURL(resolve('.qa/launcher-report.html')).href);
   assert.equal(await page.locator('.row').count(),1);assert(await page.locator('.row').textContent().then(t=>t.includes('</script>')));
   assert.equal(await page.locator('#report').count(),1);
 }
 assert.deepEqual(errors,[]);console.log('PASS · offline import, impact, plan, ZIP, snapshots, migration, keys, viewport checks');
} finally {await browser.close()}
