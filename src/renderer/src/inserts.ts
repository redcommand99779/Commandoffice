import type { Editor, JSONContent } from '@tiptap/react'

// Deckblätter, Signaturzeile, Formeln, Schnellbausteine, Diagramme und Piktogramme (Reiter Einfügen).

const paragraph = (text: string, attrs: Record<string, unknown> = {}): JSONContent => ({ type: 'paragraph', attrs, content: text ? [{ type: 'text', text }] : [] })
const gap = (count: number) => Array.from({ length: count }, () => paragraph(''))
const today = () => new Intl.DateTimeFormat('de-DE', { dateStyle: 'long' }).format(new Date())

export const covers: Record<string, () => JSONContent[]> = {
  Schlicht: () => [...gap(8), paragraph('Titel des Dokuments', { styleName: 'title' }), paragraph('Untertitel', { styleName: 'subtitle' }), ...gap(18), paragraph('Name'), paragraph(today())],
  Zentriert: () => [
    ...gap(10),
    paragraph('TITEL DES DOKUMENTS', { styleName: 'title', textAlign: 'center' }),
    paragraph('Untertitel', { styleName: 'subtitle', textAlign: 'center' }),
    ...gap(2),
    paragraph(today(), { textAlign: 'center' })
  ],
  Balken: () => [
    paragraph('', { border: 'top' }),
    paragraph('Titel des Dokuments', { styleName: 'title', border: 'left' }),
    paragraph('Untertitel', { styleName: 'subtitle', border: 'left' }),
    ...gap(24),
    paragraph(`Name · ${today()}`, { border: 'bottom' })
  ]
}

export const insertCover = (editor: Editor, name: string) =>
  editor.chain().focus().insertContentAt(0, [...covers[name](), { type: 'pageBreak' }]).run()

export const insertSignature = (editor: Editor, name: string) =>
  editor
    .chain()
    .focus()
    .insertContent([paragraph(''), paragraph('✕ ______________________________', { spaceAfter: 0 }), paragraph(name || 'Unterschrift', { spaceAfter: 0 }), paragraph('Ort, Datum')])
    .run()

export const equations: [string, string][] = [
  ['Fläche eines Kreises', 'A = π r²'],
  ['Satz des Pythagoras', 'a² + b² = c²'],
  ['Mitternachtsformel', 'x = (−b ± √(b² − 4ac)) / 2a'],
  ['Binomische Formel', '(a + b)² = a² + 2ab + b²'],
  ['Summe', 'Σᵢ₌₁ⁿ i = n(n + 1) / 2'],
  ['Integral', '∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C'],
  ['Energie', 'E = m c²']
]
export const mathSigns = ['±', '×', '÷', '≠', '≤', '≥', '≈', '√', '∞', 'π', 'Σ', '∫', '∂', '∆', '²', '³', '½', '→', '∈', 'α', 'β', 'γ', 'λ', 'μ']

export const insertEquation = (editor: Editor, text: string) =>
  editor
    .chain()
    .focus()
    .insertContent({ type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text, marks: [{ type: 'textStyle', attrs: { fontFamily: 'Cambria Math, Cambria, serif' } }] }] })
    .run()

export type Block = { name: string; content: JSONContent[] }
const BLOCKS = 'blocks'

export function blocks(): Block[] {
  try {
    const list = JSON.parse(localStorage.getItem(BLOCKS) ?? '[]')
    return Array.isArray(list) ? list.filter((b) => typeof b?.name === 'string' && Array.isArray(b.content)) : []
  } catch {
    return []
  }
}

export const saveBlocks = (list: Block[]) => localStorage.setItem(BLOCKS, JSON.stringify(list))
export const selectionBlock = (editor: Editor): JSONContent[] => (editor.state.selection.content().content.toJSON() ?? []) as JSONContent[]

// Zeichnungen werden als SVG-Bild eingefügt
const dataUrl = (svg: string) => {
  const bytes = new TextEncoder().encode(svg)
  return 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...bytes))
}
const insertSvg = (editor: Editor, svg: string, alt: string, width?: number) =>
  editor.chain().focus().insertContent({ type: 'image', attrs: { src: dataUrl(svg), alt, ...(width ? { width } : {}) } }).run()

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export type ChartKind = 'bar' | 'line' | 'pie'
export const chartKinds: Record<ChartKind, string> = { bar: 'Säulen', line: 'Linie', pie: 'Kreis' }

/** Zeilen wie „Januar; 12“ */
export function chartData(text: string): [string, number][] {
  return text
    .split('\n')
    .map((line) => {
      const [label, value] = line.split(/[;\t]/)
      return [label?.trim() ?? '', Number(value?.trim().replace(',', '.'))] as [string, number]
    })
    .filter(([label, value]) => label && Number.isFinite(value) && value >= 0)
    .slice(0, 30)
}

export function chartSvg(kind: ChartKind, title: string, data: [string, number][]): string {
  const colors = ['#ff2ec9', '#72aef5', '#8b3fc4', '#2f8f4e', '#ea8a0b', '#0891b2', '#d33333', '#6b7280']
  const max = Math.max(1, ...data.map(([, v]) => v))
  const text = (x: number, y: number, content: string, anchor = 'middle', size = 13) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Calibri, Arial" font-size="${size}" fill="#222">${escape(content)}</text>`
  let body = title ? text(300, 24, title, 'middle', 18) : ''
  if (kind === 'pie') {
    const total = data.reduce((sum, [, v]) => sum + v, 0) || 1
    let angle = -Math.PI / 2
    data.forEach(([label, value], i) => {
      const next = angle + (value / total) * Math.PI * 2
      const point = (a: number) => `${200 + Math.cos(a) * 140} ${200 + Math.sin(a) * 140}`
      const color = colors[i % colors.length]
      body +=
        value >= total
          ? `<circle cx="200" cy="200" r="140" fill="${color}"/>`
          : `<path d="M200 200 L${point(angle)} A140 140 0 ${next - angle > Math.PI ? 1 : 0} 1 ${point(next)} Z" fill="${color}"/>`
      if (i < 14) body += `<rect x="380" y="${60 + i * 22}" width="12" height="12" fill="${color}"/>` + text(398, 71 + i * 22, `${label} (${Math.round((value / total) * 100)} %)`, 'start')
      angle = next
    })
  } else {
    const step = 540 / Math.max(1, data.length)
    const y = (v: number) => 320 - (v / max) * 270
    body += `<path d="M40 40 V320 H580" stroke="#999" fill="none"/>`
    if (kind === 'line') body += `<polyline fill="none" stroke="#ff2ec9" stroke-width="3" points="${data.map(([, v], i) => `${40 + step * (i + 0.5)},${y(v)}`).join(' ')}"/>`
    data.forEach(([label, value], i) => {
      const x = 40 + step * (i + 0.5)
      body +=
        kind === 'bar'
          ? `<rect x="${x - step * 0.35}" y="${y(value)}" width="${step * 0.7}" height="${320 - y(value)}" fill="${colors[i % colors.length]}"/>`
          : `<circle cx="${x}" cy="${y(value)}" r="4" fill="#ff2ec9"/>`
      body += text(x, y(value) - 8, String(value).replace('.', ',')) + text(x, 338, label.slice(0, Math.max(3, Math.floor(step / 7))))
    })
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">${body}</svg>`
}

export const insertChart = (editor: Editor, kind: ChartKind, title: string, data: [string, number][]) =>
  insertSvg(editor, chartSvg(kind, title, data), `Diagramm ${title}: ${data.map(([l, v]) => `${l} ${v}`).join(', ')}`)

export const pictograms: Record<string, string> = {
  Haus: 'M8 30 32 10 56 30M14 26V54H50V26M27 54V38H37V54',
  Person: 'M32 30a11 11 0 1 0 0-22 11 11 0 0 0 0 22ZM12 56c0-12 9-20 20-20s20 8 20 20',
  Telefon: 'M20 8h24v48H20ZM28 49h8',
  Brief: 'M8 16h48v32H8ZM8 18l24 18 24-18',
  Stern: 'M32 7l7 17 18 2-13 12 4 18-16-9-16 9 4-18L7 26l18-2Z',
  Haken: 'M12 34l13 13 27-29',
  Warnung: 'M32 8 58 54H6ZM32 26v13M32 46v1',
  Herz: 'M32 54C6 38 6 14 21 14c6 0 11 6 11 6s5-6 11-6c15 0 15 24-11 40Z',
  Idee: 'M24 44c-6-4-10-10-10-17a18 18 0 0 1 36 0c0 7-4 13-10 17ZM25 50h14M28 56h8',
  Kalender: 'M10 14h44v42H10ZM10 26h44M20 8v12M44 8v12',
  Uhr: 'M32 56a24 24 0 1 0 0-48 24 24 0 0 0 0 48ZM32 18v14l10 7',
  Pfeil: 'M8 32h44M38 18l14 14-14 14'
}

export const pictogramSvg = (path: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 64 64" fill="none" stroke="#1f2937" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`

export const insertPictogram = (editor: Editor, name: string) => insertSvg(editor, pictogramSvg(pictograms[name]), name, 96)
