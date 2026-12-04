import importlib.util, json, subprocess, tempfile, unittest.mock
from pathlib import Path
module_path=Path(__file__).resolve().parents[1]/'scripts/sign_app.py'
spec=importlib.util.spec_from_file_location('sign_app',module_path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
with tempfile.TemporaryDirectory() as folder:
    config=Path(folder)/'signing.json';fingerprint='A1'*20
    def fails():
        try:module.identity(config)
        except (RuntimeError,json.JSONDecodeError):return
        raise AssertionError('Unsafe identity accepted')
    fails()
    for value in ['', '-', 'any certificate', 'A'*39, 'A'*41]:
        config.write_text(json.dumps({'sha1':value}));fails()
    config.write_text(json.dumps({'sha1':fingerprint}))
    with unittest.mock.patch.object(subprocess,'check_output',return_value='0 valid identities found'):
        fails()
    with unittest.mock.patch.object(subprocess,'check_output',return_value='1) '+fingerprint+' "Work Space Local Signing"'):
        assert module.identity(config)==fingerprint
print('PASS: missing/malformed/unavailable signing identities stop the build; pinned available identity accepted; no ad-hoc fallback')
