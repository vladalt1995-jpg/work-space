# Design System Master File

> **LOGIC:** Для конкретного экрана сначала смотри `docs/design-system/pages/<экран>.md`. Если файл есть, его правила перекрывают этот master. Если нет, действует только этот файл. Каталога `pages/` пока нет: пилотный экран в этом шаге не делался.

**Проект:** Work Space
**Зафиксировано:** 2026-12-04
**Назначение:** внутренний рабочий стол рекрутинга (кандидаты, штат, задачи, ФОТ, проекты, документы, мессенджеры). Не лендинг.

## Краткое решение

Тёмная тёплая матовая поверхность, стекло только слоем, высокая плотность для таблиц и карточек, боковая навигация. Новые экраны читают `--ds-*` из `Resources/design-tokens.css`. Живые имена `--bg`, `--panel`, `--tx`, `--ac`, `--r` этим шагом не переназначаются.

## Откуда взяты правила

Skill: `.cursor/skills/ui-ux-pro-max` (локальная копия в рабочей папке, в git не входит). Скрипт: `scripts/search.py`. Сеть не использовалась, база skill — локальные CSV.

Запросы `--design-system` отработали, но агрегатор попал в лендинги, не в рабочий стол:

| Запрос | Что вернул агрегатор |
| --- | --- |
| internal dashboard recruiting workspace glassmorphism frosted warm surfaces high density dark theme tables cards sidebar | Pattern: Horizontal Scroll Journey. Style: Dark Mode (OLED). Цвета: `#0F172A` `#1E293B` `#22C55E` `#020617` `#F8FAFC`. Шрифт: Fira Code / Fira Sans. Anti-patterns: Light mode default, Slow rendering. |
| job board recruitment HR analytics dashboard | Pattern: AI Personalization Landing. Style: Exaggerated Minimalism. Цвета: `#0369A1` `#0EA5E9` `#22C55E` `#F0F9FF` `#0C4A6E`. Anti-patterns: Outdated forms, Hidden filters. |
| internal tool recruiting operations workspace dashboard dark glassmorphism | Снова Horizontal Scroll Journey и Dark Mode (OLED), те же slate-цвета. Anti-patterns агрегатора: Slow updates, No automation. Оболочкой не принят. |

Эти два прогона не приняты как оболочка приложения. Ниже — синтез доменных поисков того же skill и уже существующего `Resources/glass.css`. Контраст в браузере и в WKWebView на этом шаге не измерялся.

Доменные попадания, которые вошли в решение:

- **product**, запрос «internal dashboard recruiting workspace glassmorphism frosted»: первое совпадение — Smart Home/IoT Dashboard, стиль Glassmorphism + Dark Mode (OLED), дашборд Real-Time Monitoring, палитра «Dark + Status indicator colors». Рядом Analytics Dashboard (Data-Dense) и Financial Dashboard (OLED + Data-Dense). Job Board/Recruitment в этой выдаче не первый.
- **style**, «glassmorphism frosted dark warm dashboard»: первое — Glassmorphism. Параметры: blur 10–20px, вуаль `rgba(255,255,255,0.1–0.3)`, граница `rgba(255,255,255,0.2)`, переменные `--blur-amount: 15px`, `--glass-opacity: 0.15`. Производительность у skill: Good, не Excellent. Доступность: проверить контраст 4.5:1. Не применять на низком контрасте и там, где blur дорог.
- **style**, та же выдача, второе — Dark Mode (OLED): `#000000` / `#121212`, текст белый, мало свечения. Холодный OLED-фон не берём: бриф просит тёплые поверхности, и `glass.css` уже тёплый.
- **style**, Data-Dense Dashboard: сетка, KPI, таблицы, отступы 8–12px, боковой фильтр, `--grid-gap: 8px`, `--card-padding: 12px`, `--font-size-small: 12px`, `--table-row-height: 36px`, `--sidebar-width: 240px`, `--header-height: 56px`. Статусы: `#22C55E`, `#F59E0B`, `#EF4444`. Светлый холст `#F5F5F5` из этой строки не берём.
- **color**, «recruitment dashboard warm dark professional»: Job Board/Recruitment — светлый `#F0F9FF` и синий `#0369A1`. Это палитра доски вакансий, не внутренней тёмной оболочки. Financial / Smart Home дают холодный slate (`#020617`, `#0F172A`). В поверхности не копируются.
- **typography**: Dashboard Data — Fira Code + Fira Sans. Spatial Clear — Inter для стекла. Оба через Google Fonts. В приложении их нет: `prepare_resources.py` вырезает ссылки на fonts.googleapis.com, CSP ставит `font-src 'none'`. Пока шрифт системный. Цифры и коды — `ui-monospace`.
- **ux**: `prefers-reduced-motion`, не больше 1–2 анимаций на экран, ease-out на вход, контраст текста 4.5:1, видимый focus, не прятать действия только в hover, бесконечная анимация только у загрузки.
- **ux / layout**: шкала z-index 10, 20, 30, 50, без произвольных тысяч.
- **ux / responsive**: широкая таблица в горизонтальном скролле или карточках, не раздвигает страницу.
- **react stack**: списки длиннее 100 строк виртуализировать; ключ списка — стабильный id, не индекс.
- **ui-reasoning**, Job Board/Recruitment: обязательны поиск и фильтры; anti-pattern — устаревшие формы и спрятанные фильтры. Стиль строки (Flat + Minimalism) для стекла не берём.
- **ui-reasoning**, SaaS Dashboard / Analytics: anti-pattern — орнамент и медленный рендер; большой список — виртуализация.

Правила самого skill, которые остаются в силе: иконки SVG, не эмодзи; hover не сдвигает вёрстку scale-ом; курсор на кликабельном; переход 150–300ms; в светлой теме стекло не тоньше `bg-white/80`; приглушённый текст не светлее уровня slate-600; у интерактива есть focus.

## Стиль

Стекло — слой над тёплым холстом, не единственная заливка ячеек таблицы.

- Холст тёмный и тёплый: `#48403c`, глубина `#362b25`, тёплый свет `#d3bd9a` / `#e3bd87`. Это текущий фон `glass.css`, не палитра OLED из агрегатора.
- Декоративная вуаль: opacity 0.15 и blur 15px (середина диапазона skill 10–20px). Ниже нынешних 18–22px в `glass.css`, чтобы новые слои не добавляли blur.
- Карточка, таблица, поле и диалог с текстом: поверхность около 0.72 в тёмной теме (`#292827b8`, как `--panel` в `glass.css`) и не ниже 0.8 в светлой. Skill прямо запрещает белую вуаль 10% на карточке со текстом.
- Вложенное стекло не блюрит повторно. В `glass.css` у `.card .card` blur уже снят.
- Граница: `rgba(255,255,255,0.2)` в тёмной теме. В светлой — тёмная, не `border-white/10`.
- Акцент действий остаётся текущим `#8cbdfd` / светлый `#527eaf` и палитры graphite, indigo, emerald, amber из `glass.css`. Электрический `#0080FF` и неоновый фиолетовый `#8B00FF` из строки Glassmorphism не подменяют кнопки и не становятся градиентом.
- Статусы данных: зелёный `#22C55E`, янтарь `#F59E0B`, красный `#EF4444`. Цвет не единственный признак статуса.
- Тени ближе к Soft UI Evolution: мягкий ближний слой `0 2px 4px`, без неоморфной «выдавленности». Длительность этой строки — 200–300ms, у нас верхняя граница 280ms.

## Liquid Glass

Запрос «liquid glass glassmorphism frosted macos warm dark» вернул Glassmorphism первым и Liquid Glass вторым. Из Liquid Glass берётся только материал macOS: полупрозрачная приподнятая карточка, один `backdrop-filter: blur` и лёгкий saturate. В текущем `glass.css` saturate уже `1.1` — это и есть `--ds-saturate`.

Не берётся то, что сама строка Liquid Glass помечает как дорогую и неподходящую для сложных данных: радужный iridescent, chromatic aberration, `hue-rotate`, `blend-mode: screen`, морфинг 400–600ms, динамический blur. Производительность строки: Moderate–Poor. Колонка «не использовать»: performance-limited, critical accessibility, complex data. Рабочий стол кандидатов, штата, задач, ФОТ и документов — как раз плотные данные.

Blur есть у сайдбара, верхней карточки и диалога. Таблица, чип, поле и вложенная карточка читают `--ds-blur-content: 0px`.

## Компоненты

Оболочка: сайдбар и основная колонка. Новая ширина сайдбара 240px, живой сайдбар 208px не трогается. Основная колонка не шире 1560px, как `main` в `desktop.css`.

- **Таблица.** Строка 36px, числа с `font-variant-numeric: tabular-nums` (`--ds-numeric`). Шапка липкая внутри своей прокрутки. Широкая таблица не раздвигает страницу.
- **Карточка KPI.** Отступ 12px, значение 22px, подпись 12px. Одно число и короткая подпись, без декоративного счётчика на каждой карточке.
- **Чип статуса.** Высота 22px, горизонтальный отступ 8px, радиус pill. Заливка — слабая альфа статуса (`--ds-success-bg` и соседние). Рядом со цветом всегда слово статуса. Контраст чипа на стекле не измерялся.
- **Форма.** Высота контрола 32px. У поля есть связанный label, placeholder его не заменяет. После отправки видно состояние загрузки, затем успех или ошибка. Источник: ux-поиск form/dialog/focus.
- **Диалог.** Плотная поверхность `--ds-surface-solid`, один blur, радиус 16px, отступ 16px, слой `--ds-z-dialog`. Подложка `--ds-backdrop`. Открытие не длиннее `--ds-duration-slow`.
- **Focus.** Кольцо `--ds-focus` толщиной `--ds-focus-width` (2px). Не снимать outline без замены.

## Типографика

- Имена и обычный текст: `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (`--ds-font-ui`).
- Суммы ФОТ, табельные числа и коды: `ui-monospace` плюс `--ds-numeric: tabular-nums`, чтобы разряды не прыгали.
- Размеры плотности: 12px вспомогательный, 13px основной (как `body` сейчас), 16px заголовок секции.
- Межстрочный 1.45.
- Fira Sans, Fira Code и Inter записать как рекомендацию skill. Подключать удалённо нельзя. Локальная упаковка шрифта — отдельное решение, в этот шаг не входит.

## Плотность, таблицы, карточки, сайдбар

- Шаг 4 / 8 / 12 / 16 / 24 / 32. Сетка и зазор карточек 8px. Внутренний отступ новой карточки 12px.
- Строка таблицы 36px, шапка липкая внутри своей области прокрутки.
- Сайдбар новых экранов: 240px по строке Data-Dense. Живой `.side` сейчас 208px в `glass.css`. Этот шаг ширину не меняет.
- Высота шапки в токене 56px. Нативный chrome вне WebKit и этим токеном не управляется.
- Карточка: радиус 16px для новых блоков. Токен 22px оставлен, потому что текущие стеклянные карточки уже 22px; старые селекторы его не читают.
- Контролы: радиус 8–12px, высота около 32px, как компактные контролы настроек.
- Таблица на узкой ширине скроллится внутри `.wrap`, страница не получает горизонтальный скролл.

## Движение и доступность

- Вход 150–200ms, редкий крупный переход до 280ms, кривая `cubic-bezier(0.2, 0.8, 0.2, 1)` — та же, что у диалогов и `--ws-ease`.
- `prefers-reduced-motion: reduce` и `html[data-motion="none"]` обнуляют только `--ds-duration-*`. Существующие `animation` / `transition` не трогаются.
- Новые анимации — через текущий Motion (`Resources/motion.js`, `glass-motion.js`). Motion One допустим точечно. GSAP-пресеты не по умолчанию.
- Focus видимый. Для тёмного стекла уже есть контур `#a7cbff` в `glass.css`; токен `--ds-focus` повторяет его.
- Кликабельное получает cursor и реакцию цветом или границей, без scale, который сдвигает строку таблицы.
- На одном экране анимируются один-два смысловых элемента, не каждая строка.

## Чего этот файл не делает

- Не перекрашивает текущие экраны и не меняет `Resources/workspace.html`.
- Не утверждает измеренный контраст, пройденный WCAG или прогнанные тесты. Пометки WCAG в CSV skill — их оценка строк стиля, не результат проверки Work Space.
- Не выбирает пилотный экран. Следующий экран, когда его назовут, получает override в `pages/`.

См. также `docs/design-system/tokens.md` и `docs/design-system/anti-patterns.md`.
