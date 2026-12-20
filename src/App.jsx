import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Header from './components/Header.jsx'
import MetricCard from './components/MetricCard.jsx'
import AgentLog from './components/AgentLog.jsx'
import CommandBar from './components/CommandBar.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import { useLiveMetrics } from './hooks/useLiveMetrics.js'
import { latest } from './data/mock.js'
import { METRIC_LABELS, METRIC_SUBLABELS, t, LANG_STORAGE_KEY } from './i18n.js'

const EASE_OUT = [0.23, 1, 0.32, 1]

function clockNow() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export default function App() {
  const reduce = useReducedMotion()
  const [envId, setEnvId] = useState('production')
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) || 'en'
    } catch {
      return 'en'
    }
  })
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(clockNow)
  const [toast, setToast] = useState(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const toastTimer = useRef(null)
  const spinTimer = useRef(null)
  const purgeArmed = useRef(false)

  const { series, logs, refresh } = useLiveMetrics(envId)

  const handleRefresh = useCallback(() => {
    refresh()
    setLastUpdated(clockNow())
    setRefreshing(true)
    clearTimeout(spinTimer.current)
    spinTimer.current = setTimeout(() => setRefreshing(false), 650)
  }, [refresh])

  const handleAction = useCallback((action) => {
    // Destructive actions get a confirm window, never immediate execution.
    if (action.id === 'purge') {
      if (!purgeArmed.current) {
        purgeArmed.current = true
        setToast({ id: action.id, label: 'Purge Cache — tap again to confirm' })
        clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => {
          setToast(null)
          purgeArmed.current = false
        }, 3000)
        return
      }
      purgeArmed.current = false
      clearTimeout(toastTimer.current)
      setToast({ id: action.id, label: 'Cache purged' })
      toastTimer.current = setTimeout(() => setToast(null), 2400)
      return
    }
    setToast(action)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])

  useEffect(() => () => {
    clearTimeout(toastTimer.current)
    clearTimeout(spinTimer.current)
  }, [])

  // Persist the chosen language across reloads.
  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang)
    } catch {
      /* noop */
    }
  }, [lang])

  // ⌘K / Ctrl+K toggles the command palette (the dock hint is a real button too).
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app-shell min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-control focus:border focus:border-hairline focus:bg-panel-2 focus:px-3 focus:py-2 focus:text-xs focus:text-text"
      >
        Skip to content
      </a>
      <div className="mx-auto max-w-5xl px-4 pb-36 sm:px-6">
        <Header
          envId={envId}
          onEnvChange={setEnvId}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
          lang={lang}
          onLangChange={setLang}
        />

        <main id="main" className="mt-6">
          {/* Metric cards — one orchestrated mount stagger (30–80ms) */}
          <section aria-label="Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              id="ttft"
              index={0}
              label={t(METRIC_LABELS.ttft, lang)}
              sublabel={t(METRIC_SUBLABELS.ttft, lang)}
              unit="ms"
              series={series.ttft}
              envId={envId}
            />
            <MetricCard
              id="gpu"
              index={1}
              label={t(METRIC_LABELS.gpu, lang)}
              sublabel={t(METRIC_SUBLABELS.gpu, lang)}
              unit="%"
              series={series.gpu}
              envId={envId}
              alertAbove={90}
            />
            <MetricCard
              id="sessions"
              index={2}
              label={t(METRIC_LABELS.sessions, lang)}
              sublabel={t(METRIC_SUBLABELS.sessions, lang)}
              unit=""
              series={series.sessions}
              envId={envId}
            />
            <MetricCard
              id="tps"
              index={3}
              label={t(METRIC_LABELS.tps, lang)}
              sublabel={t(METRIC_SUBLABELS.tps, lang)}
              unit="tok/s"
              series={series.tps}
              envId={envId}
            />
          </section>

          <section aria-label="Agent activity" className="mt-4">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT, delay: 0.2 }}
            >
              <AgentLog logs={logs} />
            </motion.div>
          </section>

          <p className="mt-6 font-mono text-[11px] text-muted/70">
            telemetry simulated · stream {latest(series.sessions)} sessions on {envId}
          </p>
        </main>
      </div>

      {/* Soft fade so the floating dock reads as separated from scrolling content */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-24 bg-linear-to-t from-ink to-transparent"
      />

      <CommandBar onAction={handleAction} onOpenPalette={() => setPaletteOpen(true)} />

      <AnimatePresence>
        {paletteOpen && (
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            onAction={handleAction}
          />
        )}
      </AnimatePresence>

      {/* Toast: enters and exits the same way (bottom), transition not keyframes */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            role="status"
            aria-live="polite"
            className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-control border border-hairline bg-panel-2 px-4 py-2 text-xs text-text shadow-[0_8px_28px_rgba(0,0,0,0.4)]"
          >
            {toast.label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}