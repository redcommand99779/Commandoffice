// Sparkline: ein kleines Diagramm in einer Zelle
type Props = { values: (number | null)[]; type: 'line' | 'column'; width: number; height: number }

export default function SparkSvg({ values, type, width, height }: Props) {
  const numbers = values.filter((v): v is number => v !== null)
  if (!numbers.length || width < 12 || height < 8) return null
  const pad = 3
  const low = Math.min(...numbers, type === 'column' ? 0 : Infinity)
  const high = Math.max(...numbers, type === 'column' ? 0 : -Infinity)
  const range = high - low || 1
  const y = (v: number) => (high === low ? height / 2 : pad + (1 - (v - low) / range) * (height - 2 * pad))
  const slot = (width - 2 * pad) / Math.max(1, values.length - (type === 'line' ? 1 : 0))

  if (type === 'column') {
    const base = y(0)
    return (
      <svg className="spark" width={width} height={height} aria-hidden>
        {values.map((v, i) =>
          v === null ? null : (
            <rect key={i} className={v < 0 ? 'spark-negative' : 'spark-bar'} x={pad + i * slot + slot * 0.15} width={Math.max(1, slot * 0.7)} y={Math.min(y(v), base)} height={Math.max(1, Math.abs(y(v) - base))} rx={1} />
          )
        )}
      </svg>
    )
  }

  const points = values.flatMap((v, i) => (v === null ? [] : [[pad + i * slot, y(v)] as const]))
  const last = points[points.length - 1]
  return (
    <svg className="spark" width={width} height={height} aria-hidden>
      <polyline className="spark-line" fill="none" points={points.map(([x, py]) => `${x},${py}`).join(' ')} />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r={2.5} />
    </svg>
  )
}
