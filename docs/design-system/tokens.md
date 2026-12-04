# Токены Work Space

Источник значений: `Resources/design-tokens.css`. Имена только `--ds-*`. Пока ни один экран их не читает, поэтому текущая вёрстка не меняется. В WebView они попадут при следующем запуске `scripts/prepare_resources.py`: файл подставляется перед `desktop.css` и `glass.css`. Этот шаг `workspace.html` не пересобирал.

Тёмные значения ниже — состояние без `data-pal="light"`. Светлые переопределяются на `:root[data-pal="light"]`.

## Цвет

| Токен | Тёмная тема | Светлая тема | Откуда |
| --- | --- | --- | --- |
| `--ds-canvas` | `#48403c` | `#e4dfd4` | Фон `body` и светлый `body::before` в `glass.css` |
| `--ds-canvas-deep` | `#362b25` | `#e4dfd4` | Тёплый низ градиента `glass.css` |
| `--ds-warm` | `#d3bd9a` | `#d3bd9a` | Тёплый стоп градиента |
| `--ds-warm-soft` | `#e3bd87` | `#e3bd87` | Тёплое свечение градиента |
| `--ds-surface` | `#292827b8` | `#f7f4edeb` | `--panel` стекла, альфа около 0.72 / 0.92 |
| `--ds-surface-solid` | `#34312ff7` | `#f1eee8fa` | Фон диалога в `glass.css` |
| `--ds-sidebar` | `#282728a1` | `#f6f3e9e6` | `--side` стекла |
| `--ds-raised` | `#ffffff0c` | `#fffc` | `--raise` |
| `--ds-hover` | `#ffffff16` | `#fff9` | `--hover` |
| `--ds-text` | `#fffaf3` | `#252c36` | `--tx` стекла |
| `--ds-text-secondary` | `#e7e0d6` | `#48515d` | `--tx2` |
| `--ds-text-muted` | `#c6bfb5` | `#64717e` | `--mu` |
| `--ds-line` | `#ffffff21` | `#565d6b25` | `--line` |
| `--ds-line-strong` | `#ffffff2c` | `#565d6b38` | `--line2` |
| `--ds-accent` | `#8cbdfd` | `#527eaf` | Текущий акцент стекла, не `#0080FF` и не `#0369A1` |
| `--ds-accent-soft` | `#8cbdfd25` | `#527eaf25` | Мягкая заливка акцента |
| `--ds-on-accent` | `#17283f` | `#fff` | Текст на акцентной кнопке |
| `--ds-success` | `#22c55e` | `#22c55e` | Data-Dense / оба прогона `--design-system` |
| `--ds-warning` | `#f59e0b` | `#f59e0b` | Data-Dense Dashboard |
| `--ds-danger` | `#ef4444` | `#ef4444` | Data-Dense Dashboard |
| `--ds-focus` | `#a7cbff` | `#527eaf` | Контур focus в `glass.css`; в светлой теме — акцент |

Палитры `data-pal` меняют только акцент `--ds-*`, как в `glass.css`: graphite `#8cbdfd`, indigo `#b3a7eb`, emerald `#92d8b1`, amber `#e6c38b`.

Холодные цвета агрегатора в токены поверхностей не записаны: OLED `#020617` / `#0F172A` / `#F8FAFC` и рекрутинговый светлый `#F0F9FF` / `#0369A1` / `#0C4A6E`. Они противоречат тёплому стеклу. Зелёный `#22C55E` оставлен как статус, не как заливка кнопок.

## Стекло

| Токен | Значение | Откуда |
| --- | --- | --- |
| `--ds-blur` | `15px` | Glassmorphism, диапазон 10–20px. Только сайдбар, верхняя карточка, диалог |
| `--ds-blur-content` | `0px` | Таблица, чип, поле, вложенная карточка. Liquid Glass dynamic blur не используется |
| `--ds-saturate` | `1.1` | Уже стоит в `glass.css` (`saturate(1.1)`). Не радужный hue-rotate |
| `--ds-glass-opacity` | `0.15`, в светлой теме `0.8` | Декоративная вуаль skill; в светлой теме порог «не тоньше 80%» |
| `--ds-glass-opacity-surface` | `0.72`, в светлой теме `0.92` | Читаемая карточка. Вуаль 0.15 для текста таблиц не используется |
| `--ds-border-color` | `rgba(255,255,255,0.2)`, в светлой `rgba(86,93,107,0.22)` | Граница Glassmorphism; в светлой теме граница видимая |
| `--ds-shadow` | `0 12px 28px #17110c17` | Тень карточки `glass.css`. Светлая: `0 8px 22px #00000008` |
| `--ds-shadow-soft` | `0 2px 4px #17110c2e` | Ближняя тень Soft UI Evolution. Светлая: `0 2px 4px #00000014` |
| `--ds-backdrop` | `#11131873` | Подложка диалога из `glass.css`. Светлая: `#0a11235c` из `desktop.css` |
| `--ds-highlight` | `inset 0 1px #ffffff14` | Верхний блик стекла |

## Шрифт и плотность

| Токен | Значение | Откуда |
| --- | --- | --- |
| `--ds-font-ui` | системный sans | CSP `font-src 'none'`. Fira / Inter не загружаются |
| `--ds-font-data` | системный monospace | Роль Fira Code без удалённого шрифта. Имена остаются на `--ds-font-ui` |
| `--ds-numeric` | `tabular-nums` | Суммы и числа в таблицах и KPI не прыгают по ширине |
| `--ds-font-size-sm` | `12px` | Data-Dense `--font-size-small` |
| `--ds-font-size-md` | `13px` | Текущий `body` |
| `--ds-font-size-lg` | `16px` | Заголовок секции |
| `--ds-leading` | `1.45` | Плотное чтение |
| `--ds-space-1` … `--ds-space-6` | 4, 8, 12, 16, 24, 32px | Шкала 8px, тот же шаг, что у `--ws-space-*` |
| `--ds-gap` | `8px` | Data-Dense `--grid-gap` |
| `--ds-card-padding` | `12px` | Data-Dense `--card-padding` |
| `--ds-table-row-height` | `36px` | Data-Dense |
| `--ds-sidebar-width` | `240px` | Data-Dense. Живой сайдбар 208px не меняется |
| `--ds-header-height` | `56px` | Data-Dense. Нативный chrome не затрагивается |
| `--ds-radius-sm` | `8px` | Компактные контролы |
| `--ds-radius-md` | `12px` | Поля и кнопки |
| `--ds-radius-lg` | `16px` | Новая карточка |
| `--ds-radius-xl` | `22px` | Совпадает с текущим `--r` стекла, селекторы не переведены |

## Движение и слои

| Токен | Значение |
| --- | --- |
| `--ds-duration-fast` | `150ms` |
| `--ds-duration` | `200ms` |
| `--ds-duration-slow` | `280ms` |
| `--ds-ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| `--ds-z-sticky` | `10` |
| `--ds-z-overlay` | `20` |
| `--ds-z-dialog` | `30` |
| `--ds-z-toast` | `50` |

При `prefers-reduced-motion: reduce` и при `html[data-motion="none"]` три длительности становятся `0ms`. Шкала z-index взята из правила skill «10, 20, 30, 50». Существующий `#file-progress` с `z-index: 1000` не переписывался.

## Чипы, KPI, формы, диалоги

| Токен | Значение | Откуда |
| --- | --- | --- |
| `--ds-success-bg` | `#22c55e24`, в светлой `#22c55e22` | Заливка чипа. Контраст не измерялся |
| `--ds-warning-bg` | `#f59e0b24`, в светлой `#f59e0b22` | То же |
| `--ds-danger-bg` | `#ef444424`, в светлой `#ef444422` | То же |
| `--ds-neutral-bg` | `#ffffff14`, в светлой `#252c3610` | Нейтральный чип |
| `--ds-focus-width` | `2px` | Soft UI Evolution: outline 2–3px |
| `--ds-main-max` | `1560px` | Текущий `main` в `desktop.css` |
| `--ds-control-height` | `32px` | Плотное поле |
| `--ds-chip-height` | `22px` | Чип статуса |
| `--ds-chip-pad-x` | `8px` | |
| `--ds-chip-radius` | `999px` | Pill |
| `--ds-chip-font` | `11px` | |
| `--ds-kpi-value-size` | `22px` | Короче декоративных 29px в `glass.css` |
| `--ds-dialog-radius` | `16px` | Плотный диалог, не скругление 25px живого стекла |
| `--ds-dialog-pad` | `16px` | |

Переменные Liquid Glass `--chromatic-aberration`, `--iridescent` и `--morph-duration: 400-600ms` в файл не записывались: для плотного стола они отклонены.
