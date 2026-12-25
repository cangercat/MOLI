"""Freeze public projects in download order, then build a separate stdlib reference from their metadata."""
import concurrent.futures as futures,io,json,hashlib,time,requests,threading,zipfile,tomllib,sys,re
from pathlib import Path
target=2500
base=Path('.qa/mr');base.mkdir(exist_ok=True,parents=True)
local=threading.local()
def fetch(url,params=None):
    if not hasattr(local,'s'):
        local.s=requests.Session()
        local.s.headers.update({'User-Agent':'cangercat/MOLI/0.1.0 (https://github.com/cangercat)'})
    for i in range(3):
        try:
            with local.s.get(url,params=params,timeout=(8,28),allow_redirects=False,stream=True) as res:
                if res.status_code==429:
                    time.sleep(1+int(res.headers.get('Retry-After',res.headers.get('X-Ratelimit-Reset',60))));continue
                res.raise_for_status()
                if res.status_code!=200:raise ValueError('redirect')
                if params is not None:
                    if int(res.headers.get('X-Ratelimit-Remaining',300))<6:time.sleep(int(res.headers.get('X-Ratelimit-Reset',60))+1)
                    return res.json()
                result=bytearray()
                for block in res.iter_content(65536):
                    result.extend(block)
                    if len(result)>8*1024*1024:raise ValueError('size')
                return bytes(result)
        except requests.RequestException:
            time.sleep(1+i)
    raise OSError('network')
def catalog(offset):
    cache=base/('index-%05d.json'%offset)
    if cache.exists():return json.loads(cache.read_text(encoding='utf8'))
    hits=fetch('https://api.modrinth.com/v2/search',dict(index='downloads',limit=100,offset=offset,facets=json.dumps([['project_type:mod'],['categories:fabric','categories:forge','categories:neoforge']])))['hits']
    order={x['latest_version']:x for x in hits if x.get('latest_version')}
    vlist=fetch('https://api.modrinth.com/v2/versions',{'ids':json.dumps(list(order),separators=(',',':'))})
    pages=[]
    for v in sorted(vlist,key=lambda x:list(order).index(x['id'])):
        pid=v['project_id'];vid=v['id'];hit=order[vid]
        if hit['project_id']!=pid or not re.fullmatch('[A-Za-z0-9]+',pid+vid):continue
        f=next((a for a in v['files'] if a['primary']),None)
        if not f or not f['filename'].endswith('.jar') or f['size']>8*1024**2 or not f['url'].startswith('https://cdn.modrinth.com/data/'+pid+'/'):continue
        if not set(v['loaders']).intersection(('fabric','forge','neoforge')):continue
        if not any(d['dependency_type']=='required' for d in v['dependencies']):continue
        pages.append(dict(project=pid,slug=hit['slug'],version=vid,loaders=v['loaders'],game=v['game_versions'][-1:] or [],url=f['url'],sha512=f['hashes']['sha512'],size=f['size']))
    cache.write_text(json.dumps(pages),encoding='utf8');return pages
platform={'fabricloader','forge','neoforge','minecraft','java','lowcodefml','javafml'}
def reference(data,preferred=None):
    z=zipfile.ZipFile(io.BytesIO(data)); entries=set(z.namelist())
    roots=['fabric.mod.json','META-INF/neoforge.mods.toml','META-INF/mods.toml']
    found=[n for n in roots if n in entries]
    if not found:return {'skip':'unsupported-format'}
    def meta(archive,path):
        if archive.getinfo(path).file_size>1024**2:raise ValueError('metadata')
        return archive.read(path).decode('utf-8-sig')
    root=preferred or found[0];ids=[];needs=[];server=False
    if root==roots[0]:
        d=json.loads(meta(z,root));loader='Fabric'
        if d.get('schemaVersion')!=1:return {'skip':'unsupported-format'}
        ids=[d['id']];server=d.get('environment')=='server'
        for k,values in d.get('depends',{}).items():
            if not isinstance(values,list):values=[values]
            needs.append([k,' || '.join(values)])
    else:
        d=tomllib.loads(meta(z,root));loader='Forge' if root==roots[2] else 'NeoForge'
        for mod in d['mods']:
            key=mod['modId'];ids.append(key)
            for dep in d.get('dependencies',{}).get(key,[]):
                if dep.get('side','BOTH').upper()=='SERVER':continue
                if ('type' in dep and dep['type'].casefold()=='required') or ('type' not in dep and dep.get('mandatory',True)):
                    needs.append([dep['modId'],dep.get('versionRange','*')])
    if not preferred and server:return {'skip':'server-only'}
    if not preferred and (not ids or not any(k not in platform for k,r in needs)):return {'skip':'no-external-required'}
    return dict(ids=sorted(ids),required=sorted(needs),loader=loader)
def read(item):
    prefix=base/item['version']
    oracle=prefix.with_suffix('.json');arc=prefix.with_suffix('.bin')
    if oracle.exists():return json.loads(oracle.read_text(encoding='utf8'))
    try:
        b=fetch(item['url'])
    except Exception:return dict(**item,skip='transport')
    if len(b)!=item['size'] or hashlib.sha512(b).hexdigest()!=item['sha512']:return dict(**item,skip='checksum')
    try:result=reference(b)
    except Exception as e:result=dict(skip='reference-error',kind=type(e).__name__)
    if 'skip' not in result or result['skip']=='reference-error':arc.write_bytes(b)
    rec=dict(**item,**result)
    oracle.write_text(json.dumps(rec),encoding='utf8');return rec
def main():
    good=[];other=[];seen=set();seen_hash=set();queue=[]
    def checkpoint():
        for name,records in [('eligible',good),('excluded',other)]:
            (base/(name+'.json')).write_text(json.dumps(records),encoding='utf8')
        print('eligible',len(good),'excluded',len(other),'indexed',len(seen),flush=True)
    with futures.ThreadPoolExecutor(max_workers=7) as pool:
        for i in range(0,20000,100):
            for row in catalog(i):
                if row['project'] in seen or row['sha512'] in seen_hash:continue
                seen.add(row['project']);seen_hash.add(row['sha512'])
                queue.append(pool.submit(read,row))
            while len(queue)>90 or i==19900 and queue:
                result=queue.pop(0).result()
                (other if 'skip' in result else good).append(result)
                if len(good)>=target:
                    for f in queue:f.cancel()
                    checkpoint();return
            checkpoint()
    if len(good)<target:raise SystemExit('insufficient eligible projects')
if __name__=='__main__':main()
