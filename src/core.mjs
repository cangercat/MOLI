import {unzipSync,strFromU8} from 'fflate';
import {parse} from 'smol-toml';
import satisfies from 'semver/functions/satisfies.js';
import valid from 'semver/functions/valid.js';
import validRange from 'semver/ranges/valid.js';

const fabric='fabric.mod.json', neo='META-INF/neoforge.mods.toml', forge='META-INF/mods.toml';
const MB=1024*1024;
export const maxJar=256*MB;
const idPattern=/^[a-z][a-z0-9_.-]{0,127}$/;
function id(s){if(typeof s!=='string'||!idPattern.test(s))throw Error('无法识别的模组 ID'); return s}
function fail(message){throw Error(message)}
function names(file){
  return {file,name:file,loader:'未知',version:'?',ids:[],provides:[],needs:[],soft:[],breaks:[],notes:[]};
}
function extract(data,select,limit){
  if(data.length>maxJar)fail('单个文件超过 256 MiB');
  let total=0,count=0;
  const seen=new Set();
  return unzipSync(data,{filter:entry=>{
    if(++count>100000)fail('压缩包条目过多');
    if(!select(entry.name))return false;
    if(seen.has(entry.name)||(total+=entry.originalSize)>limit)fail('元数据重复或过大');
    seen.add(entry.name);
    return true;
  }});
}
function spec(o){return Object.entries(o??{}).map(([k,v])=>({id:id(k),range:[v].flat().map(String).join(' || ')}))}
function readFabric(data,d,depth,budget){
  if(d.schemaVersion!==1)fail('暂不识别此 Fabric 格式');
  if(!['*','client','server',undefined].includes(d.environment))fail('无法判断运行环境');
  const key=id(d.id);
  const m={name:String(d.name||key),loader:'Fabric',ids:[key],provides:(d.provides??[]).map(id),
    version:String(d.version||'?'),needs:spec(d.depends),soft:[...spec(d.recommends),...spec(d.suggests)],breaks:spec(d.breaks),notes:[]};
  m.declared=[...m.needs];
  if(d.environment==='server')m.notes.push('仅服务端，需单独核实');
  if(d.conflicts)for(const k of Object.keys(d.conflicts))m.notes.push('声明可能冲突 · '+k);
  const nested=new Set((d.jars??[]).map(j=>String(j.file)));
  if(nested.size){
    if(depth>=5||nested.size>256)fail('内嵌模组结构过深或过多');
    const embedded=extract(data,n=>nested.has(n),budget.left);
    for(const path of nested){
      const buf=embedded[path];if(!buf)fail('缺少内嵌模组');
      budget.left-=buf.length;
      const meta=extract(buf,n=>n===fabric,MB)[fabric];
      if(!meta)fail('未知内嵌依赖');
      const part=readFabric(buf,JSON.parse(strFromU8(meta)),depth+1,budget);
      m.provides.push(...part.ids,...part.provides);
      for(const key of ['needs','soft','breaks','notes']) m[key].push(...part[key]);
    }
  }
  return m;
}
function readToml(doc,loader){
  const mods=doc.mods;if(!Array.isArray(mods)||!mods.length)fail('找不到模组信息');
  const ids=mods.map(t=>id(t.modId)), first=mods[0];
  const m={loader,ids,provides:[],name:String(first.displayName||ids[0]),version:String(first.version||'?'),needs:[],soft:[],breaks:[],notes:[]};
  if(m.version.includes('${'))m.version='?';
  for(const key of ids)for(const dep of doc.dependencies?.[key]??[]){
    if(String(dep.side).toUpperCase()==='SERVER')continue;
    const type=String(dep.type??(dep.mandatory===false?'optional':'required')).toLowerCase();
    const field={required:'needs',optional:'soft',incompatible:'breaks',discouraged:'soft'}[type];
    if(!field)fail('暂不支持的依赖类型');
    m[field].push({id:id(dep.modId),range:String(dep.versionRange||'*')});
  }
  return m;
}
export function readMod(file,data,preferred=''){
  let m=names(file);
  try{
    const meta=extract(data,n=>[fabric,neo,forge].includes(n),3*MB);
    const formats=[['Fabric',fabric],['NeoForge',neo],['Forge',forge]].filter(([,key])=>meta[key]);
    if(!formats.length)fail('无可用元数据');
    const [loader,key]=formats.find(([name])=>name===preferred)||formats[0];
    const info=key===fabric?readFabric(data,JSON.parse(strFromU8(meta[key])),0,{left:48*MB}):
        readToml(parse(strFromU8(meta[key]).replace(/^\uFEFF/,'')),loader);
    if(formats.length>1){
      m.formats=formats.map(([name])=>name);
      if(loader!==preferred)m.ambiguous=true;
    }
    Object.assign(m,info,{declared:info.declared||info.needs});
  }catch(e){m.error='格式未知、损坏、超限或不支持的内嵌结构';m.reason=e.name==='SyntaxError'?'syntax':(e.message?.slice(0,45)||'invalid')}
  return m;
}
export function unknown(file,error){return {...names(file),error}}
export async function digest(bytes){
  const buf=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
}
const builtin=new Set(['minecraft','java','fabricloader','forge','neoforge','javafml','lowcodefml']);
export function analyze(items,selected=[]){
  const byId=new Map(),picked=new Set(selected),problems=[],warnings=[],removed=new Set(),affected=[],optional=[],shared=[],unused=[];
  const loaders=new Set();
  for(const m of items){
    if(m.error){problems.push(m.file+' · '+m.error);continue}
    loaders.add(m.loader);
    if(m.ambiguous)problems.push(m.file+' · 支持多种加载器，请指定本实例的加载器');
    for(const key of new Set([...m.ids,...m.provides])){
      if(!byId.has(key))byId.set(key,[]);
      byId.get(key).push(m);
    }
    if(picked.has(m.file))removed.add(m);
    for(const t of m.notes)warnings.push(m.name+' · '+t);
    if(m.notes.some(v=>v.startsWith('仅服务端')))problems.push(m.name+' · 请先核对运行环境');
  }
  if(loaders.size>1)problems.push('发现多个加载器的模组，请分别核对');
  if(removed.size!==picked.size)problems.push('选择中含有未知文件');
  for(const [k,ms] of byId)if(ms.filter(m=>m.ids.includes(k)).length>1)problems.push('重复 ID · '+k);
  for(const m of items){
    for(const {id:k,range:r} of m.needs){
      if(builtin.has(k))continue;
      const list=byId.get(k)??[];
      if(!list.length)problems.push(m.name+' 缺少 '+k+' '+r);
      else if(list.length===1&&list[0].ids[0]===k&&m.loader==='Fabric'&&valid(list[0].version)&&validRange(r)&&!satisfies(list[0].version,r))
        problems.push(m.name+' 需要 '+k+' '+r+'，当前 '+list[0].version);
    }
    for(const dep of m.breaks)if(byId.has(dep.id))warnings.push(m.name+' · 核对不兼容声明 '+dep.id+' '+dep.range);
  }
  // Each file can provide multiple IDs. Only flag a dependency once the last provider goes away.
  const lost=key=>byId.has(key)&&byId.get(key).every(m=>removed.has(m));
  for(let changed=true;changed;){
    changed=false;
    for(const m of items){
      if(removed.has(m)||m.error)continue;
      const need=m.needs.find(t=>lost(t.id));
      if(need){affected.push({file:m.file,name:m.name,via:need.id});removed.add(m);changed=true}
    }
  }
  const former=new Set([...removed].flatMap(m=>m.needs.map(d=>d.id)));
  for(const m of items)if(!removed.has(m)){
    for(const d of m.soft)if(lost(d.id))optional.push(m.name+' · '+d.id);
    const ids=new Set([...m.ids,...m.provides]);
    if(![...ids].some(k=>former.has(k)))continue;
    const users=items.filter(n=>!removed.has(n)&&n!==m&&n.needs.some(d=>ids.has(d.id)));
    if(users.length)shared.push(m.name+' ← '+users.map(n=>n.name).join('、'));
    else unused.push(m.name);
  }
  return {problems:[...new Set(problems)],warnings:[...new Set(warnings)],affected,shared,unused,optional,
    canDisable:!!picked.size&&!problems.length&&!affected.length};
}
export function snapshot(items){
  return {format:'moli/1',mods:items.map(({file,ids,name,version,hash,error})=>({file,ids,name,version,hash,error}))};
}
export function migration(before,current,after){
  const index=items=>{
    const map=new Map();
    for(const m of items)for(const k of m.ids){map.set(k,map.has(k)?null:m)}
    return map;
  };
  const a=index(before),b=index(current),c=index(after);
  const rows=[];
  for(const key of new Set([...a.keys(),...b.keys(),...c.keys()])){
    const old=a.get(key),now=b.get(key),next=c.get(key);
    const equal=(p,q)=>p&&q&&p.hash&&p.hash===q.hash;
    let action;
    if([old,now,next].includes(null))action='ID 重复，需确认';
    else if(!old&&now)action=next?(equal(now,next)?'新版已收录':'新版同 ID，核对版本'):'额外添加，待迁移';
    else if(old&&!now)action=next?'旧包中已移除，核对是否保留':'已移除';
    else if(old&&now&&!equal(old,now))action=equal(now,next)?'新版已一致':'本地有修改';
    else if(!old&&!now)action='新版新增';
    else if(!next)action='新版不再提供';
    else if(!equal(now,next))action='新版有改动';
    else continue;
    rows.push({key,action,before:old?.version,current:now?.version,after:next?.version});
  }
  return rows;
}
// Keep the destination's encoding, line endings and non-key settings intact.
export function mergeKeys(from,to,skip=new Set()){
  const parseLine=line=>/^(key_[^:\r\n]+):([^\r\n]+)$/.exec(line);
  const split=s=>s.split(/(\r\n|\n|\r)/);
  function collect(parts){
    const map=new Map();
    for(const line of parts){const match=parseLine(line);if(!match)continue;
      const [,k,v]=match;if(map.has(k))fail('重复键位标识 · '+k);map.set(k,v)}
    return map;
  }
  const src=collect(split(from)), out=split(to),dest=collect(out);
  if(!src.size||!dest.size)fail('未发现 options.txt 键位');
  const changes=[],extra=[],bindings=new Map();
  const modern=v=>/^key\.(keyboard|mouse)\./.test(v);
  for(const [k,v] of src){
    if(!dest.has(k)||!modern(v)||!modern(dest.get(k))){extra.push(k);continue}
    if(v!==dest.get(k))changes.push({key:k,from:v,to:dest.get(k)});
  }
  const apply=new Set(changes.filter(c=>!skip.has(c.key)).map(c=>c.key));
  for(let n=0;n<out.length;n++){
    const m=parseLine(out[n]);if(!m)continue;
    const key=m[1],value=apply.has(key)?src.get(key):m[2];
    if(apply.has(key))out[n]=key+':'+value;
    if(!modern(value)||value==='key.keyboard.unknown')continue;
    const group=bindings.get(value)||[];group.push(key);bindings.set(value,group);
  }
  return {changes,extra,conflicts:[...bindings].filter(([,keys])=>keys.length>1&&keys.some(k=>apply.has(k))),output:out.join('')};
}
