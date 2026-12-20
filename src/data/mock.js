// PulseNode mock telemetry — deterministic per environment, live-jittered by the hook.

export const ENVIRONMENTS = [
  { id: 'production', label: 'Production' },
  { id: 'staging', label: 'Staging' },
  { id: 'local', label: 'Local' },
]

const PROFILES = {
  production: { ttft: 184, gpu: 78, sessions: 14, tps: 100, jitter: 0.06 },
  staging: { ttft: 262, gpu: 41, sessions: 5, tps: 92, jitter: 0.1 },
  local: { ttft: 96, gpu: 63, sessions: 2, tps: 105, jitter: 0.16 },
}

export const SERIES_LENGTH = 28

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(envId) {
  let h = 2166136261
  for (const c of envId) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Random-walk series around a profile value, clamped to [min, max]. */
export function makeSeries(envId, key, count = SERIES_LENGTH) {
  const p = PROFILES[envId]
  const rand = mulberry32(seedOf(envId + key))
  const range = { ttft: [40, 520], gpu: [4, 99], sessions: [0, 32], tps: [65, 145] }[key]
  const out = []
  let v = p[key]
  for (let i = 0; i < count; i++) {
    v += (rand() - 0.5) * 2 * p[key] * p.jitter
    v = Math.min(range[1], Math.max(range[0], v))
    out.push(v)
  }
  return key === 'sessions' ? out.map((n) => Math.round(n)) : out
}

/** One more point on the walk (used by the live tick). */
export function nextPoint(envId, key, prev) {
  const p = PROFILES[envId]
  const range = { ttft: [40, 520], gpu: [4, 99], sessions: [0, 32], tps: [65, 145] }[key]
  let v = prev + (Math.random() - 0.5) * 2 * p[key] * p.jitter * 1.4
  v = Math.min(range[1], Math.max(range[0], v))
  return key === 'sessions' ? Math.round(v) : v
}

export function latest(series) {
  return series[series.length - 1]
}

const AGENTS = ['router', 'planner', 'code-runner', 'memory-sync', 'vision-agent']
const TOOLS = ['shell.exec', 'file.read', 'http.fetch', 'gpu.query', 'vector.search', 'model.load']
const MODELS = ['qwen3-32b', 'llama-3.1-70b', 'devstral-small', 'stella-1.5b']

const RESULTS = {
  ok: [
    'exit 0 · 214 lines',
    '200 OK · 38 ms',
    '4096 tokens streamed',
    'match found · score 0.93',
    'checksum verified',
  ],
  warn: [
    'retry 1/3 · upstream slow',
    'cache miss · cold read',
    'VRAM 91% · throttling near',
  ],
  error: [
    'timeout after 30000 ms',
    'ECONNREFUSED 127.0.0.1:8080',
    'CUDA OOM · batch 64 rejected',
  ],
}

let logSeq = 100

const STAMP_FMT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function stamp(d) {
  return STAMP_FMT.format(d)
}

export function makeLogEntry(overrides = {}) {
  const r = Math.random()
  const status = r < 0.72 ? 'ok' : r < 0.88 ? 'warn' : 'error'
  const pool = RESULTS[status]
  const agent = AGENTS[Math.floor(Math.random() * AGENTS.length)]
  return {
    id: `log-${logSeq++}`,
    time: stamp(new Date(Date.now() - Math.random() * 45 * 60_000)),
    agent,
    tool: TOOLS[Math.floor(Math.random() * TOOLS.length)],
    status,
    durationMs: Math.round(8 + Math.random() * (status === 'error' ? 2900 : 700)),
    model: MODELS[Math.floor(Math.random() * MODELS.length)],
    args: `${agent}@${Math.floor(Math.random() * 900 + 100)} → ${TOOLS[Math.floor(Math.random() * TOOLS.length)]}()`,
    result: pool[Math.floor(Math.random() * pool.length)],
    ...overrides,
  }
}

export function makeLogBatch(n = 9) {
  const now = Date.now()
  return Array.from({ length: n }, (_, i) =>
    makeLogEntry({ time: stamp(new Date(now - i * (30_000 + Math.random() * 90_000))) }),
  )
}

export const STATUS_META = {
  ok: { label: 'OK', color: 'var(--color-signal)' },
  warn: { label: 'Warn', color: 'var(--color-warn)' },
  error: { label: 'Error', color: 'var(--color-error)' },
}