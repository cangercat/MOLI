import {readMod,digest,maxJar,unknown} from './core.mjs';

export function selectJars(files){
  const groups=new Map();
  for(const file of files){
    if(!/\.jar$/i.test(file.name))continue;
    const path=file.webkitRelativePath||file.relative||file.name;
    const parent=path.slice(0,-file.name.length).split('/').filter(Boolean);
    if(parent.length>1&&parent.at(-1).toLowerCase()!=='mods')continue;
    const key=parent.join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(file);
  }
  const direct=[...groups.keys()].filter(k=>k.toLowerCase().split('/').at(-1)==='mods');
  if(direct.length>1||(!direct.length&&groups.size>1))throw Error('发现多个实例，请只选择一个 mods 文件夹。');
  const list=groups.get(direct[0]??[...groups.keys()][0]);
  if(!list?.length)throw Error('没有找到启用的 .jar 文件，请选择单个实例的 mods 文件夹。');
  if(new Set(list.map(f=>f.name.toLowerCase())).size!==list.length)throw Error('文件名重复，请确认仅选择了一个实例。');
  return list.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
}
export async function dropFiles(transfer,slot){
  const root=[...transfer.items].map(t=>t.webkitGetAsEntry?.()).filter(Boolean);
  if(!root.length)return [...transfer.files];
  const config=slot==='instance';
  if(config&&(root.length!==1||!root[0].isDirectory))throw Error('请选择一个实例文件夹。');
  if(slot==='updatepack'&&(root.length!==1||!root[0].isFile))throw Error('请拖入一个 .mrpack 文件。');
  const files=[];
  async function walk(item,path='',depth=0){
    if(item.isFile){
      const f=await new Promise((res,rej)=>item.file(res,rej));f.relative=path+f.name;files.push(f);
    }else if(item.isDirectory&&(config||depth<=2)){
      if(config&&depth>24)throw Error('配置目录嵌套过深，请检查实例。');
      const reader=item.createReader();
      for(;;){
        const batch=await new Promise((res,rej)=>reader.readEntries(res,rej));
        if(!batch.length)break;
        for(const e of batch){
          const next=path+item.name+'/',rel=(next+e.name).split('/').slice(1).join('/');
          if(config){
            if(!/^(?:\.?minecraft|mrpack|mrpack\/(?:modrinth\.index\.json|(?:client-)?overrides\.txt)|(?:\.?minecraft\/)?(?:(?:defaultconfigs|config|shaderpacks)(?:\/.*)?|options(?:of|shaders)?\.txt))$/i.test(rel))continue;
          }else if(!e.isFile&&e.name.toLowerCase()!=='mods')continue;
          await walk(e,next,depth+1);
        }
      }
    }
  }
  for(const entry of root)await walk(entry);
  return files;
}
export async function parseMods(list,loader,tick){
  const out=[];
  for(const file of list){
    if(file.size>maxJar)out.push(unknown(file.name,'超过 256 MiB'));
    else{
      const buf=new Uint8Array(await file.arrayBuffer());
      out.push({...readMod(file.name,buf,loader),hash:await digest(buf)});
    }
    if(out.length===1||out.length%12===0){
      tick(out.length,list.length);
      await new Promise(r=>setTimeout(r,0));
    }
  }
  return out;
}
export function importSnapshot(data){
  if(data?.format!=='moli/1'||!Array.isArray(data.mods)||!data.mods.length||data.mods.length>20000)throw Error('请使用 MOLI 导出的清单。');
  return data.mods.map(m=>{
    if(typeof m.file!=='string'||!Array.isArray(m.ids)||!m.ids.every(i=>typeof i==='string')||typeof m.version!=='string'||(!m.error&&!/^[a-f0-9]{64}$/.test(m.hash)))throw Error('清单格式不完整');
    return {file:m.file,ids:m.ids,version:m.version,hash:m.hash,error:m.error};
  });
}
