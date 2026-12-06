import { motion, useReducedMotion } from 'motion/react'
import { Sparkline } from './Sparkline.jsx'
import { latest } from '../data/mock.js'

const EASE_OUT = [0.23, 1, 0.32, 1]

/**
 * Metric card: label + sublabel, big tabular value (crossfades on
 * environment switch only — live ticks update the number instantly,
 * data never moves for style), delta vs previous sample, full-width sparkline.
 */
export default function MetricCard({ id, label, sublabel, unit, series, envId, alertAbove, index = 0 }) {
  const reduce = useReducedMotion()
  const value = latest(series)
  const prev = series[series.length - 2] ?? value
  const display = unit === '%' || unit === '' ? Math.round(value) : Math.round(value)
  const delta = prev === 0 ? 0 : ((value - prev) / Math.abs(prev)) * 100
  const alert = alertAbove !== undefined && value > alertAbove
  const rising = value >= prev

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT, delay: 0.05 * index }}
      className="rounded-card border border-hairline bg-panel p-5 transition-colors duration-150 hover:border-[#31404d]"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-medium text-muted">{label}</h3>
        <span className="font-mono text-[10px] text-muted/80">{sublabel}</span>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        {/* Crossfade only when the environment changes (state indication) */}
        <motion.span
          key={envId}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.18, ease: EASE_OUT }}
          className={`tabular font-display text-4xl font-semibold ${alert ? 'text-warn' : 'text-text'}`}
        >
          {display}
        </motion.span>
        <span className="font-mono text-xs text-muted">{unit}</span>
        <span
          className={`ms-auto font-mono text-[11px] ${rising ? 'text-muted' : 'text-signal'}`}
          aria-label={rising ? 'rising' : 'falling'}
        >
          {rising ? '↑' : '↓'} {Math.abs(delta).toFixed(1)}%
        </span>
      </div>

      <div className="mt-4 -mb-1">
        <Sparkline series={series} id={id} />
      </div>
    </motion.article>
  )
}