import { motion, useReducedMotion } from 'motion/react'
import { ENVIRONMENTS } from '../data/mock.js'
import { LANGS } from '../i18n.js'

const PILL_SPRING = { type: 'spring', stiffness: 420, damping: 34 }

function RefreshIcon({ spinning }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={spinning ? 'spinning' : undefined}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  )
}

export default function Header({ envId, onEnvChange, onRefresh, refreshing, lastUpdated, lang, onLangChange }) {
  const reduce = useReducedMotion()
  return (
    <header className="sticky top-0 z-40 -mx-4 border-b border-hairline bg-ink/85 px-4 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-3 py-3">
        {/* Brand + live pulse core */}
        <div className="flex items-center gap-3">
          <span className="relative flex h-3.5 w-3.5 items-center justify-center" aria-hidden="true">
            <span className="pulse-ring absolute h-3.5 w-3.5 rounded-full bg-signal" />
            <span className="pulse-core h-2 w-2 rounded-full bg-signal" />
          </span>
          <div className="leading-none">
            <h1 className="m-0 inline font-display text-base font-bold tracking-tight text-text">
              PulseNode
            </h1>
            <span className="ml-2 font-mono text-[11px] text-muted">
              live · {lastUpdated}
            </span>
          </div>
        </div>

        <div className="ms-auto flex items-center gap-2">
          {/* Language switch — EN/RU pill (mirrors the environment switch) */}
          <div
            role="tablist"
            aria-label="Language"
            className="flex items-center gap-0.5 rounded-full border border-hairline bg-panel p-0.5"
          >
            {LANGS.map((l) => {
              const active = l.id === lang
              return (
                <button
                  key={l.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => onLangChange(l.id)}
                  className={`relative rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    active ? 'text-text' : 'text-muted hover:text-text'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="lang-pill"
                      transition={reduce ? { duration: 0 } : PILL_SPRING}
                      className="absolute inset-0 rounded-full border border-hairline bg-panel-2"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{l.label}</span>
                </button>
              )
            })}
          </div>

          {/* Environment switch — layoutId pill morphs between options */}
          <div
            role="tablist"
            aria-label="Environment"
            className="flex items-center gap-0.5 rounded-full border border-hairline bg-panel p-0.5"
          >
            {ENVIRONMENTS.map((env) => {
              const active = env.id === envId
              return (
                <button
                  key={env.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => onEnvChange(env.id)}
                  className={`relative rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    active ? 'text-text' : 'text-muted hover:text-text'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="env-pill"
                      transition={reduce ? { duration: 0 } : PILL_SPRING}
                      className="absolute inset-0 rounded-full border border-hairline bg-panel-2"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{env.label}</span>
                </button>
              )
            })}
          </div>

          {/* Manual refresh — press feedback 100–160ms, spin = state indication */}
          <motion.button
            onClick={onRefresh}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            aria-label="Refresh data"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-panel text-muted transition-colors duration-150 hover:text-text"
          >
            <RefreshIcon spinning={refreshing} />
          </motion.button>
        </div>
      </div>
    </header>
  )
}