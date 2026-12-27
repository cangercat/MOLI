#!/usr/bin/env node
import {readFile,writeFile,readdir,lstat,link,unlink,open} from 'node:fs/promises';
import {resolve,join,basename,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readMod,analyze,digest,snapshot,unknown,maxJar} from './core.mjs';
import {checkUpgrade,hashForUpgrade,parseTarget} from './upgrade.mjs';

const check=(ok,message)=>{if(!ok)throw Error(message)};
async function stat(path){
  try{return await lstat(path)}catch(e){if(e.code==='ENOENT')return null;throw e}
}
export async function locate(root){
  const path=resolve(root);
  const dir=basename(path).toLowerCase()==='mods'?path:join(path,'mods');
  for(const p of new Set([path,dir]))check((await stat(p))?.isDirectory(),'请传入实例目录或实际的 mods 目录，不支持链接');
  return dir;
}
export async function scan(root,loader='',withUpgrade=false){
  const dir=await locate(root),mods=[];
  for(const file of (await readdir(dir)).filter(n=>/\.jar$/i.test(n)).sort()){
    const p=join(dir,file),st=await lstat(p);
    if(!st.isFile()||st.size>maxJar){mods.push(unknown(file,'链接或超限文件'));continue}
    const data=await readFile(p);
    mods.push({...readMod(file,data,loader),hash:await digest(data),...(withUpgrade?{sha512:await hashForUpgrade(data)}:{})});
  }
  return mods;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pairs=list=>list.map(({file,hash})=>[file,hash]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
const safe=f=>typeof f==='string'&&/\.jar$/i.test(f)&&!/[\/\\:\x00-\x1f]/.test(f)&&f===basename(f);
export function plan(mods,files,loader=''){
  check(files.length>0&&files.every(safe)&&new Set(files).size===files.length,'请选择不重复的 JAR 文件名');
  check(analyze(mods,files).canDisable,'存在未解决的依赖或未知条目');
  return {format:'moli-plan/1',inventory:pairs(mods),files,loader};
}
async function verify(path,hash){
  const s=await stat(path);
  check(s?.isFile()&&s.size<=maxJar&&await digest(await readFile(path))===hash,'文件已变更或不受支持 · '+basename(path));
}
async function shift(src,dst){
  // link never replaces an existing target. A failed unlink leaves the source intact.
  await link(src,dst);
  try{await unlink(src)}catch(e){await unlink(dst);throw e}
}
export async function change(root,p,restore=false){
  check(p?.format==='moli-plan/1'&&Array.isArray(p.inventory)&&Array.isArray(p.files)&&p.files.length&&p.files.every(safe)&&new Set(p.files).size===p.files.length,'无效计划');
  const dir=await locate(root),lockPath=join(dir,'.moli.lock'),lock=await open(lockPath,'wx');
  const moves=[],done=[];
  try{
    const active=await scan(dir,p.loader||'');
    check(active.every(m=>m.hash),'存在无法校验的文件');
    if(!restore){
      const checked=plan(active,p.files);
      check(same(checked.inventory,p.inventory),'目录已变化，请重新分析');
    }else{
      check(same(pairs(active),p.inventory.filter(([name])=>!p.files.includes(name))),'模组清单已变化，请手动核对恢复');
    }
    const hashes=new Map(p.inventory);
    for(const f of p.files){
      const path=join(dir,f),off=path+'.disabled';
      const [from,to]=restore?[off,path]:[path,off];
      await verify(from,hashes.get(f));check(!await stat(to),'目标已存在 · '+basename(to));
      moves.push({from,to,hash:hashes.get(f)});
    }
    for(const move of moves){
      await verify(move.from,move.hash);
      await shift(move.from,move.to);done.push(move);
    }
    return {action:restore?'restored':'disabled',files:p.files};
  }catch(e){
    let rollback=true;
    for(const {from,to,hash} of done.reverse()){
      try{await verify(to,hash);await shift(to,from)}catch{rollback=false}
    }
    if(!rollback)throw Error('回滚不完整，请核对 .jar.disabled 文件');
    throw e;
  }finally{await lock.close();await unlink(lockPath)}
}
async function main([command,root,...args]){
  if(command==='prism'){command='scan';root=process.env.INST_MC_DIR;check(root,'缺少 INST_MC_DIR')}
  if(command==='upgrade'){
    check(root&&args.length===2,'moli upgrade <实例或 mods 目录> <目标游戏版本> <fabric|forge|neoforge>');
    const target=parseTarget(args[0],args[1]);
    return checkUpgrade(await scan(root,'',true),target);
  }
  if(!root||!['scan','report','snapshot','plan','apply','restore'].includes(command))throw Error('moli scan <实例或 mods 目录> [文件.jar ...] | report <目录> <报告.html> | snapshot <目录> <清单.json> | plan <目录> <计划.json> <文件.jar...> | apply/restore <目录> <计划.json> --confirm | prism');
  if(command==='apply'||command==='restore'){
    check(args.length===2&&args[1]==='--confirm','请先关闭游戏、备份实例并确认计划，需 --confirm');
    return change(root,JSON.parse(await readFile(args[0],'utf8')),command==='restore');
  }
  const loader=process.env.MOLI_LOADER||'';
  const mods=await scan(root,loader);
  if(command==='report'){
    check(args.length===1&&/\.html$/i.test(args[0]),'请指定新的 .html 报告');
    const base=dirname(fileURLToPath(import.meta.url));
    const template=await readFile(join(base,basename(base)==='src'?'../dist/MOLI.html':'MOLI.html'),'utf8');
    const data=JSON.stringify({mods,loader}).replaceAll('<','\\u003c');
    const result=template.replace('</head>',()=>'<script type="application/json" id="moli-local">'+data+'</script></head>');
    await writeFile(args[0],result,{encoding:'utf8',flag:'wx'});
    return {format:'moli-report/1',count:mods.length};
  }
  if(command==='scan')return {format:'moli-scan/1',mods,...analyze(mods,args)};
  check(args[0]&&/\.json$/i.test(args[0]),'请指定新 JSON 文件');
  const out=command==='snapshot'?snapshot(mods):plan(mods,args.slice(1),loader);
  await writeFile(args[0],JSON.stringify(out,null,2),{encoding:'utf8',flag:'wx'});
  return out;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error(JSON.stringify({error:e.code||e.message}));process.exitCode=1;
  });
}
