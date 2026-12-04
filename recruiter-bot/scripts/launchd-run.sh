#!/bin/bash
# Запуск Telegram-бота рекрутеров из LaunchAgent ru.vimart.recruiter-bot.
# Ждёт Work Space (процесс WorkPlatform и локальный API), затем запускает бота одним процессом.
BOT_DIR="/Users/vladislavaltunin/.codex/.chatgpt-projects/g-p-6ae62a10be4c8191bdcfa66bb8784f81/migration/Work-Space-migration/app-v1/recruiter-bot"
NODE="/Applications/Cursor.app/Contents/Resources/app/resources/helpers/node"
SUPPORT="$HOME/Library/Application Support/Work Space 1.0"
cd "$BOT_DIR" || exit 1
ts() { date '+%Y-%m-%d %H:%M:%S'; }
port() { local p; p=$(cat "$SUPPORT/recruiter-local.port" 2>/dev/null | tr -d '[:space:]'); echo "${p:-8791}"; }
echo "$(ts) wrapper: waiting for Work Space (WorkPlatform + API)"
waited=0
until /usr/bin/pgrep -x WorkPlatform >/dev/null && /usr/bin/nc -z 127.0.0.1 "$(port)" >/dev/null 2>&1; do
  sleep 10; waited=$((waited + 10))
  # Если приложение так и не открыли за 10 минут — всё равно стартуем: посты копятся в очереди на диске
  # и разберутся, когда Work Space откроют (Telegram хранит необработанные посты только 24 часа).
  if [ $waited -ge 600 ]; then echo "$(ts) wrapper: Work Space not running after 10 min, starting bot anyway (queue mode)"; break; fi
done
echo "$(ts) wrapper: starting bot"
exec "$NODE" --import "file://$BOT_DIR/node_modules/tsx/dist/loader.mjs" src/index.ts
