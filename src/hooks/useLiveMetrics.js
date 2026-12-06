import { useCallback, useEffect, useRef, useState } from 'react'
import { createMockTelemetrySource } from '../data/telemetrySource.js'

const LOG_LIMIT = 14

/**
 * Потребитель TelemetrySource: хук не знает, мок это или реальный адаптер,
 * он только рендерит снимки и подписывается на события источника.
 */
export function useLiveMetrics(envId, source) {
  const srcRef = useRef(source)
  if (!srcRef.current) srcRef.current = createMockTelemetrySource()
  const src = srcRef.current

  const [series, setSeries] = useState(() => src.seed(envId))
  const [logs, setLogs] = useState(() => [])
  const [pulsedAt, setPulsedAt] = useState(() => Date.now())

  useEffect(() => {
    const stop = src.start(envId, {
      onSeries: setSeries,
      onLogs: (batch) => setLogs((prev) => [...batch, ...prev].slice(0, LOG_LIMIT)),
    })
    return stop
  }, [envId, src])

  const refresh = useCallback(() => {
    src.refresh()
    setPulsedAt(Date.now())
  }, [src])

  return { series, logs, refresh, pulsedAt }
}