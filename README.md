**English** | [Русский](README.ru.md)

![PULSENODE](docs/assets/banner.svg)

# PulseNode


> **Operational Telemetry Dashboard for AI Agents & LLM Nodes**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![React + Vite](https://img.shields.io/badge/React_19-Vite_8-61DAFB?logo=react&logoColor=white)](https://vite.dev)
![JS ESM](https://img.shields.io/badge/JS-ESM-3776AB?logo=javascript&logoColor=white)
[![Vitest](https://img.shields.io/badge/tests-21_passing-729B1B?logo=vitest&logoColor=white)](tests/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-online-brightgreen?logo=github&logoColor=white)](https://stopcrim007-dot.github.io/pulsedash/)
[![Telegram: @aurora_devbot](https://img.shields.io/badge/Telegram-@aurora__devbot-2CA5E0)](https://t.me/aurora_devbot)

PulseNode is a single-screen operational dashboard that shows what your
LLM inference fleet and AI agents are doing right now: time-to-first-token,
GPU load, active sessions, and a live agent action log — wrapped in a
calm, instrument-panel UI with a command palette.

🔗 **[Interactive Live Demo](https://stopcrim007-dot.github.io/pulsedash/)** — try the `⌘K` command palette, environment switcher, and live mock telemetry directly in your browser.

![PulseNode desktop dashboard](docs/assets/preview-desktop.png)

| Mobile (390×844) | Confirm dialogs |
|---|---|
| ![PulseNode mobile](docs/assets/preview-mobile.png) | ![PulseNode interaction](docs/assets/preview-interaction.png) |

## Features

- **Instrument-panel UI** — metric cards with sparkline series, live agent
  log, environment switcher (Production / Staging / Local), all styled with
  Tailwind 4 `@theme` tokens and a project design system.
- **`TelemetrySource` data contract** — the UI consumes a transport-agnostic
  interface (`seed` / `start` / `refresh`); the mock adapter is swapped for a
  real backend adapter without touching the hook or components.
- **⌘K Command Palette + Dock** — one shared command list drives both the
  bottom dock panel and the command palette (substring filter, ↑↓ / Enter /
  Esc). Destructive actions (Purge Cache) require an explicit confirm.
- **Accessibility & motion** — full `prefers-reduced-motion` support,
  ARIA roles on the palette and dock, keyboard-first interaction.
- **Mobile-first responsive layout** — verified at 390×844 and 1440×900.

## Quick Start

```bash
# local development
npm install
npm run dev          # http://localhost:5173

# tests (vitest + jsdom + @testing-library/react)
npm test             # 21/21 passing

# production build
npm run build
```

### Docker

```bash
docker compose up -d    # serves dist/ via nginx on http://localhost:8088
```

Port 8088 is chosen to avoid clashing with a local inference server on 8080.

## Connecting Real Data

All telemetry currently comes from a deterministic mock (random-walk + live
jitter). The dashboard never talks to the transport directly — it consumes a
**TelemetrySource** contract defined in `src/data/telemetrySource.js`:

```js
// contract (JS, no types)
{
  id: string,
  seed(envId) -> { ttft: number[], gpu: number[], sessions: number[] },
  start(envId, { onSeries(seriesMap), onLogs(batch) }) -> stop(),
  refresh(),
}
```

Rules a real adapter (SSE / WebSocket / poll) must follow:

- `seed()` returns the last known snapshot (or zeroed arrays) — never throws
  on an empty cache;
- `start()` emits `onSeries` **only** with data of the requested environment
  and returns a `stop()` that detaches every listener;
- `refresh()` is a user-initiated regeneration that emits the same events.

Wiring a live backend is a one-line change in the hook call:

```jsx
// src/App.jsx — swap the mock for your adapter
import { useLiveMetrics } from './hooks/useLiveMetrics.js'
import { createWsTelemetrySource } from './data/wsTelemetrySource.js'

const source = useMemo(
  () => createWsTelemetrySource({ url: 'wss://metrics.internal/stream' }),
  [],
)
const { series, logs, pulsedAt, refresh } = useLiveMetrics(envId, source)
```

A minimal WebSocket adapter sketch:

```js
export function createWsTelemetrySource({ url, retryMs = 2000 }) {
  let ws = null
  let handlers = null

  return {
    id: 'ws',
    seed: () => ({ ttft: [], gpu: [], sessions: [] }), // last cached snapshot in a real impl
    start(envId, h) {
      handlers = h
      const connect = () => {
        ws = new WebSocket(url)
        ws.onmessage = (e) => {
          const msg = JSON.parse(e.data)
          if (msg.env !== envId) return           // only this environment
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

## Live Telemetry from AMD Instinct MI50 (gfx906)

PulseNode can show **real** telemetry instead of the mock: a small WebSocket bridge
(`examples/gfx906_ws_bridge.py`) reads HBM2 usage, temperature, and power straight
from sysfs (no `rocm-smi --showmemuse` — it returns N/A on gfx906), polls the local
inference server (**Strata** / **Ruby 2.1.3**, port 8080), and streams everything
over the `TelemetrySource` WebSocket contract.

**Run the bridge (one command):**

```bash
pip install -r examples/requirements.txt   # aiohttp only
python3 examples/gfx906_ws_bridge.py       # → ws://127.0.0.1:8765/stream
```

**Wire it up in `src/App.jsx`** (swap the mock for the WS adapter):

```jsx
import { useMemo } from 'react'
import { useLiveMetrics } from './hooks/useLiveMetrics.js'
import { createWsTelemetrySource } from './data/wsTelemetrySource.js'

// inside App():
const source = useMemo(
  () => createWsTelemetrySource({ url: 'ws://127.0.0.1:8765/stream' }),
  [],
)
const { series, logs, refresh } = useLiveMetrics('local', source)
```

The bridge emits `{"env":"local","type":"series","data":{ttft,gpu,sessions}}` and
`{"env":"local","type":"logs","data":[{id,ts,level,msg}]}` packets. It logs engine
status changes, GPU temperature above 75 °C, and HBM2 above 90 %, and it honours the
`refresh` command from the dashboard's refresh button.

## Project Layout

```
src/
  App.jsx                    single-screen layout + ⌘K wiring
  commands.jsx               shared command list + pure filterCommands
  components/                Header, MetricCard, AgentLog, CommandBar, CommandPalette
  data/
    telemetrySource.js       data-layer contract + mock adapter
    mock.js                  deterministic random-walk generator
  hooks/useLiveMetrics.js    consumes TelemetrySource; UI-agnostic
tests/                       vitest: contract, filtering, palette keys
docs/assets/                 README screenshots
```

## License

[MIT © 2026](LICENSE)
---

## Aurora · Dev & R&D Ecosystem

Part of an integrated open-source stack for local LLM inference, hardware telemetry, and resilient self-hosted infrastructure by [@stopcrim007-dot](https://github.com/stopcrim007-dot):

- **[VegaPulse](https://github.com/stopcrim007-dot/VegaPulse)** — Custom C++20/HIP inference engine for dual AMD `gfx906` (`TP=2`, `PP=2`, DFlash-2 @ `45.19 tok/s`).
- **[strata-qwen4-gfx906-ubuntu26-guide](https://github.com/stopcrim007-dot/strata-qwen4-gfx906-ubuntu26-guide)** — Official Strata Manager runbook (PR #279) & benchmarks for `Qwen4-35B-A3B` on dual MI50 (`131K–1M` context).
- **[strata-gfx906-ubuntu26-guide](https://github.com/stopcrim007-dot/strata-gfx906-ubuntu26-guide)** — Baseline runbook for `Qwen3.8-Flash-Next` (`IQ3_XXS`, DFlash2) on `gfx906` + Ubuntu 26.04.
- **[pulsedash](https://github.com/stopcrim007-dot/pulsedash)** — Real-time operational telemetry dashboard (`TTFT`, HBM2 load, active agent logs) for local LLM nodes.
- **[aurora-gateway-oss](https://github.com/stopcrim007-dot/aurora-gateway-oss)** — Hardened async Python Telegram gateway with live GPU heartbeat showcase and failover egress.
- **[auto-vps-vpn](https://github.com/stopcrim007-dot/auto-vps-vpn)** — One-command dual-stack `VLESS+REALITY` + `Hysteria 2` deployment CLI with Cloudflare Tunnel failover.

**Live Station Telemetry & R&D Inquiries:** [@aurora_devbot](https://t.me/aurora_devbot) · `info@radarlot.ru`
