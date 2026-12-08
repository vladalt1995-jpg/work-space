#!/usr/bin/env python3
"""Stage only public release artifacts; never read the user's workspace or credentials."""
import hashlib,json,plistlib,shutil,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
info=plistlib.loads((root/'build/Work Space.app/Contents/Info.plist').read_bytes())
version=info['CFBundleShortVersionString'];filename=f'Work-Space-{version}-mac-arm64.zip';archive=root/'build'/filename
if not archive.exists():raise SystemExit('Package the release first.')
public=root/'Hosting/public';updates=public/'updates';updates.mkdir(parents=True,exist_ok=True)
shutil.copyfile(archive,updates/filename)
payload={'version':version,'build':int(info['CFBundleVersion']),'minOS':'14.0','schema':1,'bundleID':info['CFBundleIdentifier'],'url':'https://work-space-c0455.web.app/updates/'+filename,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'bytes':archive.stat().st_size,'notes':'Work Space 1.9.5: Новый интерфейс в стиле Stripe Dashboard: в «Настройках» можно выбрать новый или классический вид и светлую или тёмную тему, выбор сохраняется после перезапуска. Окна переключаются с клавиатуры: ⌘1 — Work Space, ⌘2 — Telegram, ⌘3 — MAX, ⌘4 — WhatsApp. В карточке нового интерфейса есть кнопка «Отвязать» у чата. Экраны «Сегодня», «Задачи», «Статистика» и «Лидогенерация» обновляются без перерисовки. Добавлен журнал производительности без личных данных: «Данные → Показать журнал производительности», выключатель в «Настройках». База, ФОТ, входы в мессенджеры и настройки не затронуты.'}
temp=root/'build/release-payload.json';temp.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')))
subprocess.run([str(root/'build/update-signer'),'sign',str(temp),str(updates/'stable.json')],check=True)
installer=root/'build'/f'Work-Space-{version}-mac-arm64-Installer.pkg'
installer_link=''
if installer.exists():
 shutil.copyfile(installer,updates/installer.name)
 installer_link='<p><a href="updates/'+installer.name+'">Установщик PKG '+version+'</a> — установка в папку Программы пользователя. Установщик пока без Developer ID Installer и нотарификации Apple.</p>'
(public/'index.html').write_text('<!doctype html><html lang="ru"><meta charset="utf-8"><title>Work Space — обновления</title><body><h1>Work Space</h1><p>Официальный канал обновлений приложения для двух рабочих Mac. Рабочие данные здесь не размещаются.</p><a href="updates/'+filename+'">Скачать '+version+'</a>'+installer_link+'</body></html>')
print('Staged signed Firebase Hosting channel:',public)
