import { Node } from '@tiptap/react'

// Freihandzeichnen. Die Striche hängen als Attribut am Dokument: So werden sie gespeichert
// und „Rückgängig“ gilt auch für sie. Die Punkte sind Pixel ab der linken oberen Ecke ihrer Seite.

export type Stroke = {
  /** Seite, gezählt ab 0 */
  p: number
  color: string
  width: number
  /** Textmarker: halb durchsichtig */
  marker?: boolean
  pts: number[]
}

export type Pen = { name: string; color: string; width: number; marker?: boolean }
export type InkTool = 'select' | 'lasso' | 'eraser' | 'pen'

export const standardPens: Pen[] = [
  { name: 'Stift Schwarz', color: '#000000', width: 2 },
  { name: 'Stift Rot', color: '#e81123', width: 2 },
  { name: 'Textmarker Gelb', color: '#ffe600', width: 14, marker: true },
  { name: 'Füller Blau', color: '#004e8c', width: 3 },
  { name: 'Stift Grün', color: '#00873e', width: 4 }
]

const color = /^#[0-9a-f]{6}$/i

export function strokes(value: unknown): Stroke[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(
      (s): s is Stroke =>
        !!s && Number.isInteger(s.p) && s.p >= 0 && color.test(s.color) && s.width > 0 && s.width <= 60 && Array.isArray(s.pts) && s.pts.length >= 2 && s.pts.every(Number.isFinite)
    )
    .slice(0, 5000)
}

/** Der Dokumentknoten mit den Zeichnungen und der Empfängerliste */
export const InkDocument = Node.create({
  name: 'doc',
  topNode: true,
  content: 'block+',
  // merge: die Empfängerliste für den Seriendruck (merge.ts)
  addAttributes: () => ({ ink: { default: null, rendered: false }, merge: { default: null, rendered: false }, locked: { default: null, rendered: false }, sources: { default: null, rendered: false }, citeStyle: { default: null, rendered: false }, tracking: { default: null, rendered: false }, info: { default: null, rendered: false } })
})

export function pathOf(pts: number[]): string {
  if (pts.length === 2) return `M ${pts[0]} ${pts[1]} l 0.1 0`
  let d = `M ${pts[0]} ${pts[1]}`
  for (let i = 2; i < pts.length; i += 2) d += ` L ${pts[i]} ${pts[i + 1]}`
  return d
}

const round = (n: number) => Math.round(n * 10) / 10

/** Abstand eines Punktes zur Linie von a nach b */
function distance(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

/** Trifft der Radierer an dieser Stelle den Strich? */
export function hits(stroke: Stroke, x: number, y: number): boolean {
  const reach = stroke.width / 2 + 5
  if (stroke.pts.length === 2) return Math.hypot(x - stroke.pts[0], y - stroke.pts[1]) <= reach
  for (let i = 2; i < stroke.pts.length; i += 2) {
    if (distance(x, y, stroke.pts[i - 2], stroke.pts[i - 1], stroke.pts[i], stroke.pts[i + 1]) <= reach) return true
  }
  return false
}

/** Liegt der Strich zum größeren Teil in der mit dem Lasso gezogenen Fläche? */
export function insideLoop(stroke: Stroke, loop: number[]): boolean {
  let inside = 0
  for (let i = 0; i < stroke.pts.length; i += 2) {
    const x = stroke.pts[i]
    const y = stroke.pts[i + 1]
    let odd = false
    for (let a = 0, b = loop.length - 2; a < loop.length; b = a, a += 2) {
      if (loop[a + 1] > y !== loop[b + 1] > y && x < ((loop[b] - loop[a]) * (y - loop[a + 1])) / (loop[b + 1] - loop[a + 1]) + loop[a]) odd = !odd
    }
    if (odd) inside++
  }
  return inside * 2 > stroke.pts.length / 2
}

export const moved = (stroke: Stroke, dx: number, dy: number): Stroke => ({ ...stroke, pts: stroke.pts.map((n, i) => round(n + (i % 2 ? dy : dx))) })

/** „Freihand in Form“: Aus ungefähr gezeichneten Linien, Rechtecken und Kreisen werden saubere */
export function toShape(pts: number[]): number[] {
  const n = pts.length / 2
  if (n < 6) return pts
  const xs = pts.filter((_, i) => i % 2 === 0)
  const ys = pts.filter((_, i) => i % 2 === 1)
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  const size = Math.hypot(right - left, bottom - top)
  const [x0, y0] = pts
  const [x1, y1] = pts.slice(-2)
  const gap = Math.hypot(x1 - x0, y1 - y0)

  if (gap > size * 0.25) {
    // Offen: eine Gerade, wenn kein Punkt weit davon abweicht
    const straight = xs.every((x, i) => distance(x, ys[i], x0, y0, x1, y1) <= Math.max(6, gap * 0.08))
    return straight ? [x0, y0, x1, y1] : pts
  }

  // Geschlossen: Ein Rechteck kommt den Ecken des umschließenden Kastens nah, eine Ellipse nicht
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom]
  ]
  const reached = corners.filter(([cx, cy]) => xs.some((x, i) => Math.hypot(x - cx, ys[i] - cy) < size * 0.1)).length
  if (reached >= 3) return [left, top, right, top, right, bottom, left, bottom, left, top].map(round)

  const out: number[] = []
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2
    out.push(round((left + right) / 2 + (Math.cos(a) * (right - left)) / 2), round((top + bottom) / 2 + (Math.sin(a) * (bottom - top)) / 2))
  }
  return out
}
