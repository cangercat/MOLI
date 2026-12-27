"""Assemble the browser, CLI, and fixed-sample report after npm run build."""
import hashlib
from pathlib import Path
import runpy
import zipfile

dist = Path('dist')
runpy.run_path('test/report.py', run_name='__main__')
files = ['MOLI.html', 'moli.mjs', 'THIRD-PARTY.txt', 'MOLI-audit.html', 'MOLI-audit.csv']
docs = ['LICENSE', 'README.md', 'README.en.md', 'LAUNCHERS.md', 'VERIFICATION.md',
        'docs/overview.png', 'docs/dependencies.png',
        'docs/media/MOLI-zh.srt', 'docs/media/MOLI-en.srt']
evidence = ['cases.jsonl', 'excluded.jsonl', 'matrix.jsonl', 'matrix.json', 'verification.json']
bundle = dist / 'MOLI.zip'
with zipfile.ZipFile(bundle, 'w') as archive:
    for name in files + docs + evidence:
        path = (dist / name) if name in files else Path(name)
        info = zipfile.ZipInfo(name, (2026, 12, 25, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(bundle) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == set(files + docs + evidence)
    for name in files:
        assert archive.read(name) == (dist / name).read_bytes()

public = [bundle, dist / 'MOLI.html', dist / 'MOLI-audit.html', dist / 'MOLI-audit.csv']
checks = ''.join(f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n' for path in public)
(dist / 'SHA256SUMS.txt').write_bytes(checks.encode('ascii'))
print(checks, end='')
