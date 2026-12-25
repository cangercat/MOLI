from pathlib import Path
import json,collections,csv
top=Path('dist')
def read(f):
    return [json.loads(l) for l in Path(f).read_text('utf8').splitlines()]
matrix=read('matrix.jsonl');excluded=read('excluded.jsonl')
cases={x['project']:x for x in read('cases.jsonl')}
assert len(cases)==len(matrix)==2500
assert len({x['sha512'] for x in matrix})==len({x['project'] for x in matrix})==2500
assert all(x['manifests'] and x['sha512']==cases[x['project']]['sha512'] and x['version']==cases[x['project']]['version'] for x in matrix)
assert sum(len(x['manifests']) for x in matrix)==2948
assert sum(m['pass'] for x in matrix for m in x['manifests'])==2932
assert sum(len(x['manifests'])>1 for x in matrix)==269
assert len(excluded)==269
rows=[]
def short_reason(m):
    return {'syntax':'元数据语法','TOMLDecodeError':'参考解析器未读出 TOML','KeyError':'参考字段缺失'}.get(m.get('reason') or m.get('invalid'),m.get('reason') or m.get('invalid') or '')
for x in matrix:
    bad=[m for m in x['manifests'] if not m['pass']]
    loaders=' + '.join(m.get('loader','?') for m in x['manifests'])
    reason='、'.join(short_reason(m) for m in bad)
    rows.append([x['slug'],x['project'],x['version'],loaders,'未通过' if bad else '通过',reason,','.join(cases[x['project']]['ids']),x['sha512']])
for x in excluded:
    reason={'no-external-required':'没有外部必需依赖','unsupported-format':'格式不在范围内','reference-error':'参考解析失败','server-only':'仅服务端'}.get(x['skip'],x['skip'])
    rows.append([x['slug'],x['project'],x['version'],'—','未入样',reason,'',x['sha512']])
rows.sort(key=lambda r:({'未通过':0,'通过':1,'未入样':2}[r[4]],r[0]))
assert sum(row[4]=='通过' for row in rows)==2484
with (top/'MOLI-audit.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f);w.writerow(['项目','项目 ID','版本 ID','声明格式','判定','原因','模组 ID','SHA-512','来源'])
    for row in rows:
        w.writerow([("'"+v if v[:1] in ['=','+','-','@'] else v) for v in row]+[f'https://modrinth.com/mod/{row[1]}/version/{row[2]}'])
page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MOLI · 真实样本验收</title>
<style>
body{max-width:1080px;margin:3em auto;padding:0 18px;background:#f6f6ef;color:#1c392e;font:15px/1.72 system-ui,"Microsoft YaHei",sans-serif}h1{font-size:clamp(27px,4vw,41px);margin:.22em 0}header{padding:26px 28px;border-radius:18px;background:#184b38;color:#fff}header b{color:#cff09e}p{margin:8px 0 15px}section,details{background:white;padding:18px 22px;border:1px solid #dce5d8;border-radius:13px;margin-top:16px}input,button,select{font:inherit;padding:6px 11px;border:1px solid #c5d6c8;border-radius:6px;background:white;margin:2px 0;max-width:100%}button,select,summary{cursor:pointer}
table{width:100%;font-size:14px;border-collapse:collapse;white-space:nowrap}tr{border-bottom:1px solid #e1eade}th,td{text-align:left;padding:9px 10px}a{color:#146448}small{display:block;color:#65776a}summary{font-weight:650}#cols{overflow:auto;margin:12px 0}.mark{color:#9f3515}</style>
<header><b>MOLI　/　模理　　 2026.12.25</b><h1>2,484 / 2,500　·　99.36%</h1>
独立项目的根元数据核对达到 99% 目标。每个项目必须通过它包含的所有受支持加载器声明。未运行任何样本。</header>
<section><strong>如何判断通过</strong>
<p>每份声明逐项对照加载器、完整模组 ID 集合、客户端适用的必需依赖和原始版本约束。用 Python 标准库独立读取 ZIP、JSON 与 TOML，并用 JavaScript 读取同一份经 SHA-512 校验的 JAR。一个字段不一致或无法读取就计为失败。2,500 个文件中有 269 个包含多种格式。全部文件合计 2,948 份声明，其中 2,932 份核对通过。</p>
<p>实际有 2,500 个不同的 Modrinth 项目和 2,500 个不同的文件哈希。优先读取每个项目首份声明时为 2,489 / 2,500。下表采用全部声明都需通过的严格口径。单纯识别出依赖不代表运行兼容或存档安全。</p></section>
<details><summary>选样、排除和剩余风险</summary>
<p>从 <a href="https://docs.modrinth.com/api/">Modrinth 官方 API</a> 按下载排序分页。采集时取命中的最新版本主 JAR，要求平台列有必需依赖并且文件不超过 8 MiB。排除重复项目、重复文件和未命中 Fabric / Forge / NeoForge 范围的结果。保留前 2,500 个首份声明含非平台必需依赖的客户端项目。候选筛选后另有 269 份未入样，其中 218 份没有外部必需声明、29 份格式不适用、20 份独立参考解析失败、2 份仅服务端。20 份解析失败没有被归为未声明。</p>
<p>严格核对的 16 个未通过项目中，5 个有语法读取问题，4 个有模组 ID 规则差异，5 个的附加格式无法取得可靠参考，1 个触发重复或大小限制，1 个缺少内嵌文件。总计占本样本 0.64%，这些是实测占比，无法推算任意玩家遇到的概率。</p>
<p>解析开发期间查看过首批结果，并在原批次复测。此回归集偏向热门和较小模组，没有证明对未声明依赖、内嵌库完整解析、运行时注入、老版加载器、整合包启动和实际存档的保证。未独立留出盲测集。点击项目名才能跳转到公开版本。</p></details>
<section><input id="q" type="search" placeholder="项目名、ID 或加载器" aria-label="查找项目"> <select id="state" aria-label="判定"><option value="">全部项目和排除项</option><option>未通过</option><option>通过</option><option>未入样</option></select>
<div id="cols"><table><thead><tr><th>项目及版本 ID</th><th>格式</th><th>判定</th><th>原因</th></tr></thead><tbody id="body"></tbody></table></div>
<button id="prev">上一页</button> <button id="next">下一页</button>　<span id="n"></span></section>
<script>
const rows=@@DATA@@,find=id=>document.getElementById(id);
let page=0;
function render(){
const q=find('q').value.trim().toLowerCase(),mode=find('state').value;
const matched=rows.filter(r=>(!mode||r[4]===mode)&&r.join(' ').toLowerCase().includes(q));
const body=find('body');body.replaceChildren();
for(const row of matched.slice(page*30,page*30+30)){
const r=body.insertRow(),first=r.insertCell(),a=document.createElement('a'),small=document.createElement('small');
a.href='https://modrinth.com/mod/'+encodeURIComponent(row[1])+'/version/'+encodeURIComponent(row[2]);a.textContent=row[0];a.target='_blank';a.rel='noopener noreferrer';small.textContent=row[1]+'　/　'+row[2];first.append(a,small);
for(const label of row.slice(3,6))r.insertCell().textContent=label||'—';
if(row[4]==='未通过')r.className='mark';
}
find('prev').disabled=!page;find('next').disabled=(page+1)*30>=matched.length;find('n').textContent=matched.length+' 个结果 · '+(matched.length?page+1:0)+' / '+Math.ceil(matched.length/30);
}
find('prev').onclick=()=>{page--;render()};find('next').onclick=()=>{page++;render()};
find('q').oninput=find('state').onchange=()=>{page=0;render()};render();</script></html>"""
(top/'MOLI-audit.html').write_text(page.replace('@@DATA@@',json.dumps([r[:7] for r in rows],ensure_ascii=False).replace('<','\\u003c')),encoding='utf8')
