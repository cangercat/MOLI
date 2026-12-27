import {inflateSync,zipSync} from 'fflate';
import {digest} from './core.mjs';

const MiB=1024**2, maxFile=4*MiB, maxBackup=64*MiB, maxEntries=4096;
const index='modrinth.index.json', lists=['overrides.txt','client-overrides.txt'];
const utf8=new TextDecoder('utf-8',{fatal:true});
const key=path=>path.normalize('NFC').toLowerCase();
const bytes=async blob=>new Uint8Array(await blob.arrayBuffer());
const invalid=()=>{throw Error('无法读取整合包目录。请使用完整的标准 .mrpack 文件。')};

function portable(path){
  return path.length<=512&&path.split('/').every(s=>s&&s.length<=255&&s!=='.'&&s!=='..'&&
    !/[\0-\x1f<>:"\\|?*\x7f\u202a-\u202e\u2066-\u2069]|[. ]$/u.test(s)&&
    !/^(?:con|nul|prn|aux|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
}
export function isSetting(path){
  if(!portable(path)||path.split('/').some(part=>part.startsWith('.')))return false;
  if(/account|credential|password|secret|session|token|api[-_]?key|auth|login|private[-_]?key|cookie|\/(?:logs|saves|cache|screenshots)\//i.test(path))return false;
  return /^(?:options(?:of|shaders)?\.txt|shaderpacks\/[^/]+\.txt|(?:config|defaultconfigs)\/.+\.(?:cfg|conf|ini|json5?|properties|snbt|toml|txt|xml|ya?ml))$/i.test(path);
}

function parseIndex(data){
  let doc;
  try{doc=JSON.parse(utf8.decode(data))}catch{}
  if(doc?.formatVersion!==1||doc.game!=='minecraft'||!Array.isArray(doc.files))
    throw Error('缺少有效的 Modrinth Minecraft 整合包索引。');
  const paths=new Set();
  for(const item of doc.files){
    if(typeof item?.path!=='string'||!portable(item.path))throw Error('索引中的文件路径无效。');
    if(item.env?.client!=='unsupported'&&isSetting(item.path))paths.add(key(item.path));
  }
  return {paths,title:typeof doc.name==='string'?doc.name.slice(0,100):''};
}

// Read only the central directory and requested entries. Large resource packs,
// JARs and worlds never need to be extracted, even when bundled as overrides.
const crc=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function checksum(data){
  let n=-1;
  for(const b of data)n=(n>>>8)^crc[(n^b)&255];
  return (~n)>>>0;
}
const u16=(b,i)=>b[i]|b[i+1]<<8;
const u32=(b,i)=>(u16(b,i)|u16(b,i+2)<<16)>>>0;
async function directory(file){
  if(file.size>0xffffffff||file.size<22)invalid();
  const tail=await bytes(file.slice(-65557));
  let end=tail.length-22;
  while(end>=0&&(u32(tail,end)!==0x06054b50||end+22+u16(tail,end+20)!==tail.length))end--;
  if(end<0||u32(tail,end+4)!==0)invalid();
  const count=u16(tail,end+10),size=u32(tail,end+12),start=u32(tail,end+16);
  if(count!==u16(tail,end+8)||count>40000||size>8*MiB||start+size!==file.size-tail.length+end)invalid();
  const dir=await bytes(file.slice(start,start+size));
  const entries=new Map();
  let at=0;
  for(let i=0;i<count;i++){
    if(at+46>dir.length||u32(dir,at)!==0x02014b50)invalid();
    const len=u16(dir,at+28),to=at+46+len+u16(dir,at+30)+u16(dir,at+32);
    if(to>dir.length)invalid();
    const name=utf8.decode(dir.subarray(at+46,at+46+len));
    if(!portable(name.replace(/\/$/,'')))throw Error('整合包包含不支持的路径，请先检查压缩包。');
    const rel=name.replace(/^(client-)?overrides\//,'');
    if(name===index||(rel!==name&&isSetting(rel))){
      const mode=u32(dir,at+38)>>>16;
      if(entries.has(key(name))||(mode&0xf000)===0xa000)throw Error('整合包内有重复路径或符号链接，无法确定覆盖顺序。');
      entries.set(key(name),{name,rel,flags:u16(dir,at+8),method:u16(dir,at+10),crc:u32(dir,at+16),
        length:u32(dir,at+20),size:u32(dir,at+24),offset:u32(dir,at+42),end:start});
    }
    at=to;
  }
  if(at!==dir.length||!entries.has(index))invalid();
  return entries;
}
async function readEntry(file,entry){
  const {flags,method,offset,length,size,end}=entry;
  if(flags&1||![0,8].includes(method)||size>maxFile||length>maxFile+65536||offset+30>end)invalid();
  const head=await bytes(file.slice(offset,offset+30));
  const n=u16(head,26),from=offset+30+n+u16(head,28);
  if(u32(head,0)!==0x04034b50||u16(head,8)!==method||u16(head,6)!==flags||from+length>end||
      utf8.decode(await bytes(file.slice(offset+30,offset+30+n)))!==entry.name)invalid();
  const data=await bytes(file.slice(from,from+length));
  const out=method===0?data:inflateSync(data,{out:new Uint8Array(size+1)});
  if(out.length!==size||checksum(out)!==entry.crc)invalid();
  return out;
}
export async function readPack(file){
  if(!/\.mrpack$/i.test(file?.name))throw Error('请选择新版整合包的 .mrpack 文件。');
  const entries=await directory(file);
  const {paths,title}=parseIndex(await readEntry(file,entries.get(index)));
  const overrides=new Map();
  for(const e of entries.values()){
    if(e.name===index)continue;
    const k=key(e.rel);
    if(!overrides.has(k)||e.name.startsWith('client-overrides/'))overrides.set(k,e);
  }
  return {file,paths,overrides,title:title||file.name};
}

export async function readInstance(files){
  const roots=new Set(),games=new Set(),meta=new Map(),local=new Map();
  let skipped=0;
  for(const file of files){
    const [root,...parts]=(file.webkitRelativePath||file.relative||'').split('/');
    if(!root||!parts.length)throw Error('请选择一个完整的实例文件夹。');
    roots.add(root);
    if(roots.size!==1)throw Error('一次只能检查一个实例。');
    if(parts.length===2&&parts[0]==='mrpack'&&[index,...lists].includes(parts[1])){
      if(meta.has(parts[1]))throw Error('发现重复的整合包清单。');
      meta.set(parts[1],file);
      continue;
    }
    const game=['minecraft','.minecraft'].includes(parts[0])?parts.shift():'';
    const path=parts.join('/');
    if(!isSetting(path))continue;
    games.add(game);
    if(games.size>1||local.has(key(path)))throw Error('实例有多个游戏目录或重名配置，请只选择一个游戏目录。');
    if(file.size>maxFile){skipped++;continue}
    if(local.size>=maxEntries)throw Error('设置文件过多，请选择单个游戏实例。');
    local.set(key(path),{file,path});
  }
  if(!local.size)throw Error('没有找到支持的配置。请选择含 minecraft、.minecraft 或 config 的实例目录。');
  const old=new Set(),managed=new Set(),warnings=[];
  let indexed=false,known=false,name='';
  async function info(f){
    if(f.size>maxFile)throw Error('oversize');
    return bytes(f);
  }
  if(meta.has(index))try{
    const original=parseIndex(await info(meta.get(index)));
    name=original.title;
    for(const path of original.paths)managed.add(path);
    indexed=true;
  }catch{}
  if(!indexed)warnings.push('缺少可用的旧包索引。无法确认移除风险，请尽量选择含 mrpack 文件夹的 Prism 实例。');
  if(indexed){
    let damaged=false;
    for(const list of lists){
      if(!meta.has(list))continue;
      try{
        const text=utf8.decode(await info(meta.get(list)));
        for(const path of text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)){
          if(!portable(path)){damaged=true;continue}
          if(isSetting(path))old.add(key(path));
          known=true;
        }
      }catch{damaged=true}
    }
    if(damaged||!known){
      warnings.push('旧包覆盖清单缺失或不完整，部分移除风险无法确认。');
      known=false;
    }
  }
  if(skipped)warnings.push('已跳过 '+skipped+' 个超过 4 MiB 的设置文件。');
  return {title:[...roots][0],name,local,old,managed,known,warnings};
}

export async function compareSettings(instance,pack){
  const groups={replace:[],remove:[],unknown:[],other:[]};
  let identical=0,budget=maxBackup;
  for(const [k,source] of instance.local){
    const item={...source};
    const entry=pack.overrides.get(k);
    if(pack.paths.has(k)){
      item.reason='新版索引含下载项，实际内容需核对';
      groups.unknown.push(item);
    }else if(entry){
      if(entry.size>maxFile||entry.length>maxFile+65536||entry.size+entry.length>budget){
        item.reason='新版条目超出本次读取上限';
        groups.unknown.push(item);continue;
      }
      budget-=entry.size+entry.length;
      try{
        const next=await readEntry(pack.file,entry);
        item.hash=await digest(await bytes(source.file));
        if(item.hash===await digest(next)){identical++;continue}
        item.reason=entry.name.startsWith('client-overrides/')?'新版客户端配置内容不同':'新版配置内容不同';
        groups.replace.push(item);
      }catch{
        item.reason='读取失败或压缩包校验未通过';
        groups.unknown.push(item);
      }
    }else if(instance.old.has(k)){
      item.reason='在旧包覆盖清单内，新版未提供';
      groups.remove.push(item);
    }else if(instance.managed.has(k)||!instance.known){
      item.reason=instance.managed.has(k)?'旧包下载项，请核对启动器行为':'缺少完整的旧包覆盖记录';
      groups.unknown.push(item);
    }else groups.other.push(item);
  }
  const rows=Object.values(groups).flat();
  rows.forEach((row,i)=>row.id=i);
  const differentNames=instance.name&&key(instance.name)!==key(pack.title);
  return {groups,rows,identical,differentNames,risks:groups.replace.length+groups.remove.length};
}

export async function backupSettings(report,selected){
  if(!selected.size)throw Error('请先勾选需要备份的文件。');
  const data=Object.create(null);
  let total=0;
  for(const i of selected){
    const item=report.rows[i];
    if(!item||item.id!==i||!isSetting(item.path))throw Error('备份清单已变化，请重新检查。');
    if((total+=item.file.size)>maxBackup)throw Error('所选文件超过 64 MiB，请分批备份。');
    const buf=await bytes(item.file);
    if(buf.length!==item.file.size||(item.hash&&item.hash!==await digest(buf)))throw Error('源文件已变化，请重新检查。');
    data[item.path]=buf;
  }
  return zipSync(data,{level:0});
}
