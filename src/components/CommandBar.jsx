import { motion, useReducedMotion } from 'motion/react';

const ACTIONS = [
  {
    id: 'restart',
    label: 'Restart Worker',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 0 2.64-6.36" />
        <path d="M3 4v5h5" />
      </svg>
    ),
  },
  {
    id: 'purge',
    label: 'Purge Cache',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6h18" />
        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
        <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </svg>
    ),
  },
  {
    id: 'snapshot',
    label: 'Snapshot',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
        <circle cx="12" cy="13.5" r="3.5" />
      </svg>
    ),
  },
  {
    id: 'stream',
    label: 'Stream Logs',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16" />
        <path d="M4 12h10" />
        <path d="M4 18h16" />
        <circle cx="18" cy="12" r="1.4" />
      </svg>
    ),
  },
];

export default function CommandBar({ onAction }) {
  const reduceMotion = useReducedMotion()
  // Hover lift is motion — only on devices with a real hovering pointer.
  const finePointer =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const tactileHover = !reduceMotion && finePointer

  const spring = { type: 'spring', stiffness: 500, damping: 28 }

  return (
    <motion.div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex flex-row items-center gap-1 rounded-full border border-hairline bg-panel/90 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md"
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
    >
      {ACTIONS.map((action) => (
        <motion.button
          key={action.id}
          type="button"
          aria-label={action.label}
          onClick={() => onAction({ id: action.id, label: action.label })}
          className="flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:bg-panel-2 hover:text-text"
          whileHover={tactileHover ? { y: -2, scale: 1.03 } : undefined}
          whileTap={reduceMotion ? undefined : { scale: 0.94 }}
          transition={spring}
        >
          <span className="text-signal" aria-hidden="true">
            {action.icon}
          </span>
          <span className="sr-only sm:not-sr-only">{action.label}</span>
        </motion.button>
      ))}

      <span className="mx-1 hidden h-5 w-px bg-hairline sm:block" aria-hidden="true" />

      <kbd className="mr-2.5 hidden font-mono text-[10px] text-muted sm:block" aria-hidden="true">
        ⌘&nbsp;K
      </kbd>
    </motion.div>
  );
}