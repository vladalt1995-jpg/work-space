#!/usr/bin/env python3
"""Export an allowlisted source snapshot, never user state or signing credentials."""
from pathlib import Path
import hashlib,json,shutil,zipfile
app=Path(__file__).resolve().parents[1]
out=app.parent/'migration'
stage=out/'Work-Space-migration'
if stage.exists():
    raise SystemExit('Migration snapshot already exists; choose a new output before overwriting.')
stage.mkdir(parents=True)
files=[]
for directory in ['Sources','Resources','Tests','scripts','Cloud','Installer','docs','.cursor']:
    for p in (app/directory).rglob('*'):
        if p.is_file() and not p.is_symlink() and '__pycache__' not in p.parts and p.suffix not in ['.pyc','.log']:
            if p.name=='workspace.html':continue
            files.append(p)
for name in ['AGENTS.md','.gitignore','.cursorignore']:
    files.append(app/name)
for name in ['Tests.swift','RuntimeTests.swift','td_json_client.h']:
    files.append(app/'TelegramPrototype'/name)
files.append(app/'Hosting/firebase.json')
for p in files:
    target=stage/'app-v1'/p.relative_to(app)
    target.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(p,target)
ref=app.parent/'sources/work-platform-v1.7.html'
(stage/'sources').mkdir()
shutil.copy2(ref,stage/'sources'/ref.name)
(stage/'README.txt').write_text('Откройте app-v1 в Cursor. Начните с app-v1/docs/MIGRATION.md.\nДля Grok: app-v1/docs/GROK_START.md.\nЛичная база work-platform-data.json и ключи НЕ включены. Это исходники, не установщик.\n',encoding='utf-8')
manifest={str(p.relative_to(stage)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(stage.rglob('*')) if p.is_file()}
(stage/'MANIFEST.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
archive=out/'Work-Space-migration.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted(stage.rglob('*')):
        if p.is_file():z.write(p,str(p.relative_to(out)))
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    forbidden=['work-platform-data.json','.wpvault','.wpai','.p12','.pem','signing.json','update-ed25519.key']
    assert not any(any(n.endswith(x) for x in forbidden) for n in z.namelist())
    for name,digest in manifest.items():assert hashlib.sha256(z.read('Work-Space-migration/'+name)).hexdigest()==digest
print(json.dumps({'archive':str(archive),'files':len(manifest),'bytes':archive.stat().st_size,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest()},indent=2))
