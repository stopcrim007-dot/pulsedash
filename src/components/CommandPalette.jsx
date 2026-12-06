import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { COMMANDS, filterCommands } from '../commands.jsx'

/**
 * Command-палитра (⌘K / Ctrl+K): фильтр по подстроке, навигация ↑↓/Enter,
 * закрытие Esc или кликом по фону. Выполняет те же действия, что dock-панель.
 */
export default function CommandPalette({ open, onClose, onAction }) {
  const reduce = useReducedMotion()
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const items = useMemo(() => filterCommands(COMMANDS, query), [query])

  useEffect(() => {
    if (open) {
      setQuery('')
      setCursor(0)
      // Фокус после монирования оверлея, иначе клавиатура не поймает ввод.
      const t = setTimeout(() => inputRef.current?.focus(), 30)
      return () => clearTimeout(t)
    }
  }, [open])

  useEffect(() => setCursor(0), [query])

  if (!open) return null

  const run = (cmd) => {
    onAction({ id: cmd.id, label: cmd.label })
    onClose()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor((c) => (items.length ? (c + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor((c) => (items.length ? (c - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (items[cursor]) run(items[cursor])
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-ink/70 px-4 pt-[18vh] backdrop-blur-sm"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.15 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-md overflow-hidden rounded-card border border-hairline bg-panel shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
        initial={reduce ? false : { opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduce ? 0 : 0.18, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-hairline px-4 py-3">
          <span className="font-mono text-[10px] text-muted">⌘K</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command…"
            aria-label="Filter commands"
            className="w-full bg-transparent font-mono text-sm text-text outline-none placeholder:text-muted/60"
          />
        </div>
        <ul ref={listRef} className="max-h-72 overflow-y-auto p-1.5" role="listbox" aria-label="Commands">
          {items.length === 0 && (
            <li className="px-3 py-4 text-center font-mono text-xs text-muted">no commands</li>
          )}
          {items.map((cmd, i) => (
            <li key={cmd.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === cursor}
                onMouseEnter={() => setCursor(i)}
                onClick={() => run(cmd)}
                className={`flex w-full items-center gap-3 rounded-control px-3 py-2 text-left text-xs transition-colors ${
                  i === cursor ? 'bg-panel-2 text-text' : 'text-muted hover:text-text'
                }`}
              >
                <span className="text-signal" aria-hidden="true">{cmd.icon}</span>
                <span className="flex-1">{cmd.label}</span>
                {i === cursor && (
                  <span className="font-mono text-[10px] text-muted">enter</span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-hairline px-4 py-2 font-mono text-[10px] text-muted/70">
          ↑↓ navigate · enter run · esc close
        </div>
      </motion.div>
    </motion.div>
  )
}