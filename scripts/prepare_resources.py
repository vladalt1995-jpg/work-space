#!/usr/bin/env python3
"""Derive a local workspace from the read-only reference; no private data is bundled."""
from pathlib import Path
import re
import hashlib
import base64

root = Path(__file__).resolve().parents[2]
app = Path(__file__).resolve().parents[1]
s = (root / 'sources/work-platform-v1.7.html').read_text()
s = s.replace('<html lang="ru">', '<html lang="ru" spellcheck="false" autocorrect="off" autocapitalize="off">', 1)
s = re.sub(r'<link[^>]+https://fonts\.[^>]+>', '', s)
s = re.sub(r'<noscript>.*?</noscript>', '', s, flags=re.S)
s = s.replace('Work Platform 1.7', 'Work Space').replace('Work Platform', 'Work Space')
logo = (app/'Resources/brand.svg').read_text().strip()
s = re.sub(r'(<span class="logo">).*?(</span>)', lambda m: m[1]+logo+m[2], s, count=1, flags=re.S)
# Escape legacy display fields; scripts are separately protected by exact content hashes.
for field in ['c.citizen', 'c.contract', 'c.status']:
    s = s.replace('${'+field+'}</', '${esc('+field+')}</')
s = s.replace('const uid = () => Math.random().toString(36).slice(2, 9);', 'const uid = () => crypto.randomUUID();')
# Identifiers are visible by default in both existing and new record forms.
s = s.replace('<input class="mask" ${attrs}', '<input ${attrs}')
s = s.replace('<button type="button" class="g s" data-eye>Показать</button>', '')
# Legacy drop/paste must use the same transactional native image pipeline as selection.
s = s.replace('const ids = await addPhotos(f); s.photos = [...new Set([...(s.photos || []), ...ids])]; save(); openScript(s.id);', 'try { await importLibraryPhotos(f, s.id); } catch(error) { alert(error.message || String(error)); }')

# Password failures must be visible and must not leave an unhandled async click rejection.
s = s.replace('if (b && acts[b.id]) { if (await acts[b.id]() !== false) openSettings(); return; }', 'if (b && acts[b.id]) { try { if (await acts[b.id]() !== false) openSettings(); } catch(error) { alert(error.message || String(error)); } return; }')
# Only preferences may use localStorage; native adapter replaces every personal-data write.
s = s.replace('  setInterval(syncCheck, 4000);', '  /* Native vault owns writes; no polling timer. */')
s = s.replace('setInterval(() => { if (LOCK.on', 'setInterval(() => { window.nativeClockTick?.(); if (LOCK.on')
# New choices never rewrite historical candidate records.
s = s.replace('const FLOW = ["В работе", "Недозвон", "Сбор документов", "Заселение", "Вышел на смену"];', 'const FLOW = ["В работе", "Взять в работу", "Сбор документов", "Заселение", "Стажировка", "Вышел на смену"];')
s = s.replace('const STAGES = [...FLOW, LOST, REFUSED];', 'const STAGES = [...FLOW, "Недозвон", REFUSED];')
s = s.replace('const STC = {', 'const STC = {"Взять в работу":"var(--s-docs)","Стажировка":"var(--s-docs)",')
s = s.replace('const stOpts = cur => opts(STAGES, cur);', 'const stOpts = cur => opts(cur === LOST ? [...STAGES,LOST] : STAGES, cur);')
s = s.replace('if (!s.contract) s.contract = "Нет";', 'if (!s.contract) s.contract = "Не указано";')
s = s.replace('opts(["Есть", "Нет"], s.contract)', 'opts(["Не указано", "Есть", "Нет"], s.contract)')
s = s.replace('${step(LOST, -1)}', '${step("Недозвон", -1)}')
s = s.replace('data-col="${s}"', '${s===LOST?"":`data-col="${s}"`}')
s = s.replace('<span>${s}</span><b>${all.length}', '<span>${s}${s===LOST?" (история)":""}</span><b>${all.length}')

s = s.replace('data-act="lost"', 'data-act="unanswered"').replace('>Не дошёл</button>', '>Недозвон</button>')
s = s.replace('else if (a === "lost") { c.planExit = ""; setStatus(c, LOST); }', 'else if (a === "unanswered") { setStatus(c, "Недозвон"); }')
s = s.replace('for (const s of STAGES) by[s] = []', 'for (const s of [...STAGES,LOST]) by[s] = []')
s = s.replace('return `<div class="board">${STAGES.map(s => {', 'return `<div class="board">${(list.some(c=>c.status===LOST)?[...STAGES,LOST]:STAGES).map(s => {')
s = s.replace('${STAGES.map(s => `<button class="fc', '${(pool.some(c=>c.status===LOST)?[...STAGES,LOST]:STAGES).map(s => `<button class="fc')
# Parameterize only the numeric visual effect, leaving business timers untouched.
s = s.replace('function countUp(root) {', 'function countUp(root, duration = 800) {')
s = s.replace('(t - t0) / 800', '(t - t0) / duration')
# Dynamic chart delays live inside HTML templates, rather than the stylesheet.
s = re.sub(r'animation-delay:\$\{([^}]+)\}ms', r'animation-delay:calc(${\1}ms * var(--motion-scale, 1))', s)
s = s.replace('r.classList.remove("palx"), 450)', 'r.classList.remove("palx"), Motion.durationFor(450))')

# Explicit manual archive never changes candidate outcome or employment status.
s = s.replace('const isOpen = c => !FINAL.includes(c.status);', 'const isOpen = c => c.desktopArchive?.archived !== true && !FINAL.includes(c.status);')
s = s.replace('const isArch = c => { const d = archDays();', 'const isArch = c => { if(c.desktopArchive?.archived===true||c.status==="Отказ")return true; const d = archDays();')
s = s.replace('const l = lastTouch(c); return !!l', 'const l = [lastTouch(c), c.desktopArchive?.archived===false ? (c.desktopArchive.at||"").slice(0,10) : ""].sort().pop(); return !!l')
s = s.replace('const base = S.staff.filter(s => !fSt.proj || s.project === fSt.proj);', 'const archiveCount=S.staff.filter(s=>s.desktopArchive?.archived===true&&(!fSt.proj||s.project===fSt.proj)).length; const base = S.staff.filter(s => (!fSt.proj || s.project === fSt.proj) && (fSt.stat==="Архив" ? s.desktopArchive?.archived===true : s.desktopArchive?.archived!==true));')
s = s.replace('fSt.stat === "Все" || s.status === fSt.stat', 'fSt.stat === "Все" || fSt.stat === "Архив" || s.status === fSt.stat')
s = s.replace('["Работает", "Уволен", "Все"].map', '["Работает", "Уволен", "Все", "Архив"].map')
s = s.replace('x === "Все" ? pool.length : pool.filter', 'x === "Архив" ? archiveCount : x === "Все" ? pool.length : pool.filter')
s = s.replace('s.status === SS[0]', 's.status === SS[0] && s.desktopArchive?.archived!==true')

s = s.replace('init();\n</script>', (app/'Resources/schema.js').read_text()+'\n'+(app/'Resources/people.js').read_text()+'\n'+(app/'Resources/tasks.js').read_text()+'\n'+(app/'Resources/business-models.js').read_text()+'\n'+(app/'Resources/fot-months.js').read_text()+'\n'+(app/'Resources/ops-model.js').read_text()+'\n'+(app/'Resources/onec-grid.js').read_text()+'\n'+(app/'Resources/native.js').read_text()+'\n'+(app/'Resources/workflows.js').read_text()+'\n'+(app/'Resources/documents.js').read_text()+'\n'+(app/'Resources/chats.js').read_text()+'\n'+(app/'Resources/media-import.js').read_text()+'\n'+(app/'Resources/script-relay-model.js').read_text()+'\n'+(app/'Resources/cloud-model.js').read_text()+'\n'+(app/'Resources/business-ui.js').read_text()+'\n'+(app/'Resources/cloud-ui.js').read_text()+'\n'+(app/'Resources/update-ui.js').read_text()+'\n'+(app/'Resources/motion.js').read_text()+'\n'+(app/'Resources/perf-journal.js').read_text()+'\n'+(app/'Resources/glass-ui.js').read_text()+'\n'+(app/'Resources/glass-transitions.js').read_text()+'\n'+(app/'Resources/glass-motion.js').read_text()+'\n'+(app/'Resources/files.js').read_text()+'\n'+(app/'Resources/script-relay-ui.js').read_text()+'\n'+(app/'Resources/archive.js').read_text()+'\n'+(app/'Resources/recruiter-intake.js').read_text()+'\n'+(app/'Resources/grok-draft.js').read_text()+'\n'+(app/'Resources/stripe-shell.js').read_text()+'\n'+(app/'Resources/candidates-bridge.js').read_text()+'\n'+(app/'Resources/today-bridge.js').read_text()+'\n'+(app/'Resources/fot-bridge.js').read_text()+'\n'+(app/'Resources/tasks-bridge.js').read_text()+'\n'+(app/'Resources/staff-bridge.js').read_text()+'\n'+(app/'Resources/sheets-bridge.js').read_text()+'\n'+(app/'Resources/scripts-bridge.js').read_text()+'\n'+(app/'Resources/stats-bridge.js').read_text()+'\n'+(app/'Resources/settings-bridge.js').read_text()+'\n'+(app/'Resources/leads-bridge.js').read_text()+'\ninit();\n</script>')
assert s.count('Native adapter:') == 1
# Classic screens keep desktop.css and glass.css. The stripe islands use --ws-* from the React bundle.
css = (app/'Resources/desktop.css').read_text()+'\n'+(app/'Resources/glass.css').read_text()
s = s.replace('</style>', css+'\n</style>', 1)
# Scale every literal CSS animation/transition duration AND delay, including legacy
# charts and pseudo-elements. Variable-controlled clocks are already scaled in JS.
def scale_motion_css(match):
    # The undo countdown communicates a real ten-second deadline, not an effect.
    if 'utk 10s' in match[2]: return match[0]
    value = re.sub(r'(?<![\w-])(\d*\.?\d+)(ms|s)\b', r'calc(\1\2 * var(--motion-scale, 1))', match[2])
    return match[1] + value
s = re.sub(r'(<style>)(.*?)(</style>)', lambda style: style[1] + re.sub(
    r'((?<![\w-])(?:animation|transition)(?:-duration|-delay)?\s*:)([^;{}]+)', scale_motion_css, style[2]) + style[3], s, flags=re.S)

# React island: one classic IIFE, hashed like the other inline scripts. CSS is scoped and added after motion scaling.
react_js = app/'Resources/react/workspace-react.js'
react_css = app/'Resources/react/workspace-react.css'
if not react_js.is_file():
    raise SystemExit('React bundle is missing. Run npm run build in ui-react before prepare_resources.py.')
bundle = react_js.read_text()
# `<script` inside a JS string does not end the HTML script. A raw `</script` would.
if re.search(r'</script', bundle, re.I):
    raise SystemExit('React bundle contains a closing script tag and cannot be inlined.')
marker = 'init();\n</script>'
if s.count(marker) != 1:
    raise SystemExit('Expected exactly one legacy init() script terminator before inlining React.')
s = s.replace(marker, marker+'\n<script>\n'+bundle.strip()+'\n</script>', 1)
if react_css.is_file():
    island_css = re.sub(r'/\*\$vite\$:[^*]*\*/', '', react_css.read_text())
    if island_css.strip():
        if re.search(r'</style', island_css, re.I) or '@keyframes' in island_css:
            raise SystemExit('React CSS must stay scoped and must not add keyframes or close the style block.')
        s = s.replace('</style>', island_css.rstrip()+'\n</style>', 1)

hashes = ["'sha256-"+base64.b64encode(hashlib.sha256(m.group(1).encode()).digest()).decode()+"'" for m in re.finditer(r'<script>(.*?)</script>', s, re.S)]
csp = "default-src 'none'; script-src "+' '.join(hashes)+"; style-src 'unsafe-inline'; img-src data: blob:; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="'+csp+'">', 1)
(app/'Resources/workspace.html').write_text(s)
# Bundle contains code only, never the private JSON snapshot.
print('Prepared offline workspace; reference features retained.')
