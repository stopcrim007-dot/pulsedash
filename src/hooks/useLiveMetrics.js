import { useCallback, useEffect, useRef, useState } from 'react'
import { makeSeries, nextPoint, makeLogBatch } from '../data/mock.js'

const TICK_MS = 1600
const KEYS = ['ttft', 'gpu', 'sessions']

function snapshot(envId) {
  return Object.fromEntries(KEYS.map((k) => [k, makeSeries(envId, k)]))
}

/**
 * Simulated live telemetry: regenerates series when the environment changes
 * and appends a jittered point every TICK_MS. `refresh()` forces a fresh read.
 */
export function useLiveMetrics(envId) {
  const [series, setSeries] = useState(() => snapshot(envId))
  const [logs, setLogs] = useState(() => makeLogBatch())
  const [pulsedAt, setPulsedAt] = useState(() => Date.now())
  const envRef = useRef(envId)

  useEffect(() => {
    if (envRef.current === envId) return
    envRef.current = envId
    setSeries(snapshot(envId))
    setPulsedAt(Date.now())
  }, [envId])

  useEffect(() => {
    const id = setInterval(() => {
      setSeries((prev) =>
        Object.fromEntries(
          KEYS.map((k) => {
            const arr = prev[k]
            return [k, [...arr.slice(1), nextPoint(envRef.current, k, arr[arr.length - 1])]]
          }),
        ),
      )
    }, TICK_MS)
    return () => clearInterval(id)
  }, [])

  // New agent calls drift into the log so the list feels alive.
  useEffect(() => {
    const id = setInterval(() => {
      setLogs((prev) => [makeLogBatch(1)[0], ...prev].slice(0, 14))
    }, 7000)
    return () => clearInterval(id)
  }, [])

  const refresh = useCallback(() => {
    setSeries(snapshot(envRef.current))
    setLogs(makeLogBatch())
    setPulsedAt(Date.now())
  }, [])

  return { series, logs, refresh, pulsedAt }
}