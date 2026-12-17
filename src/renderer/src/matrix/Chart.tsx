// Die vier Diagrammarten als SVG. Farben und Schrift kommen aus matrix.css (hell und dunkel).
import { MAX_SERIES, type ChartData } from './features'
import { display } from './formula'
import type { ChartType } from './model'

type Props = { type: ChartType; data: ChartData; title: string; width: number; height: number }

const color = (i: number) => `var(--series-${(i % MAX_SERIES) + 1})`
const format = (n: number) => display(Number(n.toPrecision(12)))
const short = (text: string, room: number) => (text.length * 6.5 > room ? `${text.slice(0, Math.max(1, Math.floor(room / 6.5) - 1))}…` : text)

/** Runde Schritte für die Werteachse, immer mit der Null */
function scale(values: number[]) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const rough = (high - low || 1) / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = unit * ([1, 2, 2.5, 5, 10].find((f) => f * unit >= rough) ?? 10)
  const min = Math.floor(low / step) * step
  const max = Math.ceil(high / step) * step || step
  const ticks: number[] = []
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Number(v.toPrecision(12)))
  return { min, max, ticks }
}

/** Balken mit runden Ecken nur am Datenende */
function bar(x: number, y: number, w: number, h: number, end: 'top' | 'bottom' | 'left' | 'right') {
  const r = Math.min(4, w / 2, h / 2)
  const tl = end === 'top' || end === 'left' ? r : 0
  const tr = end === 'top' || end === 'right' ? r : 0
  const br = end === 'bottom' || end === 'right' ? r : 0
  const bl = end === 'bottom' || end === 'left' ? r : 0
  return `M${x + tl},${y}h${w - tl - tr}q${tr},0 ${tr},${tr}v${h - tr - br}q0,${br} ${-br},${br}h${-(w - br - bl)}q${-bl},0 ${-bl},${-bl}v${-(h - bl - tl)}q0,${-tl} ${tl},${-tl}z`
}

/** Legende in Zeilen; liefert die Elemente und die gebrauchte Höhe */
function legend(names: string[], width: number, top: number) {
  let x = 12
  let y = top
  const items = names.map((name, i) => {
    const text = short(name, 140)
    const w = 18 + text.length * 6.5 + 12
    if (x + w > width - 8 && x > 12) ((x = 12), (y += 18))
    const item = (
      <g key={i} transform={`translate(${x},${y})`}>
        <rect y={1} width={10} height={10} rx={2} fill={color(i)} />
        <text x={15} y={10} className="chart-text">
          {text}
        </text>
      </g>
    )
    x += w
    return item
  })
  return { items, height: names.length ? y - top + 20 : 0 }
}

export default function ChartSvg({ type, data, title, width, height }: Props) {
  const { categories, series } = data
  const head = title ? 30 : 10

  let body
  if (!series.length || !series.some((s) => s.values.some((v) => v !== null))) {
    body = (
      <text x={width / 2} y={height / 2} className="chart-muted" textAnchor="middle">
        Keine Zahlen
      </text>
    )
  } else if (type === 'pie') {
    // Kreis: nur die erste Reihe, nur positive Werte; zu viele Teile werden zu „Sonstige“
    let parts = categories.map((name, i) => ({ name, value: Math.max(0, series[0].values[i] ?? 0) })).filter((p) => p.value > 0)
    if (parts.length > MAX_SERIES) parts = [...parts.slice(0, MAX_SERIES - 1), { name: 'Sonstige', value: parts.slice(MAX_SERIES - 1).reduce((n, p) => n + p.value, 0) }]
    const total = parts.reduce((n, p) => n + p.value, 0)
    const keys = legend(parts.map((p) => p.name), width, head)
    const room = height - head - keys.height - 10
    const r = Math.max(10, Math.min(width - 24, room) / 2)
    const cx = width / 2
    const cy = head + keys.height + room / 2
    let angle = -Math.PI / 2
    const point = (a: number, radius: number) => `${cx + Math.cos(a) * radius},${cy + Math.sin(a) * radius}`
    body = (
      <>
        {keys.items}
        {parts.map((part, i) => {
          const share = part.value / (total || 1)
          const from = angle
          const to = (angle += share * Math.PI * 2)
          const middle = (from + to) / 2
          return (
            <g key={i}>
              {share >= 0.999 ? <circle cx={cx} cy={cy} r={r} fill={color(i)} /> : <path d={`M${cx},${cy}L${point(from, r)}A${r},${r} 0 ${share > 0.5 ? 1 : 0} 1 ${point(to, r)}z`} fill={color(i)} className="chart-slice" />}
              <title>{`${part.name}: ${format(part.value)} (${Math.round(share * 100)} %)`}</title>
              {share >= 0.08 && (
                <text x={cx + Math.cos(middle) * r * 0.65} y={cy + Math.sin(middle) * r * 0.65 + 4} className="chart-inside" textAnchor="middle">
                  {Math.round(share * 100)} %
                </text>
              )}
            </g>
          )
        })}
      </>
    )
  } else {
    const keys = series.length > 1 ? legend(series.map((s) => s.name), width, head) : { items: null, height: 0 }
    const { min, max, ticks } = scale(series.flatMap((s) => s.values.filter((v): v is number => v !== null)))
    const lying = type === 'bar'
    const labelRoom = lying ? Math.min(width * 0.3, Math.max(...categories.map((c) => c.length * 6.5), 10)) : Math.max(...ticks.map((t) => format(t).length * 6.5))
    const left = labelRoom + 16
    const top = head + keys.height + 4
    const w = Math.max(20, width - left - 14)
    const h = Math.max(20, height - top - 24)
    const count = categories.length
    const band = (lying ? h : w) / count
    // Zwischen zwei Balken bleiben 2 Punkte frei
    const thick = Math.max(1, (band * 0.72) / series.length - 2)
    const at = (v: number) => (lying ? left + ((v - min) / (max - min)) * w : top + h - ((v - min) / (max - min)) * h)
    const zero = at(0)
    // Nur so viele Rubriken beschriften, wie nebeneinander passen
    const every = Math.max(1, Math.ceil((lying ? 14 : 44) / band))

    body = (
      <>
        {keys.items}
        {ticks.map((tick) =>
          lying ? (
            <g key={tick}>
              <line x1={at(tick)} x2={at(tick)} y1={top} y2={top + h} className={tick === 0 ? 'chart-axis' : 'chart-line'} />
              <text x={at(tick)} y={top + h + 14} className="chart-muted" textAnchor="middle">
                {format(tick)}
              </text>
            </g>
          ) : (
            <g key={tick}>
              <line x1={left} x2={left + w} y1={at(tick)} y2={at(tick)} className={tick === 0 ? 'chart-axis' : 'chart-line'} />
              <text x={left - 6} y={at(tick) + 4} className="chart-muted" textAnchor="end">
                {format(tick)}
              </text>
            </g>
          )
        )}
        {categories.map(
          (name, i) =>
            i % every === 0 &&
            (lying ? (
              <text key={i} x={left - 6} y={top + band * (i + 0.5) + 4} className="chart-muted" textAnchor="end">
                {short(name, labelRoom)}
              </text>
            ) : (
              <text key={i} x={left + band * (i + 0.5)} y={top + h + 16} className="chart-muted" textAnchor="middle">
                {short(name, band * every - 4)}
              </text>
            ))
        )}
        {series.map((entry, s) => {
          if (type === 'line') {
            const points = entry.values.map((v, i) => (v === null ? null : { x: left + band * (i + 0.5), y: at(v), v, i }))
            // Eine Lücke in den Daten unterbricht die Linie
            const path = points.map((p, i) => (p ? `${points[i - 1] ? 'L' : 'M'}${p.x},${p.y}` : '')).join('')
            return (
              <g key={s}>
                <path d={path} fill="none" stroke={color(s)} strokeWidth={2} strokeLinejoin="round" />
                {points.map(
                  (p) =>
                    p && (
                      <circle key={p.i} cx={p.x} cy={p.y} r={4} fill={color(s)} className="chart-dot">
                        <title>{`${categories[p.i]} · ${entry.name}: ${format(p.v)}`}</title>
                      </circle>
                    )
                )}
              </g>
            )
          }
          return (
            <g key={s}>
              {entry.values.map((v, i) => {
                if (v === null || v === 0) return null
                const start = (lying ? top : left) + band * i + band * 0.14 + s * (thick + 2)
                const end = at(v)
                const d = lying
                  ? bar(Math.min(zero, end), start, Math.abs(end - zero), thick, v > 0 ? 'right' : 'left')
                  : bar(start, Math.min(zero, end), thick, Math.abs(end - zero), v > 0 ? 'top' : 'bottom')
                return (
                  <path key={i} d={d} fill={color(s)}>
                    <title>{`${categories[i]} · ${entry.name}: ${format(v)}`}</title>
                  </path>
                )
              })}
            </g>
          )
        })}
      </>
    )
  }

  return (
    <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="img" aria-label={title || 'Diagramm'}>
      {title && (
        <text x={width / 2} y={20} className="chart-title" textAnchor="middle">
          {short(title, width - 24)}
        </text>
      )}
      {body}
    </svg>
  )
}
