import {zipSync} from 'fflate';
import {analyze,snapshot,migration,mergeKeys,digest} from './core.mjs';
import {garden} from './art.mjs';
import {createUpgradePanel} from './upgrade-panel.mjs';
import {createPackPanel} from './pack-panel.mjs';
import {selectJars,dropFiles,parseMods,importSnapshot} from './import.mjs';

const $=id=>document.getElementById(id), app=$('app'),msg=t=>$('message').textContent=t;
const esc=t=>String(t??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(label,action,style='ghost',disabled=false)=>`<button data-act="${action}" class="${style}" ${disabled?'disabled':''}>${esc(label)}</button>`;
const note=(t,w=false)=>`<div class="note ${w?'warn':''}">${esc(t)}</div>`;
const list=(ts)=>'<ul>'+ts.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>';
const table=(cols,rows)=>`<div class="table"><table><thead><tr>${cols.map(t=>'<th>'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
function save(name,data){
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type:'application/octet-stream'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
const upgrade=createUpgradePanel({app,btn,esc,note,save,msg});
const protection=createPackPanel({app,btn,esc,note,save,msg});
let protecting=false;
let tab=0,mods=[],files=[],chosen=new Set(),packs=[null,null,null],opts=[null,null],skip=new Set(),loader='',demo=false,busy=false,filter='';
function choose(type,slot='main'){
  const f=document.createElement('input');f.type='file';
  if(type==='dir')f.webkitdirectory=true;
  else if(type==='mrpack')f.accept='.mrpack';
  else if(type==='jar'){f.accept='.jar';f.multiple=true}
  else f.accept=type==='list'?'.json':'.txt';
  f.onchange=()=>guard(async()=>load([...f.files],slot));f.click();
}
async function guard(work){
  if(busy)return;busy=true;msg('');app.setAttribute('aria-busy','true');
  try{await work()}catch(e){msg(e.message||'无法读取文件，请重新选择。')}
  finally{busy=false;app.removeAttribute('aria-busy')}
}
function scan(list,loader){return parseMods(list,loader,(n,t)=>msg('正在本机读取模组　'+n+' / '+t))}
async function load(input,slot){
  if(!input.length)return;
  if(slot==='instance'||slot==='updatepack'){
    try{await protection.load(input,slot)}finally{draw()}
    return;
  }
  if(slot==='main'){
    if(upgrade.active)throw Error('请先取消当前的版本检查。');
    const next=selectJars(input);
    const items=await scan(next,loader);
    upgrade.reset();
    mods=items;files=next;demo=false;filter='';chosen.clear();
  }else if(tab===1){
    let result;
    if(input.length===1&&input[0].name.toLowerCase().endsWith('.json')){
      if(input[0].size>16*1024**2)throw Error('清单过大');
      result=importSnapshot(JSON.parse(await input[0].text()));
    }else result=await scan(selectJars(input),loader);
    packs[Number(slot)]=result;
  }else{
    if(input.length!==1||input[0].size>4*1024**2)throw Error('请选择一份 options.txt。');
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await input[0].arrayBuffer());
    if(!/^key_[^:\n]+:/m.test(text))throw Error('未找到键位，请选择 options.txt。');
    opts[Number(slot)]=text;skip.clear();
  }
  msg('');draw();
}
function sample(){
  const rows=[['flower_core','花园前置'],['lantern','纸灯',['flower_core']],['shelf','展示架',['flower_core']],['night','夜色灯饰',['lantern']],['paths','林间小径'],['map','旅行手册',['paths']]];
  mods=rows.map(([id,name,deps=[]],i)=>({file:id+'.jar',name,version:'1.'+i+'.0',ids:[id],provides:[],needs:deps.map(id=>({id,range:'*'})),soft:[],breaks:[],notes:[],loader:'Fabric'}));
  chosen=new Set([mods[1].file]);files=[];demo=true;filter='';draw();
}
function start(){
  app.innerHTML=`<section class="hero drop" data-drop="main"><div class="text">
    <div class="kicker">MINECRAFT　/　JAVA EDITION</div>
    <h1>理清模组，再决定停用</h1>
    <p>拖入一个 mods 文件夹，看看哪些模组依赖它，哪些前置还在共用。检查过程不会修改原文件。</p>
    <div class="actions">${btn('选择 mods 文件夹','dir','primary')}${btn('选择 JAR 文件','jar')}${btn('试用示例 ›','demo','')}</div>
    <small>支持 Fabric、Forge、NeoForge　·　无需启动游戏</small>
  </div>${garden()}</section>
  <section class="benefits">
    <div><h3><b>01</b>停用前检查</h3><p>沿着依赖关系查看连带影响。缺失、重复和未识别的条目会单独列出。</p></div>
    <div><h3><b>02</b>整合包迁移</h3><p>找回自己加的模组，检查更新可能覆盖的设置，按需备份。</p></div>
    <div><h3><b>03</b>保留熟悉的键位</h3><p>只迁移两边都有的按键，预览新的冲突，保留目标实例的画面设置。</p></div>
  </section>`;
}
function analyzePage(){
  app.innerHTML=`<div class="between"><div><div class="kicker">MOD INSPECTOR</div><h1>依赖检查</h1><p>${demo?'示例数据，切换到自己的模组后可导出。':mods.length+' 个启用的 JAR · 不读取存档和账户'}</p></div>
  <div class="actions">${!demo?btn('导出原始清单','snapshot'):''}${btn('重新选择','clear')}</div></div>
  <div class="cols"><section class="box drop" data-drop="main">
    <div class="between"><h2>模组列表</h2><span class="tag">勾选想停用的文件</span></div>
    <div class="bar"><input id="filter" type="search" placeholder="搜索名称、ID、文件名" value="${esc(filter)}" aria-label="查找模组">
    <select id="loader" aria-label="实例加载器" ${demo?'disabled':''}>${['','Fabric','Forge','NeoForge'].map(t=>`<option value="${t}" ${loader===t?'selected':''}>${t||'识别加载器'}</option>`).join('')}</select></div><div id="rows"></div>
  </section><aside class="box" id="report" aria-live="polite"></aside></div>`;
  renderList();report();
}
function renderList(){
  $('rows').innerHTML=mods.map((m,i)=>{
    if(!(m.file+' '+m.name+' '+m.ids.join(' ')).toLowerCase().includes(filter.toLowerCase()))return '';
    return `<div class="item"><label class="row"><input type="checkbox" data-index="${i}" ${chosen.has(m.file)?'checked':''} ${m.error?'disabled':''}>
     <span class="title"><strong>${esc(m.name)}</strong>　${esc(m.version)}<small>${esc(m.file)}</small></span><span class="tag">${esc(m.ambiguous?'选加载器':m.loader)}</span></label>
     ${m.error?note(m.error,true):`<details><summary>${esc(m.ids.join(' · '))}　<small style="display:inline">必需 ${m.needs.length}　可选 ${m.soft.length}</small></summary>
     <small>必需声明</small>${list(m.needs.map(d=>d.id+' '+d.range))}<small>可选及建议</small>${list(m.soft.map(d=>d.id+' '+d.range))}
     ${m.provides.length?'<small>同时提供</small>'+esc(m.provides.join(' · ')):''}</details>`}</div>`;
  }).join('')||note('没有匹配项');
}
const sections=(title,lines)=>lines.length?`<details open><summary>${title} · ${lines.length}</summary>${list(lines)}</details>`:'';
function report(){
  const r=analyze(mods,[...chosen]);
  const blocked=!r.canDisable||demo;
  const large=files.reduce((s,f)=>s+f.size,0)>256*1024**2;
  $('report').innerHTML=`<div class="between"><h2>计划停用 ${chosen.size} 个</h2>${chosen.size?btn('清空','none','small ghost'):''}</div>
    ${!chosen.size?note('勾选左侧模组后查看影响。'):r.affected.length?note('有 '+r.affected.length+' 个其他模组会失去依赖，已阻止导出停用计划。',true):r.problems.length?note('请先解决下方待核对的问题。',true):note('未发现新的必需依赖缺口。仍需备份世界后试启动。')}
    ${sections('会受影响',r.affected.map(a=>a.name+' 需要 '+a.via))}
    ${r.affected.length?btn('把受影响的模组也选上','cascade','ghost small'):''}
    ${sections('需要核对',r.problems)}${sections('仍被共用',r.shared)}${sections('可能闲置，不会自动停用',r.unused)}
    ${sections('可选功能可能变化',r.optional)}${sections('其他提示',r.warnings)}
    ${chosen.size?sections('将停用的文件',[...chosen]):''}
    <div class="actions">${btn('保存停用计划','plan','primary',blocked)}${btn('另存模组副本 ZIP','zip','ghost',blocked||large||!files.length)}</div>
    ${!demo&&!files.length?note('当前是启动器导出的只读报告。选择实际目录后可重新扫描和打包。'):''}
    ${large?note('已超过网页 256 MiB 打包上限，请用停用计划配合命令行。'):''}
    <details><summary>怎样停用与恢复</summary><p>网页只导出新的文件。ZIP 只含本次读取的 JAR，把选中的文件改为 .jar.disabled。请解压到另一份测试实例的空 mods 文件夹。</p><p>大整合包可用配套命令行应用计划。关闭游戏，备份实例并核对文件后使用 apply，恢复时用同一计划执行 restore。详见 README。</p></details>
    <small>只检查声明的依赖。未核验游戏版本、存档内容、全部版本范围或运行时冲突。</small>`;
}
function slots(labels,keyboard=false){
  return `<div class="slots" style="${keyboard?'grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))':''}">${labels.map((title,i)=>{
    const value=keyboard?opts[i]:packs[i];
    return `<section class="slot drop" data-drop="${i}"><div class="kicker">0${i+1}</div><h2>${title}</h2>
      <small>${value?(keyboard?(value.match(/^key_/gm)||[]).length+' 条键位':value.length+' 个文件'):(keyboard?'拖入 options.txt':'拖入 mods 文件夹或 MOLI 清单')}</small>
      <div class="actions">${keyboard?btn('选择 options.txt','txt-'+i):btn('选择文件夹','dir-'+i)+btn('导入清单','list-'+i)}${value?btn('清除','unset-'+i,'small'):''}</div></section>`;
  }).join('')}</div>`;
}
function compare(){
  const mode=`<div class="between pack-mode"><div class="kicker">PACK MIGRATION</div>
    <div role="group" aria-label="迁移方式"><button data-act="packmode-mods" aria-pressed="${!protecting}">模组对照</button><button data-act="packmode-config" aria-pressed="${protecting}">保护配置</button></div></div>`;
  if(protecting)return protection.show(mode);
  app.innerHTML=`${mode}<h1>找回自己加的模组</h1><p>旧整合包请用当初安装的原版清单。没有原始清单时，不能判断哪些文件是后来加的。</p>${slots(['旧版原包','我的旧实例','新版原包'])}${mods.length&&!demo?btn('把刚检查的目录用作我的旧实例','reuse'):''}<div id="comparison"></div>`;
  if(packs.every(Boolean)){
    const rows=migration(...packs);
    const errors=packs.flat().filter(m=>m.error);
    $('comparison').innerHTML=`<div class="box tools"><div class="between"><h2>${rows.length} 项差异</h2>${btn('导出对照表','diff','primary')}</div>
      ${errors.length?note('未能识别 '+errors.length+' 个文件，未参与匹配。其余差异可能受影响。',true)+list(errors.map(m=>m.file)):''}
      <p>同 ID 按文件内容比较。新版有同一 ID 时先核对兼容性，勿直接复制旧文件。</p>
      ${table(['模组 ID','旧包','我的实例','新包','建议'],rows.map(r=>[r.key,r.before,r.current,r.after,r.action]))}</div>`;
  }
}
function keys(){
  app.innerHTML=`<div class="kicker">KEYBIND TRANSFER</div><h1>带走熟悉的键位</h1><p>分别选择旧实例和目标实例里的 options.txt。只替换双方已有的现代键名，保留目标画质、声音和其他设置。</p>${slots(['我的旧键位','新的目标文件'],true)}<div id="bindings"></div>`;
  renderKeys();
}
function renderKeys(){
  if(!opts.every(Boolean))return;
  const k=mergeKeys(...opts,skip);
  $('bindings').innerHTML=`<div class="box"><div class="between"><h2>将替换 ${k.changes.length-skip.size} 条键位</h2>${btn('下载新的 options.txt','options','primary',k.changes.length<=skip.size||!!k.conflicts.length)}</div>
  ${k.conflicts.length?note('发现潜在冲突，请取消对应修改或调整目标文件后重试。',true)+list(k.conflicts.map(([k,v])=>k+' · '+v.join('、'))):''}
  ${k.extra.length?`<details><summary>仅旧实例存在或编码不兼容 · ${k.extra.length} 条跳过</summary>${list(k.extra)}</details>`:''}
  <p>目标键位 → 迁移后。请在游戏关闭后备份原文件，再放入目标实例。</p>
  ${k.changes.map((c,i)=>`<label class="row"><input type="checkbox" data-key="${i}" ${skip.has(c.key)?'':'checked'}><span>${esc(c.key)}<small>${esc(c.to)} → ${esc(c.from)}</small></span></label>`).join('')}</div>`;
}
function draw(){
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(+b.dataset.tab===tab));
  document.querySelector('.offline').textContent=tab===3?'按需联网':'仅在本机处理';
  if(tab===0)mods.length?analyzePage():start();else if(tab===1)compare();else if(tab===3)upgrade.show(mods,files,loader);else keys();
}
async function exportSelection(type){
  if(demo||!analyze(mods,[...chosen]).canDisable)throw Error('待核对状态不能导出。');
  if(type==='plan'){
    save('moli-plan.json',{format:'moli-plan/1',inventory:mods.map(m=>[m.file,m.hash]),files:[...chosen],loader});
    return;
  }
  const data=Object.create(null);
  for(const [i,f] of files.entries()){
    if(/[\/\\:\x00-\x1f]/.test(f.name))throw Error('文件名不支持跨平台打包。');
    const buf=new Uint8Array(await f.arrayBuffer());
    if(await digest(buf)!==mods[i].hash)throw Error('源文件变化，请重新分析。');
    data['mods/'+f.name+(chosen.has(f.name)?'.disabled':'')]=buf;
  }
  save('MOLI-mods.zip',new Blob([zipSync(data,{level:0})],{type:'application/zip'}));
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b||busy)return;
  if(b.dataset.tab){if(tab===+b.dataset.tab)return;upgrade.stop();tab=+b.dataset.tab;msg('');draw();return}
  if(!b.dataset.act)return;
  const [action,slot]=b.dataset.act.split('-');
  if(action==='instance')return choose('dir','instance');
  if(action==='updatepack')return choose('mrpack','updatepack');
  if(['dir','jar','txt','list'].includes(action))return choose(action,slot);
  guard(async()=>{
    switch(action){
      case 'packmode':protecting=slot==='config';break;
      case 'forget':await protection.load([],slot);break;
      case 'markrisks':return protection.mark(true);
      case 'unmark':return protection.mark(false);
      case 'savepack':return protection.backup();
      case 'clear':upgrade.reset();mods=[];files=[];chosen.clear();loader='';break;
      case 'exportupgrade':return upgrade.export();
      case 'demo':return sample();
      case 'none':chosen.clear();break;
      case 'cascade':for(const a of analyze(mods,[...chosen]).affected)chosen.add(a.file);break;
      case 'snapshot':return save('moli-list.json',snapshot(mods));
      case 'plan':case 'zip':return exportSelection(action);
      case 'reuse':packs[1]=mods;break;
      case 'unset':(tab===1?packs:opts)[+slot]=null;skip.clear();break;
      case 'diff':return save('moli-diff.json',migration(...packs));
      case 'options':return save('options.txt',mergeKeys(...opts,skip).output);
    }
    draw();
  });
});
app.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.setting!==undefined)return protection.select(Number(el.dataset.setting),el.checked);
  if(el.id==='loader'&&!files.length){el.value=loader;msg('请选择实际目录后再切换加载器。');return}
  if(el.id==='loader')guard(async()=>{
    const next=el.value;try{mods=await scan(files,next);upgrade.reset();loader=next;chosen.clear();msg('');draw()}catch(e){el.value=loader;throw e}
  });
  if(el.dataset.index!==undefined){
    const m=mods[+el.dataset.index];if(el.checked)chosen.add(m.file);else chosen.delete(m.file);report();
  }
  if(el.dataset.key!==undefined){
    const key=mergeKeys(...opts).changes[+el.dataset.key].key;
    if(el.checked)skip.delete(key);else skip.add(key);renderKeys();
    document.querySelector('[data-key="'+el.dataset.key+'"]')?.focus({preventScroll:true});
  }
});
app.addEventListener('input',e=>{if(e.target.id==='filter'){filter=e.target.value;renderList()}});
for(const type of ['dragover','dragleave','drop'])document.addEventListener(type,e=>{
  e.preventDefault();const entry=e.target.closest('[data-drop]');if(!entry)return;
  entry.classList.toggle('over',type==='dragover');
  if(type==='drop')guard(async()=>load(await dropFiles(e.dataTransfer,entry.dataset.drop),entry.dataset.drop));
});
if($('moli-local')){
  const info=JSON.parse($('moli-local').textContent);
  mods=info.mods;loader=info.loader;
}
draw();
