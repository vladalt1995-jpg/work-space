#!/bin/zsh
set -eu
APP_ROOT="${0:A:h:h}"
PROJECT_ROOT="${APP_ROOT:h}"
APP_BUNDLE="$APP_ROOT/build/Work Space.app"
python3 "$APP_ROOT/scripts/sign_app.py" --check
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources" "$APP_ROOT/build/module-cache"
xcrun swiftc -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/scripts/update_signer.swift" -framework CryptoKit -o "$APP_ROOT/build/update-signer"
"$APP_ROOT/build/update-signer" init "$APP_ROOT/Resources/update-public-key.txt"
# Remove retired generated payloads left by previous incremental builds.
python3 - "$APP_BUNDLE/Contents/Resources" <<'CLEAN_AI'
from pathlib import Path
import sys
root=Path(sys.argv[1])
for p in [*root.glob('assistant*'),root/'learning-device.txt']:
 if p.is_file():p.unlink()
CLEAN_AI
npm_cmd="${NPM_BINARY:-}"
if [[ -z "$npm_cmd" ]]; then npm_cmd="$(command -v npm || true)"; fi
if [[ -z "$npm_cmd" ]]; then
  print "npm is required to build ui-react." >&2
  exit 1
fi
(cd "$APP_ROOT/ui-react" && "$npm_cmd" run build)
python3 "$APP_ROOT/scripts/prepare_resources.py"
cp "$APP_ROOT/Resources/messenger-input.js" "$APP_BUNDLE/Contents/Resources/"
cp "$APP_ROOT/Resources/messenger-files.js" "$APP_BUNDLE/Contents/Resources/"
cp "$APP_ROOT/Resources/update-public-key.txt" "$APP_BUNDLE/Contents/Resources/"
python3 "$APP_ROOT/scripts/generate_notification_sounds.py" "$APP_BUNDLE/Contents/Resources"
ICONSET="$APP_ROOT/build/WorkSpace.iconset"
mkdir -p "$ICONSET"
xcrun swift -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/scripts/create_icon.swift" "$APP_ROOT/build/icon-1024.png"
for size in 16 32 128 256 512; do
 sips -z "$size" "$size" "$APP_ROOT/build/icon-1024.png" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
 double=$((size * 2))
 sips -z "$double" "$double" "$APP_ROOT/build/icon-1024.png" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done
python3 - "$ICONSET" "$APP_BUNDLE/Contents/Resources/WorkSpace.icns" <<'ICNS'
import struct,sys
from pathlib import Path
root=Path(sys.argv[1])
chunks=[]
for kind,name in [('icp4','16x16'),('icp5','32x32'),('icp6','32x32@2x'),('ic07','128x128'),('ic08','256x256'),('ic09','512x512'),('ic10','512x512@2x')]:
 data=(root/('icon_'+name+'.png')).read_bytes()
 chunks.append(kind.encode()+struct.pack('>I',len(data)+8)+data)
body=b''.join(chunks)
Path(sys.argv[2]).write_bytes(b'icns'+struct.pack('>I',len(body)+8)+body)
ICNS
cp "$APP_ROOT/Resources/workspace.html" "$APP_BUNDLE/Contents/Resources/workspace.html"
cp "$APP_ROOT/Resources/portal-navigation.js" "$APP_BUNDLE/Contents/Resources/portal-navigation.js"
cp "$APP_ROOT/Resources/telegram-compose.js" "$APP_BUNDLE/Contents/Resources/telegram-compose.js"
cp "$APP_ROOT/Resources/whatsapp-navigation.js" "$APP_BUNDLE/Contents/Resources/whatsapp-navigation.js"
cp "$APP_ROOT/Resources/max-unread.js" "$APP_BUNDLE/Contents/Resources/"
cp "$APP_ROOT/Resources/telegram-unread.js" "$APP_BUNDLE/Contents/Resources/"
cp "$APP_ROOT/Resources/messenger-metadata.js" "$APP_BUNDLE/Contents/Resources/"
cp "$APP_ROOT/Resources/messenger-observer.js" "$APP_BUNDLE/Contents/Resources/"
python3 - "$APP_BUNDLE/Contents/Info.plist" "$PROJECT_ROOT/sources/work-platform-data.json" <<'PY'
import plistlib,sys
info = {
 'CFBundleExecutable':'WorkPlatform','CFBundleIdentifier':'local.workplatform.mac.v1',
 'CFBundleName':'Work Space','CFBundleDisplayName':'Work Space',
 'CFBundlePackageType':'APPL','CFBundleShortVersionString':'1.9.6','CFBundleVersion':'196',
 'CFBundleIconFile':'WorkSpace.icns',
 'LSMinimumSystemVersion':'14.0','NSHighResolutionCapable':True,
 'NSPrincipalClass':'NSApplication',
 'NSMicrophoneUsageDescription':'Микрофон для звонков и голосовых сообщений в Telegram, MAX и WhatsApp.',
 'NSCameraUsageDescription':'Камера для видеозвонков и записи видео в Telegram, MAX и WhatsApp.',
 'NSAppTransportSecurity':{'NSAllowsLocalNetworking':True},
}
with open(sys.argv[1],'wb') as f:plistlib.dump(info,f)
PY
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" \
  -target arm64-apple-macosx14.0 \
  "$APP_ROOT/Sources/TelegramPrototype.swift" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/PortalIdentity.swift" "$APP_ROOT/Sources/PerfJournal.swift" "$APP_ROOT/Sources/MessengerFiles.swift" "$APP_ROOT/Sources/MessengerFileCore.swift" "$APP_ROOT/Sources/Chrome.swift" "$APP_ROOT/Sources/DocumentStore.swift" "$APP_ROOT/Sources/NotificationAudio.swift" "$APP_ROOT/Sources/MessengerState.swift" "$APP_ROOT/Sources/MessengerNotifications.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/MediaImporter.swift" "$APP_ROOT/Sources/FileStore.swift" "$APP_ROOT/Sources/FileDrag.swift" "$APP_ROOT/Sources/ScriptRelay.swift" "$APP_ROOT/Sources/UpdateCore.swift" "$APP_ROOT/Sources/UpdateManager.swift" "$APP_ROOT/Sources/GrokMCP.swift" "$APP_ROOT/Sources/WorkspaceTyping.swift" "$APP_ROOT/Sources/CandidateCall.swift" "$APP_ROOT/Sources/WorkspaceSnapshot.swift" "$APP_ROOT/Sources/LocalReadAPI.swift" "$APP_ROOT/Sources/RecruiterBridge.swift" "$APP_ROOT/Sources/main.swift" \
  -framework AVFoundation -framework Cocoa -framework WebKit -framework CryptoKit -framework Security -framework UserNotifications -framework ImageIO \
  -o "$APP_BUNDLE/Contents/MacOS/WorkPlatform"
if [[ -f "$APP_ROOT/TelegramPrototype/td-build/libtdjson.dylib" ]]; then
  mkdir -p "$APP_BUNDLE/Contents/Frameworks"
  cp -L "$APP_ROOT/TelegramPrototype/td-build/libtdjson.dylib" "$APP_BUNDLE/Contents/Frameworks/libtdjson.dylib"
  mkdir -p "$APP_BUNDLE/Contents/Resources/Licenses"
  cp "$APP_ROOT/TelegramPrototype/td/LICENSE_1_0.txt" "$APP_BUNDLE/Contents/Resources/Licenses/TDLib.txt"
  cp "$APP_ROOT/TelegramPrototype/openssl-3.5.4/LICENSE.txt" "$APP_BUNDLE/Contents/Resources/Licenses/OpenSSL.txt"
fi
mkdir -p "$APP_BUNDLE/Contents/Helpers"
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -target arm64-apple-macosx14.0 -parse-as-library "$APP_ROOT/Sources/UpdateCore.swift" "$APP_ROOT/Sources/UpdateInstaller.swift" -framework AppKit -framework Security -framework CryptoKit -o "$APP_BUNDLE/Contents/Helpers/WorkSpaceUpdater"
python3 - "$APP_ROOT" "$APP_BUNDLE/Contents/Helpers/WorkSpaceUpdater" <<'SIGN_HELPER'
import importlib.util,subprocess,sys
from pathlib import Path
path=Path(sys.argv[1])/'scripts/sign_app.py'
spec=importlib.util.spec_from_file_location('signing',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
subprocess.run(['/usr/bin/codesign','--force','--sign',module.identity(),'--identifier','local.workplatform.updater','--timestamp=none',sys.argv[2]],check=True)
SIGN_HELPER
python3 "$APP_ROOT/scripts/sign_app.py" "$APP_BUNDLE"
WORK_PLATFORM_TEST_SOURCE="$PROJECT_ROOT/sources/work-platform-data.json" "$APP_BUNDLE/Contents/MacOS/WorkPlatform" --self-test
printf '%s\n' "$APP_BUNDLE"
