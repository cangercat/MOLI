import json,zipfile,io
from sample import reference,base
from pathlib import Path
rows=[]
for m in json.loads((base/'eligible.json').read_text('utf8')):
    b=(base/(m['version']+'.bin')).read_bytes()
    entries=set(zipfile.ZipFile(io.BytesIO(b)).namelist())
    manifests=[n for n in ['fabric.mod.json','META-INF/neoforge.mods.toml','META-INF/mods.toml'] if n in entries]
    rec={k:m[k] for k in ['project','version','slug','loaders','sha512']}
    data=[]
    for name in manifests:
        try:data.append(reference(b,name))
        except Exception as e:data.append({'invalid':type(e).__name__})
    rows.append({**rec,'manifests':data})
(base/'matrix.json').write_text(json.dumps(rows),encoding='utf8')
