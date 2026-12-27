import {digest} from './core.mjs';

const endpoint='https://api.modrinth.com/v2/version_files';
const sha512=/^[a-f0-9]{128}$/;
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(s);
export function parseTarget(game,loader){
  game=String(game??'').trim();loader=String(loader??'').trim().toLowerCase();
  if(!/^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$/.test(game))throw Error('请输入完整的 Minecraft 正式版本号，例如 1.21.1。');
  if(!['fabric','forge','neoforge'].includes(loader))throw Error('请选择目标加载器 Fabric、Forge 或 NeoForge。');
  return {game,loader};
}
export async function hashForUpgrade(bytes,expected){
  if(expected&&await digest(bytes)!==expected)throw Error('模组文件已变化，请重新选择目录。');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-512',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function query(hashes,filter,request,signal){
  const ctrl=new AbortController();
  const cancel=()=>ctrl.abort();
  const timer=setTimeout(cancel,20000);
  signal?.throwIfAborted();
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    const headers={'Content-Type':'application/json'};
    if(typeof window==='undefined')headers['User-Agent']='MOLI/0.2.0 (https://github.com/cangercat/MOLI)';
    const response=await request(endpoint+(filter?'/update':''),{
      method:'POST',headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal,
      body:JSON.stringify({algorithm:'sha512',hashes,...filter})
    });
    if(!response.ok)throw Error(response.status===429?'限流':'HTTP '+response.status);
    const data=await response.json();
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!hashes.includes(k)))throw Error('响应异常');
    return data;
  }finally{
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);
  }
}
function isVersion(v){
  return validId(v?.project_id)&&validId(v?.id)&&typeof v.version_number==='string'&&v.version_number.length>0&&
    Array.isArray(v.game_versions)&&Array.isArray(v.loaders)&&Array.isArray(v.files)&&
    v.files.some(f=>sha512.test(f?.hashes?.sha512));
}
function supports(v,t){
  return v.loaders.includes(t.loader)&&v.game_versions.includes(t.game)&&v.version_type==='release';
}
function result(status,reason,v,project=v?.project_id){
  return {status,reason,...(project?{project}:{}),...(v?{targetVersion:v.version_number,versionId:v.id}:{})};
}
// Keep exact matches and availability separate. A missing or corrupt API response is inconclusive.
export async function checkUpgrade(items,target,{request=globalThis.fetch,signal,tick=()=>{}}={}){
  const t=parseTarget(target.game,target.loader);
  if(!items.length)throw Error('没有可检查的模组，请选择启用的 .jar 文件。');
  signal?.throwIfAborted();
  const hashes=[...new Set(items.map(m=>m.sha512).filter(h=>typeof h==='string'&&sha512.test(h)))];
  const verdicts=new Map(),errors=[];
  for(let i=0;i<hashes.length;i+=100){
    const batch=hashes.slice(i,i+100),known=new Map();
    try{
      const current=await query(batch,null,request,signal);
      for(const h of batch){
        const v=current[h];
        if(!v)verdicts.set(h,result('unknown','未收录此文件'));
        else if(!isVersion(v)||!v.files.some(f=>f?.hashes?.sha512===h))verdicts.set(h,result('unknown','无法核实文件来源'));
        else if(supports(v,t))verdicts.set(h,result('current','当前文件已标注支持',v));
        else known.set(h,v.project_id);
      }
      if(known.size){
        const matched=await query([...known.keys()],{loaders:[t.loader],game_versions:[t.game],version_types:['release']},request,signal);
        for(const [h,project] of known){
          const v=matched[h];
          if(!Object.hasOwn(matched,h))verdicts.set(h,result('waiting','暂未查到目标正式版',null,project));
          else if(!isVersion(v)||v.project_id!==project||!supports(v,t))verdicts.set(h,result('unknown','目标版本信息不一致',null,project));
          else verdicts.set(h,result('available','已有目标正式版',v));
        }
      }
    }catch(e){
      signal?.throwIfAborted();
      const reason=e.message==='限流'?'Modrinth 请求过多，请稍后重试':'查询未完成，请检查网络后重试';
      errors.push(reason);
      for(const h of batch)if(!verdicts.has(h))verdicts.set(h,result('unknown',reason,null,known.get(h)));
      if(e.message==='限流'){
        for(const h of hashes.slice(i+batch.length))verdicts.set(h,result('unknown',reason));
        break;
      }
    }
    tick(i+batch.length,hashes.length);
  }
  const counts={current:0,available:0,waiting:0,unknown:0};
  const rows=items.map(m=>{
    const v=verdicts.get(m.sha512)??result('unknown','无法取得文件指纹');
    counts[v.status]++;
    return {file:m.file,name:m.name||m.file,installed:m.version||'?',...v};
  });
  return {format:'moli-upgrade/1',target:t,at:new Date().toISOString(),counts,
    allListed:!counts.waiting&&!counts.unknown,errors:[...new Set(errors)],items:rows};
}
