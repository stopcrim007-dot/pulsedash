/**
 * TelemetrySource — контракт слоя данных дашборда.
 *
 * UI (useLiveMetrics и компоненты) не знает, откуда берутся числа: мок (этот
 * файл) заменяется реальным адаптером (SSE / WebSocket / poll к метрикам
 * Strata) без правок хука и компонентов.
 *
 * Контракт:
 *   seed(envId) -> { ttft: number[], gpu: number[], sessions: number[], tps: number[] }
 *       начальный снимок метрик окружения (для первой отрисовки до первого события);
 *   start(envId, handlers) -> stop()
 *       подписка на события окружения; handlers: { onSeries(seriesMap), onLogs(batch) };
 *       возвращает функцию отписки;
 *   refresh()
 *       принудительная регенерация (действие пользователя) — эмитит те же события.
 *
 * Реальный адаптер обязан emitting'ить onSeries только данными своего окружения
 * и возвращать из seed() последний известный снимок (или нулевые массивы),
 * а не бросать исключение при пустом кэше.
 */
import { makeSeries, makeLogBatch, nextPoint } from './mock.js'

export const METRIC_KEYS = ['ttft', 'gpu', 'sessions', 'tps']

function snapshot(envId) {
  return Object.fromEntries(METRIC_KEYS.map((k) => [k, makeSeries(envId, k)]))
}

/** Мок-адаптер: детерминированный walk по окружению + live-jitter по таймерам. */
export function createMockTelemetrySource({ tickMs = 1600, logEveryMs = 7000 } = {}) {
  let envId = null
  let handlers = null
  let series = null
  let timers = []

  function stop() {
    timers.forEach(clearInterval)
    timers = []
    handlers = null
  }

  return {
    id: 'mock',
    seed: (id) => snapshot(id),
    start(id, h) {
      stop()
      envId = id
      handlers = h
      series = snapshot(id)
      h.onSeries(series)
      h.onLogs(makeLogBatch())
      timers = [
        setInterval(() => {
          const prev = series
          series = Object.fromEntries(
            METRIC_KEYS.map((k) => [
              k,
              [...prev[k].slice(1), nextPoint(envId, k, prev[k][prev[k].length - 1])],
            ]),
          )
          h.onSeries(series)
        }, tickMs),
        setInterval(() => h.onLogs(makeLogBatch(1)), logEveryMs),
      ]
      return stop
    },
    refresh() {
      series = snapshot(envId)
      if (handlers) {
        handlers.onSeries(series)
        handlers.onLogs(makeLogBatch())
      }
    },
  }
}