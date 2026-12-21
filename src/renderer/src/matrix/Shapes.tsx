// Bilder, Formen, Textfelder und Zeichnungen auf dem Blatt
import type { Shape } from './model'

/** Der Inhalt einer Form; er füllt das Feld, das der Aufrufer in der richtigen Größe hinlegt */
export default function ShapeView({ shape }: { shape: Shape }) {
  const { w, h } = shape
  const stroke = shape.stroke ?? '#1d1236'
  const width = shape.width ?? 2
  const inset = width / 2

  if (shape.kind === 'image') return <img className="shape-image" src={shape.src} alt={shape.text ?? ''} draggable={false} />

  if (shape.kind === 'text')
    return (
      <div className="shape-text" style={{ background: shape.fill, color: shape.stroke, border: shape.fill ? undefined : '1px dashed var(--line)' }}>
        {shape.text}
      </div>
    )

  const label = shape.text && shape.kind !== 'line' && shape.kind !== 'arrow' && shape.kind !== 'ink' && <div className="shape-label">{shape.text}</div>

  if (shape.kind === 'ink') {
    const p = shape.points ?? []
    const path = p.reduce((text, n, i) => (i % 2 === 0 ? `${text}${i === 0 ? 'M' : 'L'}${n * w},` : `${text}${n * h} `), '')
    return (
      <svg width={w} height={h} className="shape-svg" aria-hidden>
        <path d={path} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={shape.marker ? 0.4 : 1} />
      </svg>
    )
  }

  return (
    <>
      <svg width={w} height={h} className="shape-svg" aria-hidden>
        <defs>
          <marker id={`arrow-${shape.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth={4} markerHeight={4} orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={stroke} />
          </marker>
        </defs>
        {shape.kind === 'rect' && <rect x={inset} y={inset} width={Math.max(1, w - width)} height={Math.max(1, h - width)} rx={4} fill={shape.fill ?? 'none'} stroke={stroke} strokeWidth={width} />}
        {shape.kind === 'ellipse' && <ellipse cx={w / 2} cy={h / 2} rx={Math.max(1, w / 2 - inset)} ry={Math.max(1, h / 2 - inset)} fill={shape.fill ?? 'none'} stroke={stroke} strokeWidth={width} />}
        {(shape.kind === 'line' || shape.kind === 'arrow') && (
          <line x1={inset} y1={shape.flip ? h - inset : inset} x2={w - inset} y2={shape.flip ? inset : h - inset} stroke={stroke} strokeWidth={width} strokeLinecap="round" markerEnd={shape.kind === 'arrow' ? `url(#arrow-${shape.id})` : undefined} />
        )}
      </svg>
      {label}
    </>
  )
}

/** Das Werkzeug aus dem Reiter Zeichnen */
export type Pen = { tool: 'pen' | 'marker' | 'eraser'; color: string; width: number }
