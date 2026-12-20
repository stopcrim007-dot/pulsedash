import { describe, expect, it } from 'vitest'
import { createWsTelemetrySource } from '../src/data/wsTelemetrySource.js'
import { SERIES_LENGTH } from '../src/data/mock.js'

/**
 * Contract test for the gfx906 bridge: verifies that JSON packets in the exact
 * format emitted by examples/gfx906_ws_bridge.py are handled correctly by the
 * client TelemetrySource (wsTelemetrySource) — series/logs routing, env filter,
 * refresh command, seed snapshot, and resilience to malformed packets.
 */

/** Fake WebSocket: records sent messages and lets the test inject inbound packets. */
class FakeWebSocket {
  constructor(url) {
    this.url = url
    this.readyState = 1 // OPEN — so refresh() actually sends the command
    this.sent = []
    FakeWebSocket.instances.push(this)
  }
  send(data) {
    this.sent.push(data)
  }
  close() {
    this.readyState = 3
    if (this.onclose) this.onclose()
  }
  /** Test helper: simulate an inbound message from the bridge. */
  emit(data) {
    if (this.onmessage) {
      this.onmessage({ data: typeof data === 'string' ? data : JSON.stringify(data) })
    }
  }
}
FakeWebSocket.instances = []

// Packets in the exact format emitted by examples/gfx906_ws_bridge.py (README contract).
const SERIES_PACKET = {
  env: 'local',
  type: 'series',
  data: { ttft: [142.1, 138.7], gpu: [88.8, 89.1], sessions: [1, 1], tps: [151.2, 149.8] },
}
const LOGS_PACKET = {
  env: 'local',
  type: 'logs',
  data: [
    { id: 'gfx906-1', ts: '12:34:56', level: 'info', msg: 'Engine ONLINE · Qwen4-35B-A3B · 142 ms' },
    { id: 'gfx906-2', ts: '12:34:58', level: 'warn', msg: 'HBM2 93% > 90%' },
  ],
}

function makeSource() {
  FakeWebSocket.instances = []
  const series = []
  const logs = []
  const source = createWsTelemetrySource({
    url: 'ws://127.0.0.1:8765/stream',
    WebSocketFactory: FakeWebSocket,
  })
  const stop = source.start('local', {
    onSeries: (s) => series.push(s),
    onLogs: (batch) => logs.push(...batch),
  })
  return { source, stop, series, logs, ws: () => FakeWebSocket.instances[0] }
}

describe('gfx906 WS bridge <-> TelemetrySource (contract)', () => {
  it('routes a series packet to onSeries with all METRIC_KEYS', () => {
    const { series, ws } = makeSource()
    ws().emit(SERIES_PACKET)
    expect(series).toHaveLength(1)
    expect(series[0]).toEqual({
      ttft: [142.1, 138.7],
      gpu: [88.8, 89.1],
      sessions: [1, 1],
      tps: [151.2, 149.8],
    })
  })

  it('routes a logs packet to onLogs as a batch of {id, ts, level, msg}', () => {
    const { logs, ws } = makeSource()
    ws().emit(LOGS_PACKET)
    expect(logs).toHaveLength(2)
    expect(logs[0]).toMatchObject({ id: 'gfx906-1', ts: '12:34:56', level: 'info' })
    expect(logs[1]).toMatchObject({ id: 'gfx906-2', level: 'warn' })
  })

  it('ignores packets from other environments (env filter)', () => {
    const { series, logs, ws } = makeSource()
    ws().emit({ ...SERIES_PACKET, env: 'production' })
    ws().emit({ ...LOGS_PACKET, env: 'production' })
    expect(series).toHaveLength(0)
    expect(logs).toHaveLength(0)
  })

  it('refresh sends the {"type":"refresh"} command to the bridge', () => {
    const { source, ws } = makeSource()
    source.refresh()
    expect(ws().sent).toContain(JSON.stringify({ type: 'refresh' }))
  })

  it('seed() returns zeroed arrays (SERIES_LENGTH, no NaN) on an empty cache and the last snapshot after a series', () => {
    const { source, ws } = makeSource()
    const zeros = new Array(SERIES_LENGTH).fill(0)
    expect(source.seed()).toEqual({ ttft: zeros, gpu: zeros, sessions: zeros, tps: zeros })
    ws().emit(SERIES_PACKET)
    expect(source.seed()).toEqual(SERIES_PACKET.data)
  })

  it('does not crash the source on a malformed packet', () => {
    const { series, ws } = makeSource()
    expect(() => ws().emit('not json {')).not.toThrow()
    expect(series).toHaveLength(0)
  })

  it('stop() detaches the socket so later emits are ignored', () => {
    const { stop, series, ws } = makeSource()
    const socket = ws()
    stop()
    socket.emit(SERIES_PACKET) // handlers detached by stop()
    expect(series).toHaveLength(0)
  })
})
