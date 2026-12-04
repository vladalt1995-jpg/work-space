#!/usr/bin/env python3
"""One local identity; no keychain password is read, stored or passed to commands."""
import datetime, hashlib, json, os, re, secrets, subprocess, sys, tempfile
from pathlib import Path
os.umask(0o077)
root=Path(__file__).resolve().parent.parent
support=Path.home()/'Library/Application Support/Work Space Build'
support.mkdir(parents=True,exist_ok=True)
config=support/'signing.json';cert=support/'signing-certificate.pem'
def run(args):
    result=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    if result.returncode:
        raise RuntimeError(Path(str(args[0])).name+': '+result.stderr.strip()[-1200:])
    return result.stdout
try:
    if config.exists():
        state=json.loads(config.read_text())
        fingerprint=state['sha1']
        identities=run(['/usr/bin/security','find-identity','-v','-p','codesigning'])
        if fingerprint in identities:
            print('Existing Work Space signing identity is ready.');sys.exit(0)
        if not cert.exists():raise RuntimeError('Configured certificate is missing; preserve the signing identity and restore its public certificate.')
    else:
        if cert.exists():raise RuntimeError('A previous public certificate exists without a configuration. Inspect it before creating another identity.')
        with tempfile.TemporaryDirectory(prefix='.signing-',dir=support) as staging:
            stage=Path(staging)
            settings=stage/'openssl.cnf'
            settings.write_text('''[req]
prompt=no
distinguished_name=subject
x509_extensions=extensions
[subject]
CN=Work Space Local Signing
O=Work Space Local Development
[extensions]
basicConstraints=critical,CA:TRUE
keyUsage=critical,digitalSignature,keyCertSign,cRLSign
extendedKeyUsage=critical,codeSigning
subjectKeyIdentifier=hash
authorityKeyIdentifier=keyid:always
''')
            key=stage/'private-key.pem';public=stage/'certificate.pem'
            run(['/usr/bin/openssl','req','-new','-newkey','rsa:3072','-x509','-sha256','-days','3650','-nodes','-config',str(settings),'-keyout',str(key),'-out',str(public)])
            password=stage/'archive-passphrase';password.write_text(secrets.token_hex(32))
            archive=stage/'identity.p12'
            run(['/usr/bin/openssl','pkcs12','-export','-inkey',str(key),'-in',str(public),'-name','Work Space Local Signing','-out',str(archive),'-passout','file:'+str(password)])
            helper=root/'build/import-signing-identity'
            run(['/usr/bin/xcrun','swiftc','-module-cache-path',str(root/'build/module-cache'),str(root/'scripts/import_signing_identity.swift'),'-framework','Security','-o',str(helper)])
            print('Importing the signing key into the login keychain...',flush=True)
            run([str(helper),str(archive),str(password)])
            der=subprocess.check_output(['/usr/bin/openssl','x509','-in',str(public),'-outform','DER'])
            fingerprint=hashlib.sha1(der).hexdigest().upper()
            cert.write_bytes(public.read_bytes())
            state={'name':'Work Space Local Signing','sha1':fingerprint,'created':datetime.datetime.now(datetime.timezone.utc).isoformat(),'validity_days':3650,'trust_policy':'codeSign only','status':'imported'}
            config.write_text(json.dumps(state,indent=2)+'\n')
        # Temporary PEM key, archive and random wrapping password have been deleted.
    print('Registering user-level trust for code signing only. macOS may request confirmation.',flush=True)
    run(['/usr/bin/security','add-trusted-cert','-r','trustRoot','-p','codeSign',str(cert)])
    identities=run(['/usr/bin/security','find-identity','-v','-p','codesigning'])
    if fingerprint not in identities:raise RuntimeError('Certificate imported but not yet a valid signing identity. Complete the macOS trust dialog, then rerun setup.')
    state['status']='ready';config.write_text(json.dumps(state,indent=2)+'\n')
    print('Permanent local signing identity ready: '+fingerprint)
except Exception as error:
    print('Signing setup stopped: '+str(error),file=sys.stderr);sys.exit(1)
