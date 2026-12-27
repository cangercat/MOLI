import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const live=process.env.MOLI_LIVE==='1';
const executablePath=process.env.CHROME_PATH||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium','/usr/bin/google-chrome'
].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--no-first-run']});
const page=await browser.newPage({viewport:{width:1280,height:860}});
page.setDefaultTimeout(15000);
const calls=[],errors=[];
const select=async (dir)=>{
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-act=dir]')]);
 await chooser.setFiles(resolve(dir));
 await page.waitForFunction(()=>!document.getElementById('app').hasAttribute('aria-busy'));
};
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().startsWith('https:'))calls.push([r.url(),r.postData()])});
page.on('console',m=>{if(m.type()==='error')console.log('browser:',m.text().slice(0,180))});
try{
 await mkdir('.qa',{recursive:true});
 let offline=false,ready=false;
 if(!live){
  // Intercept only the six-hour recheck. Keep browser UI and fetch timers real.
  await page.addInitScript(()=>{
    const schedule=window.setTimeout.bind(window),cancel=window.clearTimeout.bind(window);
    const pending=window.rechecks=new Map();
    let id=-1;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms!==6*60*60*1000)return schedule(fn,ms,...args);
      const key=id--;
      pending.set(key,()=>{pending.delete(key);return fn(...args)});
      return key;
    };
    window.clearTimeout=key=>{if(!pending.delete(key))cancel(key)};
    window.notices=[];
    window.Notification=class{
      static permission='granted';
      constructor(title,{body}){window.notices.push({title,body})}
    };
  });
  await page.route('https://api.modrinth.com/**',async route=>{
    if(offline)return route.fulfill({status:503,body:'offline',headers:{'Access-Control-Allow-Origin':'*'}});
    const data=route.request().postDataJSON(),update=!!data.loaders;
    const rows={};
    for(const [i,h] of data.hashes.entries()){
      if(update&&i===1&&!ready)continue;
      rows[h]={project_id:'p'+i,id:'v'+i,version_number:'3.1',game_versions:[update?'1.21.1':'1.20.1'],loaders:['fabric'],version_type:'release',files:[{hashes:{sha512:h}}]};
    }
    return route.fulfill({json:rows,headers:{'Access-Control-Allow-Origin':'*'}});
  });
 }
 await page.goto(pathToFileURL(resolve('dist/MOLI.html')).href);
 await page.click('[data-tab="3"]');
 assert(await page.locator('#lookup').isDisabled());
 await select(live?'.qa/yacl/mods':'.qa/web/mods');
 assert.equal(calls.length,0);
 await page.fill('#game','1.21.1');
 assert.equal(await page.inputValue('#destination'),'Fabric');
 await page.click('#lookup');
 await page.waitForSelector('[data-act=exportupgrade]');
 assert.equal(calls.length,2,await page.innerText('#app'));
 assert(!JSON.stringify(calls).includes('.jar'));
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-act=exportupgrade]')]);
 const report=JSON.parse(await readFile(await file.path(),'utf8'));
 console.log('Upgrade results',report.counts);
 assert.equal(report.counts.available,2);
 assert.equal(report.counts.waiting,live?0:1);
 await page.screenshot({path:'.qa/upgrade-'+(live?'public':'test')+'.png',fullPage:true});
 await page.setViewportSize({width:375,height:820});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'.qa/upgrade-mobile.png',fullPage:true});
 if(!live){
   const timers=()=>page.evaluate(()=>window.rechecks.size);
   await page.check('#watch');assert.equal(await timers(),1);
   await page.uncheck('#watch');assert.equal(await timers(),0);
   await page.check('#watch');await page.click('[data-tab="0"]');assert.equal(await timers(),0);
   await page.click('[data-tab="3"]');assert.equal(await timers(),0);
   await page.check('#watch');assert.equal(await timers(),1);
   const recheck=()=>page.evaluate(()=>[...window.rechecks.values()][0]());
   await recheck();assert.equal(await timers(),1);
   assert.equal(await page.evaluate(()=>window.notices.length),0);
   ready=true;
   await recheck();
   assert.equal(await timers(),0);assert.equal(await page.isChecked('#watch'),false);
   assert.match(await page.title(),/1\.21\.1.*已齐/);
   assert.match(await page.innerText('#upstatus'),/已停止/);
   const notices=await page.evaluate(()=>window.notices);
   assert.equal(notices.length,1);assert.match(notices[0].body,/1\.21\.1/);
   console.log('PASS · simulated 6h timer, re-arm on waiting, notify once, stop on ready/uncheck/tab exit');
 }
 await page.selectOption('#destination','NeoForge');
 assert.equal(await page.locator('[data-act=exportupgrade]').count(),0);
 if(!live){
   await page.route('https://api.modrinth.com/v2/version_files',async route=>{
     await new Promise(r=>setTimeout(r,550));await route.abort().catch(()=>{});
   },{times:1});
   const pending=page.waitForRequest('https://api.modrinth.com/v2/version_files');
   await page.click('#lookup');await pending;await page.click('#lookup');
   await page.waitForFunction(()=>document.querySelector('#upstatus').textContent.includes('取消'));
   assert.equal(await page.locator('[data-act=exportupgrade]').count(),0);
   offline=true;await page.click('#lookup');
   await page.waitForSelector('#findings .warn');
   assert.match(await page.innerText('#findings'),/无法确认 · 3/);
 }else{
   await page.click('#lookup');await page.waitForSelector('#findings .warn');
   assert.match(await page.innerText('#findings'),/暂未查到正式版 · 1/);
 }
 await page.click('[data-tab="0"]');
 assert.equal(await page.locator('.row').count(),live?2:3);
 assert.deepEqual(errors,[]);
 console.log('PASS · browser opt-in, fingerprints only, results, export, stale state, responsive, list reuse');
}finally{await browser.close()}
