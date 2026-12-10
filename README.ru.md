# PulseNode

[English](README.md) | **Русский**

> **Операционный дашборд телеметрии для AI-агентов и LLM-нод**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![React + Vite](https://img.shields.io/badge/React_19-Vite_8-61DAFB?logo=react&logoColor=white)](https://vite.dev)
[![Vitest](https://img.shields.io/badge/tests-14_passing-729B1B?logo=vitest&logoColor=white)](tests/)
![JS ESM](https://img.shields.io/badge/JS-ESM-3776AB?logo=javascript&logoColor=white)
[![Live Demo](https://img.shields.io/badge/Live_Demo-online-brightgreen?logo=github&logoColor=white)](https://stopcrim007-dot.github.io/pulsedash/)

PulseNode — одноэкранный операционный дашборд, который показывает, что прямо
сейчас делает ваш парк LLM-инференса и AI-агенты: time-to-first-token, загрузка
GPU, активные сессии и живой журнал действий агентов — в спокойном UI «приборной
панели» с командной палитрой.

🔗 **[Интерактивное Live Demo](https://stopcrim007-dot.github.io/pulsedash/)** — попробуйте командную палитру `⌘K`, переключение сред и живую телеметрию прямо в браузере.

![Дашборд PulseNode на десктопе](docs/assets/preview-desktop.png)

| Мобильная версия (390×844) | Диалоги подтверждения |
|---|---|
| ![Мобильная версия PulseNode](docs/assets/preview-mobile.png) | ![Взаимодействие с PulseNode](docs/assets/preview-interaction.png) |

## Возможности

- **UI «приборной панели»** — карточки метрик со спарклайнами, живой журнал
  агентов, переключатель окружений (Production / Staging / Local), всё на
  `@theme`-токенах Tailwind 4 и дизайн-системе проекта.
- **Контракт данных `TelemetrySource`** — UI потребляет транспортно-независимый
  интерфейс (`seed` / `start` / `refresh`); мок-адаптер меняется на реальный
  адаптер бэкенда без правок хука и компонентов.
- **⌘K Command Palette + Dock** — один общий список команд управляет и
  нижней dock-панелью, и командной палитрой (фильтр по подстроке, ↑↓ / Enter /
  Esc). Деструктивные действия (Purge Cache) требуют явного подтверждения.
- **Доступность и анимации** — полная поддержка `prefers-reduced-motion`,
  ARIA-роли в палитре и доке, клавиатурно-ориентированное взаимодействие.
- **Адаптив mobile-first** — проверено на 390×844 и 1440×900.

## Быстрый старт

```bash
# локальная разработка
npm install
npm run dev          # http://localhost:5173

# тесты (vitest + jsdom + @testing-library/react)
npm test             # 14/14 пройдено

# production-сборка
npm run build
```

### Docker

```bash
docker compose up -d    # раздаёт dist/ через nginx на http://localhost:8088
```

Порт 8088 выбран, чтобы не конфликтовать с локальным инференс-сервером на 8080.

## Подключение реальных данных

Сейчас вся телеметрия — детерминированный мок (random-walk + live-jitter).
Дашборд не общается с транспортом напрямую — он потребляет контракт
**TelemetrySource**, определённый в `src/data/telemetrySource.js`:

```js
// контракт (JS, без типов)
{
  id: string,
  seed(envId) -> { ttft: number[], gpu: number[], sessions: number[] },
  start(envId, { onSeries(seriesMap), onLogs(batch) }) -> stop(),
  refresh(),
}
```

Правила для реального адаптера (SSE / WebSocket / poll):

- `seed()` возвращает последний известный снимок (или нулевые массивы) — не
  бросает исключение при пустом кэше;
- `start()` эмитит `onSeries` **только** данными запрошенного окружения и
  возвращает `stop()`, отписывающий все обработчики;
- `refresh()` — пользовательская регенерация, эмитит те же события.

Подключение живого бэкенда — одна строка в вызове хука:

```jsx
// src/App.jsx — меняем мок на свой адаптер
import { useLiveMetrics } from './hooks/useLiveMetrics.js'
import { createWsTelemetrySource } from './data/wsTelemetrySource.js'

const source = useMemo(
  () => createWsTelemetrySource({ url: 'wss://metrics.internal/stream' }),
  [],
)
const { series, logs, pulsedAt, refresh } = useLiveMetrics(envId, source)
```

Минимальный эскиз WebSocket-адаптера:

```js
export function createWsTelemetrySource({ url, retryMs = 2000 }) {
  let ws = null
  let handlers = null

  return {
    id: 'ws',
    seed: () => ({ ttft: [], gpu: [], sessions: [] }), // в реальной реализации — последний снимок из кэша
    start(envId, h) {
      handlers = h
      const connect = () => {
        ws = new WebSocket(url)
        ws.onmessage = (e) => {
          const msg = JSON.parse(e.data)
          if (msg.env !== envId) return           // только своё окружение
          if (msg.type === 'series') h.onSeries(msg.data)
          if (msg.type === 'logs') h.onLogs(msg.data)
        }
        ws.onclose = () => setTimeout(connect, retryMs)
      }
      connect()
      return () => { if (ws) { ws.onclose = null; ws.close() } }
    },
    refresh() { if (ws) ws.send(JSON.stringify({ type: 'refresh' })) },
  }
}
```

## Структура проекта

```
src/
  App.jsx                    одноэкранный layout + проводка ⌘K
  commands.jsx               общий список команд + чистый filterCommands
  components/                Header, MetricCard, AgentLog, CommandBar, CommandPalette
  data/
    telemetrySource.js       контракт слоя данных + мок-адаптер
    mock.js                  детерминированный генератор random-walk
  hooks/useLiveMetrics.js    потребитель TelemetrySource, не знает про UI-транспорт
tests/                       vitest: контракт, фильтрация, клавиши палитры
docs/assets/                 скриншоты для README
```

## Лицензия

[MIT © 2026](LICENSE)