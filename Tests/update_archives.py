from pathlib import Path
import zipfile
root=Path(__file__).resolve().parents[1]/'build/update-fixtures';root.mkdir(exist_ok=True)
for name,path,mode in [('safe','release/file.txt',0o100644),('unsafe-traversal','../outside',0o100644),('unsafe-symlink','release/link',0o120777)]:
 with zipfile.ZipFile(root/(name+'.zip'),'w') as z:
  entry=zipfile.ZipInfo(path);entry.create_system=3;entry.external_attr=mode<<16;z.writestr(entry,'test')
