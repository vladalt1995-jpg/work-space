#!/bin/zsh
set -eu
APP_ROOT="${0:A:h:h}"
NODE_BINARY="${NODE_BINARY:-$(command -v node || true)}"
if [[ -z "$NODE_BINARY" ]]; then
 NODE_BINARY="/Users/vladislavaltunin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
fi
[[ -x "$NODE_BINARY" ]] || { print 'Node.js is required for development tests.'; exit 1; }
npm_cmd="${NPM_BINARY:-}"
if [[ -z "$npm_cmd" ]]; then npm_cmd="$(command -v npm || true)"; fi
if [[ -z "$npm_cmd" && -n "$NODE_BINARY" && -x "${NODE_BINARY:h}/npm" ]]; then npm_cmd="${NODE_BINARY:h}/npm"; fi
if [[ -z "$npm_cmd" ]]; then print 'npm is required for React UI tests.'; exit 1; fi
(cd "$APP_ROOT/ui-react" && "$npm_cmd" test)
"$APP_ROOT/scripts/build.sh"
(cd "$APP_ROOT/ui-react" && "$npm_cmd" run test:bundle)
for test in archive schema glass_motion script_relay_model script_relay_sync business_models cloud_model cloud_sync people_model tasks_model documents_model chat_links portal_navigation whatsapp_navigation messenger_notifications grok_draft telegram_compose fot_months ops_model onec_grid verify_workspace react_csp; do
 "$NODE_BINARY" "$APP_ROOT/Tests/$test.cjs"
done
xcrun swiftc -swift-version 5 -O -parse-as-library -module-cache-path "$APP_ROOT/build/module-cache" \
 "$APP_ROOT/Sources/WorkspaceTyping.swift" "$APP_ROOT/Sources/CandidateCall.swift" "$APP_ROOT/Tests/WorkspaceTypingTests.swift" \
 -framework AppKit -framework WebKit -o "$APP_ROOT/build/workspace-typing-tests"
"$APP_ROOT/build/workspace-typing-tests" "$APP_ROOT"
xcrun swiftc -swift-version 5 -O -parse-as-library -module-cache-path "$APP_ROOT/build/module-cache" \
 "$APP_ROOT/Sources/WorkspaceSnapshot.swift" "$APP_ROOT/Sources/LocalReadAPI.swift" "$APP_ROOT/Tests/WorkspaceSnapshotTests.swift" \
 -framework Security -o "$APP_ROOT/build/workspace-snapshot-tests"
"$APP_ROOT/build/workspace-snapshot-tests"
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" \
 "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/DocumentStore.swift" "$APP_ROOT/Tests/DocumentStoreTests.swift" \
 -framework AppKit -framework Security -framework CryptoKit -framework ImageIO -o "$APP_ROOT/build/document-store-tests"
"$APP_ROOT/build/document-store-tests"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" \
 "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Tests/ChatLinksTests.swift" \
 -framework Security -framework CryptoKit -o "$APP_ROOT/build/chat-links-tests"
"$APP_ROOT/build/chat-links-tests" "$APP_ROOT/Tests/chat_links_cases.json"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/MessengerState.swift" "$APP_ROOT/Tests/MessengerStateTests.swift" -o "$APP_ROOT/build/messenger-state-tests"
"$APP_ROOT/build/messenger-state-tests"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/PerfJournal.swift" "$APP_ROOT/Tests/PerfJournalTests.swift" -o "$APP_ROOT/build/perf-journal-tests"
"$APP_ROOT/build/perf-journal-tests"

python3 "$APP_ROOT/Tests/notification_audio.py" "$APP_ROOT/build/Work Space.app/Contents/Resources"
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/NotificationAudio.swift" "$APP_ROOT/Tests/NotificationAudioTests.swift" -framework AppKit -framework UserNotifications -o "$APP_ROOT/build/notification-audio-tests"
"$APP_ROOT/build/notification-audio-tests" "$APP_ROOT/build/Work Space.app/Contents/Resources"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -parse-as-library "$APP_ROOT/Tests/TelegramUnreadTests.swift" -framework AppKit -framework WebKit -o "$APP_ROOT/build/telegram-unread-tests"
"$APP_ROOT/build/telegram-unread-tests" "$APP_ROOT"

python3 "$APP_ROOT/Tests/signing_policy.py"

python3 "$APP_ROOT/Tests/signing_identity.py"

"$APP_ROOT/build/telegram-unread-tests" "$APP_ROOT" Tests/max_unread.js

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Tests/CloudStoreTests.swift" -framework Security -framework CryptoKit -o "$APP_ROOT/build/cloud-store-tests"
"$APP_ROOT/build/cloud-store-tests"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -parse-as-library "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/MediaImporter.swift" "$APP_ROOT/Tests/MediaImporterTests.swift" -framework AppKit -framework Security -framework CryptoKit -framework ImageIO -o "$APP_ROOT/build/media-tests"
"$APP_ROOT/build/media-tests"
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -parse-as-library "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/MediaImporter.swift" "$APP_ROOT/Sources/FileStore.swift" "$APP_ROOT/Tests/WorkspaceUI.swift" -framework AppKit -framework WebKit -framework Security -framework CryptoKit -framework ImageIO -o "$APP_ROOT/build/workspace-ui-tests"
"$APP_ROOT/build/workspace-ui-tests" "$APP_ROOT"
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -parse-as-library "$APP_ROOT/Sources/UpdateCore.swift" "$APP_ROOT/Tests/UpdateRulesTests.swift" -framework Security -framework CryptoKit -o "$APP_ROOT/build/update-rules-tests"
python3 "$APP_ROOT/Tests/update_archives.py"
"$APP_ROOT/build/update-rules-tests" "$APP_ROOT/build/update-fixtures/safe.zip" "$APP_ROOT/build/update-fixtures/unsafe-traversal.zip" "$APP_ROOT/build/update-fixtures/unsafe-symlink.zip"
python3 "$APP_ROOT/Tests/update_install.py"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Tests/BusinessDataTests.swift" -framework Security -framework CryptoKit -o "$APP_ROOT/build/business-data-tests"
"$APP_ROOT/build/business-data-tests"

xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" -parse-as-library "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/MediaImporter.swift" "$APP_ROOT/Sources/FileStore.swift" "$APP_ROOT/Sources/FileDrag.swift" "$APP_ROOT/Sources/ScriptRelay.swift" "$APP_ROOT/Tests/FileRelayTests.swift" -framework AppKit -framework WebKit -framework CryptoKit -framework Security -framework ImageIO -o "$APP_ROOT/build/file-relay-tests"
"$APP_ROOT/build/file-relay-tests"

xcrun swiftc -O -parse-as-library "$APP_ROOT/Tests/MessengerInputTests.swift" -framework AppKit -framework WebKit -o "$APP_ROOT/build/messenger-input-tests"
"$APP_ROOT/build/messenger-input-tests" "$APP_ROOT/Resources/messenger-input.js"
xcrun swiftc -O -parse-as-library -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/PortalIdentity.swift" "$APP_ROOT/Sources/MessengerFileCore.swift" "$APP_ROOT/Tests/MessengerCapabilitiesTests.swift" -framework AppKit -framework WebKit -framework Security -framework CryptoKit -o "$APP_ROOT/build/messenger-capability-tests"
"$APP_ROOT/build/messenger-capability-tests"
xcrun swiftc -O -parse-as-library -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/CloudStore.swift" "$APP_ROOT/Sources/MessengerFileCore.swift" "$APP_ROOT/Tests/MessengerDownloadTests.swift" -framework AppKit -framework WebKit -framework Security -framework CryptoKit -o "$APP_ROOT/build/messenger-download-tests"
python3 "$APP_ROOT/Tests/max_download_server.py" >"$APP_ROOT/build/max-download-port" &
MAX_DOWNLOAD_PID=$!
trap 'kill "$MAX_DOWNLOAD_PID" 2>/dev/null || true' EXIT
for _ in {1..40}; do [[ -s "$APP_ROOT/build/max-download-port" ]] && break; sleep 0.25; done
"$APP_ROOT/build/messenger-download-tests" "$(tr -dc '0-9' < "$APP_ROOT/build/max-download-port")"
kill "$MAX_DOWNLOAD_PID" 2>/dev/null || true
wait "$MAX_DOWNLOAD_PID" 2>/dev/null || true
trap - EXIT
"$APP_ROOT/build/telegram-unread-tests" "$APP_ROOT" Tests/messenger_files.js
xcrun swiftc -swift-version 5 -O -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Sources/Vault.swift" "$APP_ROOT/Sources/GrokMCP.swift" "$APP_ROOT/Tests/GrokMCPTests.swift" -framework Security -framework CryptoKit -o "$APP_ROOT/build/grok-mcp-tests"
"$APP_ROOT/build/grok-mcp-tests"
xcrun swiftc -O -parse-as-library -module-cache-path "$APP_ROOT/build/module-cache" "$APP_ROOT/Tests/TelegramComposeTests.swift" -framework AppKit -framework WebKit -o "$APP_ROOT/build/telegram-compose-tests"
"$APP_ROOT/build/telegram-compose-tests" "$APP_ROOT/Resources/telegram-compose.js"
