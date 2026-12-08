#!/bin/zsh
set -eu
APP_ROOT="${0:A:h:h}"
STAGE="$APP_ROOT/build/release-1.9.5"
ARCHIVE="$APP_ROOT/build/Work-Space-1.9.5-mac-arm64.zip"
python3 "$APP_ROOT/scripts/sign_app.py" --check
/usr/bin/codesign --verify --strict "$APP_ROOT/build/Work Space.app"
python3 - "$APP_ROOT/build/Work Space.app/Contents/Info.plist" <<'PY'
import plistlib,sys
info=plistlib.load(open(sys.argv[1],'rb'))
assert info['CFBundleIdentifier']=='local.workplatform.mac.v1'
assert info['CFBundleShortVersionString']=='1.9.5' and info['CFBundleVersion']=='195'
PY
[[ ! -e "$STAGE" ]] || { print 'Release staging directory already exists; inspect before packaging again.'; exit 1; }
mkdir -p "$STAGE/Cloud"
ditto "$APP_ROOT/build/Work Space.app" "$STAGE/Work Space.app"
cp "$APP_ROOT/RELEASE-1.9.5.md" "$STAGE/Прочитайте перед запуском.md"
cp "$APP_ROOT/Cloud/firestore.rules" "$APP_ROOT/Cloud/firebase.json" "$STAGE/Cloud/"
ditto -c -k --sequesterRsrc --keepParent "$STAGE" "$ARCHIVE"
python3 - "$ARCHIVE" <<'PY'
from pathlib import Path
import hashlib,json,sys,zipfile
p=Path(sys.argv[1])
with zipfile.ZipFile(p) as z:
 names=z.namelist()
 forbidden=['.wpvault','work-platform-data.json','signing.json','.p12','.pem','update-ed25519.key','cloud-state','document-storage.plist']
 assert not any(any(n.endswith(x) for x in forbidden) for n in names)
 assert any(n.endswith('firestore.rules') for n in names)
 assert any(n.endswith('Work Space.app/Contents/MacOS/WorkPlatform') for n in names)
report={'archive':p.name,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'private_files_included':False,'version':'1.9.5','live_cloud_verified':False}
p.with_suffix('.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False,indent=2))
PY
