// Was aus den Zellen berechnet wird: Filter, bedingte Formatierung und die Daten für Diagramme
import { cellName, display, readInput, type Value } from './formula'
import { hiddenLines, inside, ROWS, type Area, type DropList, type Style, type Filter, type Rule, type Sheet, type TableStyle } from './model'

export type ValueAt = (col: number, row: number) => Value

export const shownText = (sheet: Sheet, value: ValueAt, col: number, row: number) => {
  const style = sheet.cells[cellName(col, row)]?.s
  return display(value(col, row), style?.format, style?.decimals)
}

// ---- Filter

/** Der Filterbereich wächst mit, wenn unten Zeilen dazukommen */
export function filterArea(sheet: Sheet, filter: Filter): Area {
  const { left, right } = filter.area
  let { bottom } = filter.area
  const filled = (row: number) => {
    for (let col = left; col <= right; col++) if ((sheet.cells[cellName(col, row)]?.v ?? '') !== '') return true
    return false
  }
  while (bottom + 1 < ROWS && filled(bottom + 1)) bottom++
  return { ...filter.area, bottom }
}

export function hiddenRows(sheet: Sheet, value: ValueAt): Set<number> {
  const hidden = hiddenLines(sheet, 'row')
  if (!sheet.filter) return hidden
  const columns = Object.entries(sheet.filter.excluded).map(([col, values]) => [Number(col), new Set(values)] as const)
  if (!columns.some(([, values]) => values.size)) return hidden
  const area = filterArea(sheet, sheet.filter)
  for (let row = area.top + 1; row <= area.bottom; row++) if (columns.some(([col, values]) => values.has(shownText(sheet, value, col, row)))) hidden.add(row)
  return hidden
}

/** Alle verschiedenen Einträge einer gefilterten Spalte, sortiert */
export function columnValues(sheet: Sheet, value: ValueAt, col: number): string[] {
  const area = filterArea(sheet, sheet.filter!)
  const found = new Set<string>()
  for (let row = area.top + 1; row <= area.bottom; row++) found.add(shownText(sheet, value, col, row))
  return [...found].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
}

// ---- Auswahllisten

export const listAt = (sheet: Sheet, col: number, row: number) => sheet.lists?.find((l) => inside(l.area, col, row))

export function listItems(sheet: Sheet, value: ValueAt, list: DropList): string[] {
  if (!list.from) return list.items
  const found = new Set<string>()
  for (let row = list.from.top; row <= Math.min(list.from.bottom, list.from.top + 999); row++)
    for (let col = list.from.left; col <= list.from.right; col++) {
      const text = shownText(sheet, value, col, row)
      if (text !== '') found.add(text)
    }
  return [...found]
}

// ---- Als Tabelle formatiert

export const tableStyles: Record<TableStyle, { head: string; band: string; label: string }> = {
  pink: { head: '#ffb3e6', band: '#ffe9f8', label: 'Pink' },
  blue: { head: '#bcd6fa', band: '#e9f1fe', label: 'Blau' },
  green: { head: '#b8e6c1', band: '#e8f7ea', label: 'Grün' },
  gray: { head: '#d5d2dc', band: '#f0eff3', label: 'Grau' }
}

// ---- Bedingte Formatierung

export const ruleColors = {
  red: { fill: '#ffc7ce', color: '#9c0006', bar: '#ff9aa6', label: 'Hellrot' },
  yellow: { fill: '#ffeb9c', color: '#9c5700', bar: '#ffd54a', label: 'Gelb' },
  green: { fill: '#c6efce', color: '#006100', bar: '#7fd694', label: 'Grün' }
}

/** band und bold kommen von der Tabellenvorlage, eigene Formatierung geht vor */
export type Mark = { fill?: string; color?: string; band?: string; bold?: boolean; bar?: { percent: number; color: string } }

/** Liefert eine Funktion, die zu einer Zelle sagt, wie die Regeln sie einfärben */
export function marks(sheet: Sheet, value: ValueAt) {
  const counts = new Map<Rule, Map<string, number>>()
  const tables = (sheet.tables ?? []).map((table) => ({ ...table, area: filterArea(sheet, { area: table.area, excluded: {} }) }))
  const ranges = new Map<Rule, [number, number]>()

  /** Die belegten Werte im Bereich der Regel */
  const values = (rule: Rule) =>
    Object.keys(sheet.cells).flatMap((key) => {
      const [, letters, digits] = key.match(/^([A-Z]+)(\d+)$/)!
      const col = [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
      return inside(rule.area, col, Number(digits) - 1) ? [value(col, Number(digits) - 1)] : []
    })

  function matches(rule: Rule, v: Value, text: string): boolean {
    const bound = (input: string | undefined) => (input === undefined ? null : readInput(input).value)
    const a = bound(rule.a)
    if (rule.kind === 'contains') return !!rule.a && text.toLowerCase().includes(rule.a.toLowerCase())
    if (rule.kind === 'eq') return typeof a === 'number' ? v === a : text.toLowerCase() === (rule.a ?? '').toLowerCase()
    if (rule.kind === 'duplicate') {
      let found = counts.get(rule)
      if (!found) {
        found = new Map()
        for (const entry of values(rule)) if (entry !== null && entry !== '') found.set(String(entry).toLowerCase(), (found.get(String(entry).toLowerCase()) ?? 0) + 1)
        counts.set(rule, found)
      }
      return (found.get(String(v).toLowerCase()) ?? 0) > 1
    }
    if (typeof v !== 'number' || typeof a !== 'number') return false
    if (rule.kind === 'gt') return v > a
    if (rule.kind === 'lt') return v < a
    const b = bound(rule.b)
    return typeof b === 'number' && v >= Math.min(a, b) && v <= Math.max(a, b)
  }

  return (col: number, row: number, v: Value, text: string): Mark => {
    const mark: Mark = {}
    const table = tables.find((t) => inside(t.area, col, row))
    if (table) {
      const look = tableStyles[table.style]
      if (row === table.area.top) ((mark.band = look.head), (mark.bold = true))
      else if ((row - table.area.top) % 2 === 1) mark.band = look.band
    }
    if (v === null || v === '') return mark
    for (const rule of sheet.rules ?? []) {
      if (!inside(rule.area, col, row)) continue
      if (rule.kind === 'bar') {
        if (typeof v !== 'number') continue
        let range = ranges.get(rule)
        if (!range) {
          const numbers = values(rule).filter((n): n is number => typeof n === 'number')
          range = [numbers.reduce((a, b) => Math.min(a, b), 0), numbers.reduce((a, b) => Math.max(a, b), 0)]
          ranges.set(rule, range)
        }
        const [low, high] = range
        mark.bar = { percent: high > low ? Math.round(((v - low) / (high - low)) * 100) : 0, color: ruleColors[rule.color].bar }
      } else if (matches(rule, v, text)) {
        mark.fill = ruleColors[rule.color].fill
        mark.color = ruleColors[rule.color].color
      }
    }
    return mark
  }
}

// ---- Diagramme

export type ChartData = { categories: string[]; series: { name: string; values: (number | null)[] }[] }

const MAX_POINTS = 200
export const MAX_SERIES = 8

/** Liest Überschriften und Zahlen aus einem Bereich, wie Excel: Die längere Richtung sind die Rubriken. */
export function chartData(sheet: Sheet, value: ValueAt, area: Area): ChartData {
  const width = Math.min(area.right - area.left + 1, MAX_POINTS + 1)
  const height = Math.min(area.bottom - area.top + 1, MAX_POINTS + 1)
  const at = (c: number, r: number) => value(area.left + c, area.top + r)
  const label = (c: number, r: number) => shownText(sheet, value, area.left + c, area.top + r)
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)
  const words = (list: Value[]) => list.every((v) => typeof v !== 'number') && list.some((v) => typeof v === 'string' && v !== '')

  // Ist die linke obere Ecke leer, sind erste Zeile und erste Spalte Überschriften
  const corner = width > 1 && height > 1 && (at(0, 0) === null || at(0, 0) === '')
  const headCol = width > 1 && (corner || words(range(1, height).map((r) => at(0, r))))
  const headRow = height > 1 && (corner || words(range(headCol ? 1 : 0, width).map((c) => at(c, 0))))
  const cols = range(headCol ? 1 : 0, width)
  const rows = range(headRow ? 1 : 0, height)
  const byRows = rows.length < cols.length

  const points = byRows ? cols : rows
  const lines = (byRows ? rows : cols).slice(0, MAX_SERIES)
  const number = (c: number, r: number) => {
    const v = at(c, r)
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  return {
    categories: points.map((p, i) => (byRows ? (headRow ? label(p, 0) : String(i + 1)) : headCol ? label(0, p) : String(i + 1))),
    series: lines.map((line, i) => ({
      name: byRows ? (headCol ? label(0, line) : `Reihe ${i + 1}`) : headRow ? label(line, 0) : `Reihe ${i + 1}`,
      values: points.map((p) => (byRows ? number(p, line) : number(line, p)))
    }))
  }
}

// ---- Zellenformatvorlagen


/** Schlüssel, Name, Format. replace: ersetzt alle bisherigen Formate der Zelle. */
export const cellStyles: { key: string; label: string; style: Style; replace: boolean }[] = [
  { key: 'good', label: 'Gut', style: { fill: '#c6efce', color: '#006100' }, replace: true },
  { key: 'bad', label: 'Schlecht', style: { fill: '#ffc7ce', color: '#9c0006' }, replace: true },
  { key: 'neutral', label: 'Neutral', style: { fill: '#ffeb9c', color: '#9c5700' }, replace: true },
  { key: 'note', label: 'Hinweis', style: { fill: '#fff2cc', border: true }, replace: true },
  { key: 'title', label: 'Titel', style: { b: true, size: 20, color: '#1f3864' }, replace: true },
  { key: 'h1', label: 'Überschrift 1', style: { b: true, size: 15, color: '#1f3864' }, replace: true },
  { key: 'h2', label: 'Überschrift 2', style: { b: true, size: 13, color: '#1f3864' }, replace: true },
  { key: 'h3', label: 'Überschrift 3', style: { b: true, size: 11, color: '#1f3864' }, replace: true },
  { key: 'total', label: 'Summe', style: { b: true, border: true }, replace: true },
  { key: 'percent', label: 'Prozent', style: { format: 'percent' }, replace: false },
  { key: 'currency', label: 'Währung', style: { format: 'currency' }, replace: false },
  { key: 'standard', label: 'Standard', style: {}, replace: true }
]
