#!/usr/bin/env python3
"""Build a user-domain macOS product archive; no workspace, accounts or updater metadata are changed."""
import hashlib,json,plistlib,shutil,subprocess,tempfile
from pathlib import Path
from xml.sax.saxutils import escape
root=Path(__file__).resolve().parents[1]
app=root/'build/Work Space.app'
info=plistlib.loads((app/'Contents/Info.plist').read_bytes());version=info['CFBundleShortVersionString']
if info['CFBundleIdentifier']!='local.workplatform.mac.v1':raise SystemExit('Unexpected application identity')
subprocess.run(['/usr/bin/codesign','--verify','--deep','--strict',str(app)],check=True)
output=root/'build'/f'Work-Space-{version}-mac-arm64-Installer.pkg'
identifier='local.workplatform.mac.v1.installer'
with tempfile.TemporaryDirectory(prefix='work-space-pkg-') as folder:
 stage=Path(folder);payload=stage/'payload';(payload/'Applications').mkdir(parents=True)
 subprocess.run(['/usr/bin/ditto',str(app),str(payload/'Applications/Work Space.app')],check=True)
 component_list=stage/'components.plist'
 subprocess.run(['/usr/bin/pkgbuild','--analyze','--root',str(payload),str(component_list)],check=True)
 components=plistlib.loads(component_list.read_bytes())
 for item in components:
  item['BundleIsRelocatable']=False;item['BundleIsVersionChecked']=True;item['BundleHasStrictIdentifier']=True;item['BundleOverwriteAction']='upgrade'
 component_list.write_bytes(plistlib.dumps(components))
 component=stage/'WorkSpace.component.pkg'
 subprocess.run(['/usr/bin/pkgbuild','--root',str(payload),'--component-plist',str(component_list),'--install-location','/','--ownership','recommended','--identifier',identifier,'--version',version,'--scripts',str(root/'Installer/scripts'),str(component)],check=True)
 distribution=stage/'Distribution.xml'
 distribution.write_text('''<?xml version="1.0" encoding="utf-8"?>
<installer-gui-script minSpecVersion="2">
<title>Work Space '''+escape(version)+'''</title>
<organization>local.workplatform</organization>
<welcome file="welcome.html" mime-type="text/html"/>
<conclusion file="conclusion.html" mime-type="text/html"/>
<options customize="never" hostArchitectures="arm64"/>
<domains enable_anywhere="false" enable_currentUserHome="true" enable_localSystem="false"/>
<volume-check><allowed-os-versions><os-version min="14.0"/></allowed-os-versions></volume-check>
<choices-outline><line choice="default"/></choices-outline>
<choice id="default" title="Work Space" visible="false"><pkg-ref id="'''+identifier+'''"/></choice>
<pkg-ref id="'''+identifier+'''" version="'''+escape(version)+'''" auth="none" onConclusion="none">WorkSpace.component.pkg</pkg-ref>
</installer-gui-script>
''')
 subprocess.run(['/usr/bin/productbuild','--distribution',str(distribution),'--resources',str(root/'Installer/resources'),'--package-path',str(stage),str(output)],check=True)
report={'version':version,'filename':output.name,'bytes':output.stat().st_size,'sha256':hashlib.sha256(output.read_bytes()).hexdigest(),'installation_domain':'currentUserHome','application_location':'~/Applications/Work Space.app','app_locally_signed':True,'pkg_developer_id_signed':False,'apple_notarized':False,'private_database_included':False}
output.with_suffix('.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False,indent=2))
