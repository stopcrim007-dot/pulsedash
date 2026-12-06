import { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { STATUS_META } from '../data/mock';

const FILTERS = ['all', 'ok', 'warn', 'error'];

const FILTER_LABELS = {
  all: 'All',
  ok: 'OK',
  warn: 'Warn',
  error: 'Error',
};

function formatDuration(ms) {
  if (ms == null) return '—';
  return `${ms} ms`;
}

function DetailField({ label, value }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-3">
      <dt className="text-muted text-xs font-mono leading-relaxed">{label}</dt>
      <dd className="text-text text-xs font-mono leading-relaxed break-words min-w-0">
        {value ?? '—'}
      </dd>
    </div>
  );
}

function LogRow({ entry, isLast, expanded, onToggle, reduceMotion }) {
  const meta = STATUS_META[entry.status] ?? STATUS_META.ok;

  return (
    <div className={isLast ? '' : 'border-b border-hairline'}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className={`w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-panel-2 group ${
          reduceMotion ? '' : 'transition-colors duration-150'
        }`}
      >
        {/* Chevron */}
        <svg
          viewBox="0 0 16 16"
          className={`w-3 h-3 shrink-0 text-muted transition-transform duration-[250ms] ${
            expanded ? 'rotate-180' : ''
          }`}
          style={{ transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)' }}
          aria-hidden="true"
        >
          <path
            d="M4 6l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Timestamp */}
        <span className="font-mono text-xs text-muted shrink-0 tabular-nums">
          {entry.time}
        </span>

        {/* Agent + tool */}
        <span className="flex items-baseline gap-2 min-w-0 flex-1">
          <span className="text-text text-sm font-medium truncate">{entry.agent}</span>
          <span className="hidden sm:inline font-mono text-xs text-muted truncate">{entry.tool}</span>
        </span>

        {/* Status + duration */}
        <span className="flex items-center gap-2 shrink-0">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: meta.color }}
            aria-hidden="true"
          />
          <span className="text-xs" style={{ color: meta.color }}>
            {meta.label}
          </span>
          <span className="hidden sm:inline font-mono text-xs text-muted tabular-nums">
            {formatDuration(entry.durationMs)}
          </span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key={`detail-${entry.id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: 0.25,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1">
              <dl className="rounded-control border border-hairline bg-panel-2 p-3 space-y-2">
                <DetailField label="model" value={entry.model} />
                <DetailField label="duration" value={formatDuration(entry.durationMs)} />
                <DetailField label="args" value={entry.args} />
                <DetailField label="result" value={entry.result} />
              </dl>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AgentLog({ logs = [] }) {
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const reduceMotion = useReducedMotion();

  const counts = useMemo(() => {
    const c = { all: logs.length, ok: 0, warn: 0, error: 0 };
    for (const entry of logs) {
      if (c[entry.status] != null) c[entry.status] += 1;
    }
    return c;
  }, [logs]);

  const visible = useMemo(
    () => (filter === 'all' ? logs : logs.filter((l) => l.status === filter)),
    [logs, filter]
  );

  const handleToggle = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      aria-label="Agent activity"
      className="bg-panel border border-hairline rounded-card overflow-hidden"
    >
      {/* Header row */}
      <header className="flex flex-col items-start gap-2 px-4 py-3 border-b border-hairline sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h2 className="font-display font-semibold text-sm text-text">Agent Activity</h2>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter log by status">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilter(f);
                  setExpandedId(null);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-control border text-xs transition-colors duration-150 ${
                  active
                    ? 'bg-panel-2 text-text border-hairline'
                    : 'text-muted border-transparent hover:text-text'
                }`}
              >
                {FILTER_LABELS[f]}
                <span className="font-mono text-[10px] text-muted tabular-nums">
                  {counts[f]}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Rows */}
      {visible.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">
          No calls match this filter.
        </p>
      ) : (
        <div>
          {visible.map((entry, i) => (
            <LogRow
              key={entry.id}
              entry={entry}
              isLast={i === visible.length - 1}
              expanded={expandedId === entry.id}
              onToggle={() => handleToggle(entry.id)}
              reduceMotion={reduceMotion}
            />
          ))}
        </div>
      )}
    </section>
  );
}