/**
 * Команды дашборда — единый список для dock-панели (CommandBar) и
 * command-палитры (⌘K). filterCommands — чистая функция фильтра,
 * покрыта тестами без DOM.
 */

export const COMMANDS = [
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
]

/** Фильтр списка команд по подстроке (без учёта регистра); пустой запрос = весь список. */
export function filterCommands(commands, query) {
  const q = (query || '').trim().toLowerCase()
  if (!q) return commands
  return commands.filter((c) => c.label.toLowerCase().includes(q))
}