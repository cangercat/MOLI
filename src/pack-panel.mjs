import {readInstance,readPack,compareSettings,backupSettings} from './pack-settings.mjs';

export function createPackPanel({app,btn,note,esc,msg,save}){
  let instance,pack,report;
  const selected=new Set();
  const choices=()=>app.querySelectorAll('[data-setting]');
  const labels={replace:'可能覆盖',remove:'可能移除',unknown:'需要核对',other:'未见覆盖记录'};
  async function load(input,slot){
    selected.clear();
    report=null;
    if(slot==='instance')instance=null;
    else pack=null;
    if(!input.length)return;
    msg('正在本机核对配置…');
    if(slot==='instance')instance=await readInstance(input);
    else{
      if(input.length!==1)throw Error('一次请选择一个 .mrpack 整合包。');
      pack=await readPack(input[0]);
    }
    if(instance&&pack)report=await compareSettings(instance,pack);
    msg('');
  }
  function slot(id,n,title,value,help,label){
    return `<section class="slot drop ${value?'loaded':''}" data-drop="${id}">
      <div class="kicker">0${n}</div><h2>${title}</h2><small>${esc(value||help)}</small>
      <div class="actions">${btn(value?'重新选择':label,id,value?'ghost':'primary')}${value?btn('清除','forget-'+id,'small'):''}</div></section>`;
  }
  function group(name,items){
    if(!items.length)return '';
    const open=name==='replace'||name==='remove'||(!report.risks&&name==='unknown');
    return `<details ${open?'open':''}><summary>${labels[name]} · ${items.length}</summary>
      ${items.map(i=>`<label class="row"><input type="checkbox" data-setting="${i.id}" ${selected.has(i.id)?'checked':''}>
        <span class="title">${esc(i.path)}${i.reason?'<small>'+esc(i.reason)+'</small>':''}</span>
        <small>${Math.ceil(i.file.size/1024)} KiB</small></label>`).join('')}</details>`;
  }
  function results(){
    if(!report)return '';
    const {groups,risks,identical,rows}=report;
    return `${report.differentNames?note('旧包名为「'+instance.name+'」，与新版名称不同。请先确认两者对应。',true):''}
      <section class="box pack-report">
      <div class="between pack-tools"><h2>${risks?risks+' 项配置可能变化':'未发现明确的覆盖或移除项'}</h2>
      ${rows.length?`<div class="actions">${risks?btn('勾选风险项','markrisks','small ghost'):''}${btn('清空选择','unmark','small')}${btn('下载备份 ZIP','savepack','primary',!selected.size)}</div>`:''}</div>
      <p>${groups.unknown.length?'需核对 '+groups.unknown.length+' 项　·　':''}内容相同 ${identical} 项　·　已检查 ${instance.local.size} 项配置</p>
      ${rows.length?'<small>只保存勾选的本地原件。设置可能包含个人信息，请勿公开备份。</small>':''}
      ${Object.entries(groups).map(([name,items])=>group(name,items)).join('')}</section>`;
  }
  function show(switcher){
    app.innerHTML=`<div class="pack-protect">${switcher}
      <h1>更新前，哪些设置会变？</h1>
      <p>先关闭游戏。选择当前实例和新版整合包，再勾选要保留的配置。检查和备份都不会改动游戏目录。</p>
      <div class="slots pack-slots">
      ${slot('instance',1,'当前实例',instance&&instance.title+' · '+instance.local.size+' 个配置文件','选 Prism 实例文件夹，包含 .minecraft 或 minecraft 和 mrpack。','选择实例文件夹')}
      ${slot('updatepack',2,'新版整合包',pack?.title,'选择或拖入 Modrinth 的 .mrpack 文件，无需安装。','选择 .mrpack')}</div>
      ${instance?.warnings.map(w=>note(w,true)).join('')||''}${results()}
      <details class="pack-help"><summary>检查哪些文件？怎样恢复？</summary>
      <p>检查 options.txt、常见画质设置、config 与 defaultconfigs 下的常见文本配置和 shaderpacks 下的 .txt。单个文件最多 4 MiB，一次下载最多 64 MiB。不打包存档目录、模组或启动器账户库。</p>
      <p>先确认新旧整合包对应。工具检查覆盖路径和内容，无法判定修改者或预知启动器的全部行为。关闭游戏后把备份解压到临时目录，逐项对照，在实例副本上试用。旧配置可能与新版不兼容。</p>
      </details></div>`;
    refresh();
  }
  function refresh(){
    const button=app.querySelector('[data-act=savepack]');
    if(!button)return;
    button.disabled=!selected.size;
    button.textContent=selected.size?'下载备份 ZIP · '+selected.size:'下载备份 ZIP';
    app.querySelector('[data-act=unmark]').disabled=!selected.size;
  }
  function select(id,checked){
    if(checked)selected.add(id);else selected.delete(id);
    refresh();
  }
  function mark(risks){
    for(const input of choices()){
      const id=Number(input.dataset.setting);
      if(!risks||id<report.risks){
        input.checked=risks;
        if(risks)selected.add(id);else selected.delete(id);
      }
    }
    refresh();
  }
  async function backup(){
    const chosen=new Set(selected);
    const data=await backupSettings(report,chosen);
    if(chosen.size!==selected.size||[...chosen].some(i=>!selected.has(i)))throw Error('所选项目发生变化，请重新下载。');
    save('MOLI-settings.zip',new Blob([data],{type:'application/zip'}));
    msg('已请求下载 '+chosen.size+' 个设置文件，请确认 ZIP 保存成功后再更新。');
  }
  return {show,load,select,mark,backup};
}
