import {checkUpgrade,hashForUpgrade,parseTarget} from './upgrade.mjs';

export function createUpgradePanel({app,btn,esc,note,save,msg}){
  const get=id=>document.getElementById(id);
  const title=document.title;
  const labels=['Fabric','Forge','NeoForge'];
  const interval=6*60*60*1000;
  let mods=[],files=[],game='',loader='',report=null,controller=null,timer=null,watch=false;
  function stop(){
    controller?.abort();controller=null;
    clearTimeout(timer);timer=null;watch=false;
    document.title=title;
  }
  function reset(){
    stop();report=null;loader='';
  }
  function show(list,selected,preferred){
    mods=list;files=selected;
    const inferred=[...new Set(list.map(m=>m.loader).filter(n=>labels.includes(n)))];
    if(!loader)loader=preferred||(inferred.length===1?inferred[0]:'');
    const ready=!!files.length;
    app.innerHTML=`<section class="upgrade">
      <h1>哪些模组还要等？</h1>
      <p>查看当前文件能否沿用，哪些需要另找版本。只查 Modrinth 正式版，不会替换任何文件。</p>
      <div class="source box drop" data-drop="main"><div>
        <h2>${ready?files.length+' 个启用的 JAR':'选择当前实例的模组'}</h2>
        <small>${ready?'沿用依赖检查里的文件，包含已勾选但还没停用的模组。':'选择 mods 文件夹，或只选想检查的 JAR 文件。'}</small></div>
        <div class="actions">${btn(ready?'更换文件夹':'选择 mods 文件夹','dir',ready?'ghost':'primary')}${btn('选择 JAR 文件','jar')}</div>
      </div>
      <div class="target">
        <label>目标游戏版本<input id="game" autocomplete="off" maxlength="12" type="text" placeholder="例如 1.21.1" value="${esc(game)}"></label>
        <label>目标加载器<select id="destination"><option value="">请选择</option>${labels.map(n=>'<option '+(n===loader?'selected':'')+'>'+n+'</option>').join('')}</select></label>
        <button id="lookup" class="primary" ${ready?'':'disabled'}>${report?'重新检查':'联网检查'}</button>
      </div>
      <small>仅在检查时发送文件的 SHA-512 指纹、游戏版本和加载器。指纹可识别具体模组，不发送文件名、路径或文件内容。</small>
      <label class="watch"><input id="watch" type="checkbox" ${watch?'checked':''} ${ready?'':'disabled'}>打开此页时每 6 小时复查，版本齐全时提醒我</label>
      <div id="upstatus" role="status"></div><section id="findings" class="findings"></section>
    </section>`;
    const change=()=>{
      game=get('game').value.trim();loader=get('destination').value;
      report=null;msg('');document.title=title;clearTimeout(timer);
      get('findings').innerHTML='';get('upstatus').textContent='';get('lookup').textContent='联网检查';
    };
    get('game').oninput=change;
    get('destination').onchange=change;
    get('game').onkeydown=e=>{if(e.key==='Enter')get('lookup').click()};
    get('watch').onchange=()=>{
      watch=get('watch').checked;
      if(watch&&'Notification' in window&&Notification.permission==='default')Notification.requestPermission().catch(()=>{});
      schedule();
    };
    get('lookup').onclick=()=>controller?controller.abort():lookup();
    if(report)render();
  }
  function schedule(){
    clearTimeout(timer);
    if(!watch||!report||!get('watch')){
      if(get('upstatus')?.textContent.startsWith('下次复查'))get('upstatus').textContent='';
      return;
    }
    if(report.allListed){
      get('upstatus').textContent='本次清单的版本已齐，复查已停止。';
      watch=false;get('watch').checked=false;return;
    }
    const next=new Date(Date.now()+interval).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    get('upstatus').textContent='下次复查约在 '+next+'。切换页面或关闭网页后停止。';
    timer=setTimeout(()=>lookup(true),interval);
  }
  async function lookup(automatic=false){
    if(controller)return;
    let target;
    msg('');clearTimeout(timer);
    try{target=parseTarget(game,loader)}catch(e){msg(e.message);return}
    const own=controller=new AbortController();
    const info=t=>{if(controller===own)get('upstatus').textContent=t};
    get('lookup').textContent='取消检查';
    const locked=[...app.querySelectorAll('input,select,[data-act]')];
    for(const el of locked)el.disabled=true;
    try{
      const rows=[];
      for(const [i,file] of files.entries()){
        own.signal.throwIfAborted();
        if(i%10===0)info('正在本机核对文件　'+(i+1)+' / '+files.length);
        const item=mods[i];
        rows.push({...item,sha512:item.hash?await hashForUpgrade(new Uint8Array(await file.arrayBuffer()),item.hash):null});
      }
      info('正在查询 Modrinth…');
      const next=await checkUpgrade(rows,target,{signal:own.signal,tick:(n,total)=>info('查询中　'+n+' / '+total)});
      if(controller!==own)return;
      report=next;render();info('');
      if(automatic&&report.allListed){
        const text='Minecraft '+game+' 的模组正式版已齐';
        document.title=text+' · MOLI';
        if('Notification' in window&&Notification.permission==='granted'){
          try{new Notification('模理 MOLI',{body:text,tag:'moli-upgrade'})}catch{}
        }
      }
    }catch(e){
      if(controller!==own)return;
      if(own.signal.aborted)info('本次检查已取消。');
      else{report=null;get('findings').innerHTML='';info(e.message||'读取失败，请重新选择文件。')}
    }finally{
      if(controller===own){
        controller=null;
        for(const el of locked)el.disabled=false;
        get('lookup').textContent=report?'重新检查':'联网检查';
        schedule();
      }
    }
  }
  function render(){
    const {items,counts,allListed,errors,at}=report;
    const message=allListed?'所有模组都有对应正式版。建议先复制实例，安装目标版本并试启动。':
      '还需核对 '+(counts.waiting+counts.unknown)+' 项。未查到正式版的模组可能在其他平台发布。';
    const groups=[['waiting','暂未查到正式版'],['unknown','无法确认'],['available','有可换用的正式版'],['current','当前文件已标注支持']];
    get('findings').innerHTML=`<div class="box"><div class="between"><h2>${esc(report.target.game)} · ${esc(loader)}</h2>
      ${btn('导出检查结果','exportupgrade')}</div>
      <small>${esc(new Date(at).toLocaleString())}　·　平台声明不保证依赖齐全或游戏启动成功。</small>
      ${note(errors[0]||message,!allListed)}
      ${groups.filter(([s])=>counts[s]).map(([s,label])=>`<details ${s==='unknown'||s==='waiting'||(s==='available'&&allListed)?'open':''}>
        <summary>${label} · ${counts[s]}</summary>
        ${items.filter(m=>m.status===s).map(m=>`<div class="uprow">
        <strong>${esc(m.name)}<small>${esc(m.file)}</small></strong><span>当前　${esc(m.installed)}</span>
        <span>${esc(m.targetVersion||m.reason)}</span>
        ${m.project?`<a href="https://modrinth.com/mod/${esc(m.project)}${m.versionId?'/version/'+esc(m.versionId):'/versions'}" target="_blank" rel="noreferrer noopener">查看版本</a>`:''}
        </div>`).join('')}</details>`).join('')}</div>`;
  }
  return {show,stop,reset,get active(){return !!controller},export:()=>{if(report)save('MOLI-'+report.target.game+'-'+report.target.loader+'.json',report)}};
}
