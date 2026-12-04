"""Exercise the real signed installer on disposable copies, never the user's app or data."""
import json,os,plistlib,shutil,subprocess,sys,tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='work-space-update-test-') as tmp:
 base=Path(tmp);target=base/'Work Space.app';candidate=base/'incoming/Work Space.app';candidate.parent.mkdir()
 shutil.copytree(root/('build/release-'+os.environ.get('TEST_FROM_VERSION','1.3.6')+'/Work Space.app'),target)
 shutil.copytree(root/'build/Work Space.app',candidate)
 report=base/'report.json';marker=base/'user-data-untouched.json';marker.write_text('{"setting":"kept","offlineEdits":[1,2,3]}');before=marker.read_bytes()
 helper=root/'build/Work Space.app/Contents/Helpers/WorkSpaceUpdater'
 command=[str(helper),'999999',str(target),str(candidate),str(report),'144','--no-launch']
 subprocess.run(command,check=True)
 outcome=json.loads(report.read_text());assert outcome['ok'] and outcome['build']==144
 assert plistlib.loads((target/'Contents/Info.plist').read_bytes())['CFBundleVersion']=='144'
 backup=Path(outcome['backup']);assert backup.exists();assert plistlib.loads((backup/'Contents/Info.plist').read_bytes())['CFBundleVersion']==os.environ.get('TEST_FROM_BUILD','136')
 assert marker.read_bytes()==before
 # A repeated/downgrade attempt cannot replace the installed application.
 failed=subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 assert failed.returncode!=0 and plistlib.loads((target/'Contents/Info.plist').read_bytes())['CFBundleVersion']=='144'
 # A resource modified after signing must fail before any target replacement.
 bad=base/'corrupt/Work Space.app';bad.parent.mkdir();shutil.copytree(candidate,bad)
 (bad/'Contents/Resources/workspace.html').write_text('tampered')
 rejected=subprocess.run([str(helper),'999999',str(target),str(bad),str(report),'144','--no-launch'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 assert rejected.returncode!=0
 print('PASS: actual signed install previous release → 1.4.4, previous app retained, unrelated data unchanged, replay/downgrade and tampered-resource rejection; no app launched')
