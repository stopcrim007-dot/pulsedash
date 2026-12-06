# PulseNode (pulsedash)

Дашборд мониторинга LLM-инференса и AI-агентов: KPI-метрики (TTFT p50,
GPU Load, Active Sessions), живой журнал действий агентов и command-палитра.
Все телеметрические данные сейчас — **симуляция** (детерминированный
random-walk по окружению Production/Staging/Local + live-jitter).

## Стек

React 19 · Vite 8 · Tailwind 4 (`@theme`-токены в `src/index.css`) · motion
(анимации, `useReducedMotion`). Без роутера и стейт-менеджера — состояние
локальное, Single screen.

## Запуск

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build в dist/
npm test           # vitest run (jsdom)
```

## Архитектура данных

UI не знает источник чисел: хук `useLiveMetrics` потребляет **TelemetrySource**
(контракт в `src/data/telemetrySource.js`):

- `seed(envId)` — начальный снимок метрик для первой отрисовки;
- `start(envId, {onSeries, onLogs}) -> stop` — подписка на события окружения;
- `refresh()` — принудительная регенерация (кнопка Refresh / ⌘K).

Мок-адаптер `createMockTelemetrySource()` живёт там же. Реальный адаптер
(SSE/WebSocket/poll к метрикам инференс-стенда) подключается заменой источника
в `useLiveMetrics(envId, source)` без правок хука и компонентов.

## Команды

Единый список `src/commands.jsx` используют dock-панель (`CommandBar`) и
command-палитра (`CommandPalette`, открывается по ⌘K / Ctrl+K или клику по
hint-кнопке в dock): фильтр по подстроке, навигация ↑↓, Enter — выполнить,
Esc — закрыть. Деструктивные действия (Purge Cache) подтверждаются вторым
нажатием (confirm-window через toast), как и в dock-панели.

## Тесты

`tests/` — vitest + jsdom + @testing-library/react:

- `commands.test.js` — чистая фильтрация команд;
- `useLiveMetrics.test.jsx` — контракт TelemetrySource (seed/start/stop/refresh,
  лимит логов 14) на фейковом источнике с ручными эмиссиями;
- `CommandPalette.test.jsx` — фильтр, клавиши (Enter/стрелки/Esc), пустая выдача.