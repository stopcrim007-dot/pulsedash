[English](README.md) | **Русский**

![PULSENODE](docs/assets/banner.svg)

# PulseNode

> **Операционный дашборд телеметрии для AI-агентов и LLM-нод**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![React + Vite](https://img.shields.io/badge/React_19-Vite_8-61DAFB?logo=react&logoColor=white)](https://vite.dev)
![JS ESM](https://img.shields.io/badge/JS-ESM-3776AB?logo=javascript&logoColor=white)
[![Vitest](https://img.shields.io/badge/tests-21_passing-729B1B?logo=vitest&logoColor=white)](tests/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-online-brightgreen?logo=github&logoColor=white)](https://stopcrim007-dot.github.io/pulsedash/)
[![Telegram: @aurora_devbot](https://img.shields.io/badge/Telegram-@aurora__devbot-2CA5E0)](https://t.me/aurora_devbot)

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
npm test             # 21/21 пройдено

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

## Живая телеметрия с AMD Instinct MI50 (gfx906)

PulseNode может показывать **реальную** телеметрию вместо мока: небольшой
WebSocket-мост (`examples/gfx906_ws_bridge.py`) считывает занятость HBM2,
температуру и мощность напрямую из sysfs (без `rocm-smi --showmemuse` — на gfx906
он отдаёт N/A), опрашивает локальный инференс-сервер (**Strata** / **Ruby 2.1.3**,
порт 8080) и стримит всё по WebSocket-контракту `TelemetrySource`.

**Запуск моста (одна команда):**

```bash
pip install -r examples/requirements.txt   # только aiohttp
python3 examples/gfx906_ws_bridge.py       # → ws://127.0.0.1:8765/stream
```

**Подключение в `src/App.jsx`** (замена мока на WS-адаптер):

```jsx
import { useMemo } from 'react'
import { useLiveMetrics } from './hooks/useLiveMetrics.js'
import { createWsTelemetrySource } from './data/wsTelemetrySource.js'

// внутри App():
const source = useMemo(
  () => createWsTelemetrySource({ url: 'ws://127.0.0.1:8765/stream' }),
  [],
)
const { series, logs, refresh } = useLiveMetrics('local', source)
```

Мост эмитит пакеты `{"env":"local","type":"series","data":{ttft,gpu,sessions}}` и
`{"env":"local","type":"logs","data":[{id,ts,level,msg}]}`. Он логирует смену статуса
движка, температуру GPU выше 75 °C и HBM2 выше 90 %, а также поддерживает команду
`refresh` от кнопки обновления дашборда.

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
---

## Экосистема Aurora · Dev & R&D

Проект входит в единый стек инструментов для локального инференса LLM, телеметрии оборудования и отказоустойчивой инфраструктуры от [@stopcrim007-dot](https://github.com/stopcrim007-dot):

- **[VegaPulse](https://github.com/stopcrim007-dot/VegaPulse)** — кастомный C++20/HIP движок инференса для двух AMD `gfx906` (`TP=2`, `PP=2`, DFlash-2 на `45.19 tok/s`).
- **[strata-qwen4-gfx906-ubuntu26-guide](https://github.com/stopcrim007-dot/strata-qwen4-gfx906-ubuntu26-guide)** — официальный гайд в документации Strata Manager (PR #279) и бенчмарки `Qwen4-35B-A3B` на двух MI50 (контекст `131K–1M`).
- **[strata-gfx906-ubuntu26-guide](https://github.com/stopcrim007-dot/strata-gfx906-ubuntu26-guide)** — базовое руководство по запуску `Qwen3.8-Flash-Next` (`IQ3_XXS`, DFlash2) на `gfx906` и Ubuntu 26.04.
- **[pulsedash](https://github.com/stopcrim007-dot/pulsedash)** — операционный дашборд телеметрии (`TTFT`, загрузка HBM2, логи агентов) для локальных LLM-узлов.
- **[aurora-gateway-oss](https://github.com/stopcrim007-dot/aurora-gateway-oss)** — отказоустойчивый асинхронный Telegram-шлюз на Python с витриной GPU-телеметрии и админ-панелью.
- **[auto-vps-vpn](https://github.com/stopcrim007-dot/auto-vps-vpn)** — CLI-утилита развёртывания dual-stack шлюза (`VLESS+REALITY` + `Hysteria 2`) с резервированием через Cloudflare Tunnel.

**Живая телеметрия станции и запросы на R&D:** [@aurora_devbot](https://t.me/aurora_devbot) · `info@radarlot.ru`
