#!/usr/bin/env python3
"""Pin every build to the same certificate; never silently sign ad hoc."""
import json, re, subprocess, sys
from pathlib import Path
CONFIG=Path.home()/'Library/Application Support/Work Space Build/signing.json'
IDENTIFIER='local.workplatform.mac.v1'
def identity(config=CONFIG):
    if not config.exists():raise RuntimeError('Run scripts/setup_signing.py once to configure the permanent local signing certificate.')
    fingerprint=json.loads(config.read_text()).get('sha1','')
    if not re.fullmatch('[A-Fa-f0-9]{40}',fingerprint):raise RuntimeError('Invalid pinned signing certificate fingerprint.')
    fingerprint=fingerprint.upper()
    available=subprocess.check_output(['/usr/bin/security','find-identity','-v','-p','codesigning'],text=True)
    if fingerprint not in available:raise RuntimeError('The pinned signing identity is unavailable or untrusted. Restore it; a new or ad-hoc identity will not be substituted.')
    return fingerprint
def main():
    try:
        fingerprint=identity()
        if sys.argv[1:]!=['--check']:
            if len(sys.argv)!=2:raise RuntimeError('Expected an app path or --check.')
            path=Path(sys.argv[1]).resolve()
            if not path.is_dir() or path.suffix!='.app':raise RuntimeError('Expected an existing app bundle.')
            # A certificate anchor and identifier authorize only updates signed by
            # this same key, irrespective of their changing binary/resource hashes.
            requirement='=designated => identifier "'+IDENTIFIER+'" and anchor H"'+fingerprint+'"'
            for library in (path/'Contents/Frameworks').glob('*.dylib'):
                subprocess.run(['/usr/bin/codesign','--force','--sign',fingerprint,'--timestamp=none',str(library)],check=True)
            subprocess.run(['/usr/bin/codesign','--force','--sign',fingerprint,'--identifier',IDENTIFIER,'--timestamp=none','--requirements',requirement,str(path)],check=True)
            subprocess.run(['/usr/bin/codesign','--verify','--strict',str(path)],check=True)
            actual=subprocess.check_output(['/usr/bin/codesign','-d','-r-',str(path)],stderr=subprocess.STDOUT,text=True)
            if fingerprint.lower() not in actual.lower() or 'cdhash' in actual:raise RuntimeError('Unexpected designated requirement; update identity is not stable.')
            print('Signed with the pinned Work Space certificate; stable designated requirement verified.')
    except Exception as error:
        print('Signing stopped: '+str(error),file=sys.stderr);sys.exit(1)

if __name__=="__main__":main()
