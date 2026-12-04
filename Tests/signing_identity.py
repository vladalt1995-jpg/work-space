"""Verify two different executables are accepted by the same pinned requirement."""
import hashlib, json, plistlib, re, shutil, subprocess, sys, tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='work-space-signing-test-') as folder:
    requirements=[];hashes=[]
    for number,source in enumerate(['/usr/bin/true','/usr/bin/false'],1):
        app=Path(folder)/f'Update{number}.app';mac=app/'Contents/MacOS';mac.mkdir(parents=True)
        shutil.copyfile(source,mac/'WorkPlatform');(mac/'WorkPlatform').chmod(0o755)
        (app/'Contents/Info.plist').write_bytes(plistlib.dumps({'CFBundleIdentifier':'local.workplatform.mac.v1','CFBundleExecutable':'WorkPlatform','CFBundleName':'Work Space','CFBundlePackageType':'APPL','CFBundleVersion':str(number)}))
        subprocess.run([sys.executable,str(root/'scripts/sign_app.py'),str(app)],check=True)
        output=subprocess.check_output(['/usr/bin/codesign','-d','-r-',str(app)],stderr=subprocess.STDOUT,text=True)
        requirements.append(next(line for line in output.splitlines() if line.startswith('designated =>')))
        verbose=subprocess.check_output(['/usr/bin/codesign','-dv','--verbose=4',str(app)],stderr=subprocess.STDOUT,text=True)
        hashes.append(re.search(r'^CDHash=(\w+)',verbose,re.M).group(1))
        subprocess.run(['/usr/bin/codesign','--verify','--strict','-R','='+requirements[0].replace('designated =>','',1).strip(),str(app)],check=True)
    assert requirements[0]==requirements[1] and hashes[0]!=hashes[1]
    print(json.dumps({'result':'passed','different_code_hashes':True,'identical_designated_requirement':requirements[0]},indent=2))
