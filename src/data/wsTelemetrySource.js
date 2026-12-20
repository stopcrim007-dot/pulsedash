/**
 * wsTelemetrySource — WebSocket-адаптер TelemetrySource для реального бэкенда.
 *
 * Потребляет JSON-пакеты вида (контракт из README, «TelemetrySource»):
 *   { env, type: 'series', data: { ttft: number[], gpu: number[], sessions: number[], tps: number[] } }
 *   { env, type: 'logs',   data: [ { id, ts, level, msg }, ... ] }
 *
 * Реализует контракт из telemetrySource.js (seed / start / refresh), поэтому
 * hook useLiveMetrics и компоненты не меняются — мок просто подменяется этим
 * адаптером одной строкой в App.jsx.
 *
 * Пакеты чужого окружения (env !== envId) отбрасываются. Соединение
 * переподключается с интервалом retryMs. Для юнит-теста можно подменить
 * фабрику WebSocket (WebSocketFactory) — по умолчанию используется глобальный.
 */
import { METRIC_KEYS } from './telemetrySource.js'
import { SERIES_LENGTH } from './mock.js'

/** Пустой снимок для seed() — нули длины SERIES_LENGTH (без NaN до первого пакета). */
function emptySnapshot() {
  return Object.fromEntries(METRIC_KEYS.map((k) => [k, new Array(SERIES_LENGTH).fill(0)]))
}

/**
 * @param {object} opts
 * @param {string} opts.url            ws(s)-адрес моста, напр. ws://127.0.0.1:8765/stream
 * @param {number} [opts.retryMs=2000] интервал переподключения
 * @param {Function} [opts.WebSocketFactory] фабрика WebSocket (для тестов)
 */
export function createWsTelemetrySource({ url, retryMs = 2000, WebSocketFactory } = {}) {
  const WS = WebSocketFactory || (typeof WebSocket !== 'undefined' ? WebSocket : null)
  let ws = null
  let handlers = null
  let envId = null
  let lastSnapshot = emptySnapshot() // кэш последнего снимка для seed()
  let closedByUser = false

  function emitSeries(data) {
    // Нормализуем: гарантируем наличие всех METRIC_KEYS (числовые массивы).
    const series = Object.fromEntries(
      METRIC_KEYS.map((k) => [k, Array.isArray(data[k]) ? data[k] : []]),
    )
    lastSnapshot = series
    if (handlers) handlers.onSeries(series)
  }

  function handleMessage(raw) {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return // битый пакет игнорируем
    }
    if (!msg || msg.env !== envId) return // только своё окружение
    if (msg.type === 'series' && msg.data) emitSeries(msg.data)
    if (msg.type === 'logs' && Array.isArray(msg.data) && handlers) handlers.onLogs(msg.data)
  }

  function connect() {
    if (!WS) return
    closedByUser = false
    ws = new WS(url)
    ws.onmessage = (e) => handleMessage(e.data)
    ws.onclose = () => {
      if (!closedByUser) setTimeout(connect, retryMs)
    }
    ws.onerror = () => {
      // onclose последует — переподключением занимается он
    }
  }

  function stop() {
    closedByUser = true
    if (ws) {
      ws.onclose = null
      ws.onmessage = null
      try {
        ws.close()
      } catch {
        /* noop */
      }
      ws = null
    }
    handlers = null
  }

  return {
    id: 'ws',
    seed: () => lastSnapshot,
    start(id, h) {
      stop()
      envId = id
      handlers = h
      connect()
      return stop
    },
    refresh() {
      // Команда мосту регенерировать/дослать данные (кнопка обновления в UI).
      if (ws && ws.readyState === 1 /* OPEN */) {
        ws.send(JSON.stringify({ type: 'refresh' }))
      }
    },
  }
}