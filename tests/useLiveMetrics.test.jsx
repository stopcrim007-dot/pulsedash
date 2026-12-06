import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useLiveMetrics } from '../src/hooks/useLiveMetrics.js'

/** Тестовый TelemetrySource по контракту: ручные эмиссии вместо таймеров. */
function fakeSource() {
  const calls = { start: [], stop: 0, refresh: 0 }
  let handlers = null
  return {
    id: 'fake',
    calls,
    seed: (env) => ({ ttft: [1], gpu: [2], sessions: [3], env }),
    start(env, h) {
      calls.start.push(env)
      handlers = h
      h.onSeries({ ttft: [9], gpu: [9], sessions: [9], env })
      h.onLogs([{ id: 1 }])
      return () => {
        calls.stop += 1
      }
    },
    refresh() {
      calls.refresh += 1
      handlers.onSeries({ ttft: [7], gpu: [7], sessions: [7], env: 'refreshed' })
      handlers.onLogs([{ id: 2 }])
    },
    emitLogs(batch) {
      handlers.onLogs(batch)
    },
  }
}

describe('useLiveMetrics (контракт TelemetrySource)', () => {
  it('берёт начальный снимок из seed и события из start', () => {
    const src = fakeSource()
    const { result } = renderHook(() => useLiveMetrics('production', src))
    // start() сразу эмилит снимок — состояние уже обновлено после монтирования
    expect(result.current.series).toEqual({ ttft: [9], gpu: [9], sessions: [9], env: 'production' })
    expect(result.current.logs).toEqual([{ id: 1 }])
    expect(src.calls.start).toEqual(['production'])
  })

  it('onLogs дописывает батч спереди и режет хвост до 14', () => {
    const src = fakeSource()
    const { result } = renderHook(() => useLiveMetrics('production', src))
    expect(result.current.logs).toEqual([{ id: 1 }])
    act(() => {
      src.emitLogs(Array.from({ length: 20 }, (_, i) => ({ id: 100 + i })))
    })
    expect(result.current.logs).toHaveLength(14)
    expect(result.current.logs[0].id).toBe(100) // голова батча остаётся головой списка
    expect(result.current.logs[13].id).toBe(113) // хвост (114..119 + старый id=1) отрезан
  })

  it('смена окружения перезапускает источник (stop + start)', () => {
    const src = fakeSource()
    const { rerender } = renderHook(({ env }) => useLiveMetrics(env, src), {
      initialProps: { env: 'production' },
    })
    rerender({ env: 'staging' })
    expect(src.calls.start).toEqual(['production', 'staging'])
    expect(src.calls.stop).toBe(1)
  })

  it('refresh дёргает источник и обновляет pulsedAt', () => {
    const src = fakeSource()
    const { result } = renderHook(() => useLiveMetrics('production', src))
    const before = result.current.pulsedAt
    vi.spyOn(Date, 'now').mockReturnValue(before + 5000)
    act(() => {
      result.current.refresh()
    })
    expect(src.calls.refresh).toBe(1)
    expect(result.current.pulsedAt).toBe(before + 5000)
    expect(result.current.series.env).toBe('refreshed')
  })

  it('размонтирование отписывает источник', () => {
    const src = fakeSource()
    const { unmount } = renderHook(() => useLiveMetrics('production', src))
    unmount()
    expect(src.calls.stop).toBe(1)
  })
})