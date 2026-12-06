import { memo } from 'react'

/**
 * Edge-to-edge sparkline. Pure SVG re-render per data tick — no motion
 * on the data itself (state indication only, per animate guidelines).
 */
function SparklineBase({ series, width = 280, height = 48, id }) {
  const min = Math.min(...series)
  const max = Math.max(...series)
  const span = max - min || 1
  const pad = 4

  const pts = series.map((v, i) => {
    const x = (i / (series.length - 1)) * width
    const y = pad + (1 - (v - min) / span) * (height - pad * 2)
    return [x, y]
  })

  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  const [lx, ly] = pts[pts.length - 1]

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="block h-12 w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-signal)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--color-signal)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke="var(--color-signal)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r="2.6" fill="var(--color-signal)" />
    </svg>
  )
}

export const Sparkline = memo(SparklineBase)