import { motion, useReducedMotion } from 'motion/react';
import { COMMANDS } from '../commands.jsx';

export default function CommandBar({ onAction, onOpenPalette }) {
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
      {COMMANDS.map((action) => (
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

      <button
        type="button"
        onClick={onOpenPalette}
        aria-label="Open command palette (Cmd+K)"
        className="mr-2.5 hidden rounded-full px-2 py-1 font-mono text-[10px] text-muted transition-colors hover:bg-panel-2 hover:text-text sm:block"
      >
        ⌘&nbsp;K
      </button>
    </motion.div>
  );
}