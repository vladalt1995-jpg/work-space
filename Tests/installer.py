"""Verify the installer by expanding it; never install into the user's home."""
from pathlib import Path
import subprocess,tempfile,json,hashlib,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1];package=root/'build/Work-Space-1.4.4-mac-arm64-Installer.pkg'
with tempfile.TemporaryDirectory(prefix='work-space-pkg-test-') as temp:
 expanded=Path(temp)/'expanded'
 subprocess.run(['/usr/sbin/pkgutil','--expand-full',str(package),str(expanded)],check=True)
 distribution=ET.parse(expanded/'Distribution').getroot();domains=distribution.find('domains');assert domains.attrib=={'enable_anywhere':'false','enable_currentUserHome':'true','enable_localSystem':'false'}
 assert distribution.find('options').get('hostArchitectures')=='arm64'
 assert distribution.find('volume-check/allowed-os-versions/os-version').get('min')=='14.0'
 component=expanded/'WorkSpace.component.pkg';payload=component/'Payload';app=payload/'Applications/Work Space.app'
 assert app.exists()
 subprocess.run(['/usr/bin/codesign','--verify','--deep','--strict',str(app)],check=True)
 expected=root/'build/Work Space.app'
 def hashes(directory):return {p.relative_to(directory).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in directory.rglob('*') if p.is_file()}
 assert hashes(expected)==hashes(app)
 forbidden=['.wpvault','work-platform-data.json','update-ed25519.key','.p12','cloud-state','document-storage.plist']
 assert not any(any(x in p.name for x in forbidden) for p in expanded.rglob('*'))
 assert {p.name for p in payload.iterdir()}=={'Applications'}
 assert {p.name for p in (component/'Scripts').iterdir()}=={'preinstall'}
 script=component/'Scripts/preinstall';assert script.read_text()==(root/'Installer/scripts/preinstall').read_text()
 for running in [True,False]:
  sample=Path(temp)/('guard-running' if running else 'guard-closed')
  sample.write_text(script.read_text().replace('/usr/bin/pgrep -x WorkPlatform','/usr/bin/true' if running else '/usr/bin/false'));sample.chmod(0o700)
  result=subprocess.run([str(sample)],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  assert result.returncode==(1 if running else 0)
 info=ET.parse(component/'PackageInfo').getroot();assert any(b.get('id')=='local.workplatform.mac.v1' for b in info.findall('.//bundle'))
 result={'package':package.name,'payload_exactly_matches_signed_1_3_6':True,'code_signature_verified':True,'user_domain_only':True,'minimum_macos':'14.0','architecture':'arm64','private_files_included':False,'preinstall_running_app_guard_tested':True,'actual_installation_performed':False,'pkg_signed':False,'notarized':False}
 report=root/'QA/installer-1.4.4/verification.json';report.parent.mkdir(parents=True,exist_ok=True);report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 print('PASS: Installer distribution, user-home domain, arm64/macOS requirements, exact payload hashes, code signature, private-file exclusion, running-app guard; no actual installation performed.')
