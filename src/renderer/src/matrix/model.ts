// Die Arbeitsmappe von Matrix und alles, was man mit Zellbereichen macht.
// Nichts wird an Ort und Stelle geändert: Jede Änderung ergibt eine neue Mappe, daher geht „Rückgängig“ einfach.
import { calculator, cellName, colIndex, functions, lazy, mapRefs, readInput, shiftFormula, type Format, type Ref, type Value } from './formula'

export type Style = {
  b?: boolean
  i?: boolean
  u?: boolean
  font?: string
  size?: number
  color?: string
  fill?: string
  align?: 'left' | 'center' | 'right'
  /** Ohne Angabe steht der Inhalt unten */
  valign?: 'top' | 'middle'
  wrap?: boolean
  border?: boolean
  format?: Format
  decimals?: number
  /** Ein Link (Strg+Klick öffnet ihn) */
  link?: string
  /** Auf einem geschützten Blatt darf diese Zelle geändert werden */
  unlocked?: boolean
}
/** note: Kommentar an der Zelle, wandert beim Sortieren und Einfügen von Zeilen mit */
export type Cell = { v: string; s?: Style; note?: string }
/** Ein Rechteck aus Zellen, Grenzen eingeschlossen */
export type Area = { left: number; top: number; right: number; bottom: number }
export type ChartType = 'column' | 'bar' | 'line' | 'pie'
/** x, y, w, h in Punkten bei 100 % Zoom, gemessen ab der Zelle A1 */
export type Chart = { id: string; type: ChartType; area: Area; x: number; y: number; w: number; h: number; title: string }
/** Die erste Zeile des Bereichs ist die Überschrift; excluded: ausgeblendete Werte je Spalte */
export type Filter = { area: Area; excluded: Record<number, string[]> }
export type RuleKind = 'gt' | 'lt' | 'eq' | 'between' | 'contains' | 'duplicate' | 'bar'
export type RuleColor = 'red' | 'yellow' | 'green'
/** Bedingte Formatierung */
export type Rule = { area: Area; kind: RuleKind; a?: string; b?: string; color: RuleColor }
/** Auswahlliste: die Einträge stehen in items oder in den Zellen from */
export type DropList = { area: Area; items: string[]; from?: Area }
export type TableStyle = 'pink' | 'blue' | 'green' | 'gray'
/** „Als Tabelle formatieren“: die erste Zeile ist die Überschrift */
export type Table = { area: Area; style: TableStyle }
export type Page = {
  margin: 'normal' | 'wide' | 'narrow'
  orientation: 'auto' | 'portrait' | 'landscape'
  paper: 'A4' | 'A3' | 'A5'
  fit: 'width' | 'page' | 'none' | 'custom'
  /** Prozent, wenn fit `custom` ist */
  zoom?: number
  /** Die erste gedruckte Zeile steht auf jeder Seite */
  repeat?: boolean
  /** Seitenzahlen unten */
  numbers?: boolean
  grid: boolean
  headings: boolean
  /** Nur diesen Bereich drucken */
  area?: Area
}
export const defaultPage: Page = { margin: 'normal', orientation: 'auto', paper: 'A4', fit: 'width', grid: false, headings: false }
/** Ein kleines Diagramm in einer Zelle, gerechnet aus den Zahlen in data */
export type Spark = { col: number; row: number; data: Area; type: 'line' | 'column' }
export type ShapeKind = 'image' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'text' | 'ink'
/** Ein Bild, eine Form, ein Textfeld oder eine Zeichnung, frei auf dem Blatt (Bildpunkte, bei 100 % Zoom) */
export type Shape = {
  id: string
  kind: ShapeKind
  x: number
  y: number
  w: number
  h: number
  /** Bild als data:-Adresse */
  src?: string
  text?: string
  fill?: string
  stroke?: string
  width?: number
  /** Linie von links unten nach rechts oben */
  flip?: boolean
  /** Zeichnung: Punkte als x, y, x, y … zwischen 0 und 1 */
  points?: number[]
  /** Textmarker: durchscheinend */
  marker?: boolean
}
export type PivotFn = 'sum' | 'count' | 'average' | 'max' | 'min'
/** Woraus eine Pivot-Tabelle berechnet wird. row, col und value zählen die Spalten ab dem linken Rand von area. */
export type Pivot = { sheet: string; area: Area; row: number; col: number | null; value: number; fn: PivotFn }
export type Sheet = {
  name: string
  cells: Record<string, Cell>
  widths: Record<number, number>
  /** Eigene Zeilenhöhen in Punkten bei 100 % Zoom */
  heights?: Record<number, number>
  /** Von Hand ausgeblendete Zeilen und Spalten */
  hideRows?: number[]
  hideCols?: number[]
  /** Gruppierte Zeilen und Spalten, einklappbar */
  groups?: Group[]
  shapes?: Shape[]
  merges?: Area[]
  charts?: Chart[]
  filter?: Filter
  /** So viele Zeilen oben und Spalten links bleiben beim Scrollen stehen */
  freeze?: { rows: number; cols: number }
  rules?: Rule[]
  lists?: DropList[]
  tables?: Table[]
  page?: Page
  /** Dieses Blatt ist eine Pivot-Tabelle */
  pivot?: Pivot
  sparks?: Spark[]
  /** Geschützt: nur Zellen mit Style.unlocked lassen sich ändern */
  protected?: boolean
  /** Farbe des Registers und ausgeblendetes Blatt */
  color?: string
  hidden?: boolean
}
/** Ein Name für einen Bereich oder Wert; ref beginnt wie eine Formel mit = */
export type NameDef = { name: string; ref: string }
export type Workbook = { sheets: Sheet[]; names?: NameDef[] }

/** Darf das ein Name sein? Kein Zellbezug, keine Funktion, nur Buchstaben, Ziffern, _ und . */
export function nameProblem(name: string, taken: string[]): string | null {
  if (!/^[A-Za-zÄÖÜäöüß_][A-Za-z0-9ÄÖÜäöüß_.]*$/.test(name) || name.length > 60) return 'Ein Name beginnt mit einem Buchstaben und enthält nur Buchstaben, Ziffern, _ und Punkte.'
  if (/^[A-Za-z]{1,3}\d+$/.test(name) || /^[RrCcZzSs]\d*$/.test(name)) return 'Das sieht aus wie ein Zellbezug.'
  if (taken.some((n) => n.toLowerCase() === name.toLowerCase())) return 'Diesen Namen gibt es schon.'
  if (name.toUpperCase() in functions || name.toUpperCase() in lazy || ['WAHR', 'FALSCH', 'TRUE', 'FALSE'].includes(name.toUpperCase())) return 'Das ist der Name einer Funktion.'
  return null
}

export const ROWS = 10000
export const COLS = 100
export const ROW_HEIGHT = 22
export const COL_WIDTH = 88

/** Zeilen oder Spalten von from bis to, zusammen einklappbar */
export type Group = { axis: 'row' | 'col'; from: number; to: number; collapsed?: boolean }

/** Alle Zeilen oder Spalten, die gerade nicht zu sehen sind: ausgeblendete und eingeklappte */
export function hiddenLines(sheet: Sheet, axis: 'row' | 'col'): Set<number> {
  const set = new Set<number>(axis === 'row' ? sheet.hideRows : sheet.hideCols)
  for (const g of sheet.groups ?? []) if (g.axis === axis && g.collapsed) for (let n = g.from; n <= g.to; n++) set.add(n)
  return set
}

export function groupLines(sheet: Sheet, axis: 'row' | 'col', from: number, to: number): Sheet {
  const groups = sheet.groups ?? []
  if (groups.some((g) => g.axis === axis && g.from === from && g.to === to)) return sheet
  return { ...sheet, groups: [...groups, { axis, from, to }].slice(0, 200) }
}

/** Hebt alle Gruppen auf, die den Bereich berühren */
export function ungroupLines(sheet: Sheet, axis: 'row' | 'col', from: number, to: number): Sheet {
  const groups = sheet.groups?.filter((g) => !(g.axis === axis && g.from <= to && g.to >= from))
  return { ...sheet, groups: groups?.length ? groups : undefined }
}

/** Klappt Gruppen ein oder aus. at: nur Gruppen, die direkt vor dieser Zeile oder Spalte enden */
export function collapseGroups(sheet: Sheet, collapsed: boolean | 'toggle', axis?: 'row' | 'col', at?: number): Sheet {
  if (!sheet.groups) return sheet
  return {
    ...sheet,
    groups: sheet.groups.map((g) => ((axis === undefined || (g.axis === axis && g.to + 1 === at)) ? { ...g, collapsed: collapsed === 'toggle' ? !g.collapsed : collapsed } : g))
  }
}

/** Blendet Zeilen oder Spalten von from bis to aus oder ein */
export function setHidden(sheet: Sheet, axis: 'row' | 'col', from: number, to: number, hide: boolean): Sheet {
  const key = axis === 'row' ? 'hideRows' : 'hideCols'
  const kept = new Set(sheet[key] ?? [])
  for (let n = from; n <= to; n++) (hide ? kept.add(n) : kept.delete(n))
  const list = [...kept].sort((a, b) => a - b)
  return { ...sheet, [key]: list.length ? list : undefined }
}

/** Setzt die Höhe der Zeilen von top bis bottom. null: wieder automatisch. */
export function setHeight(sheet: Sheet, top: number, bottom: number, height: number | null): Sheet {
  const heights = { ...sheet.heights }
  for (let row = top; row <= bottom; row++) (height === null ? delete heights[row] : (heights[row] = height))
  return { ...sheet, heights: Object.keys(heights).length ? heights : undefined }
}

/** Entfernt doppelte Zeilen im Bereich. Die späteren Zeilen rücken nach oben, übrig bleibt Leeres. */
export function removeDuplicates(sheet: Sheet, area: Area, header: boolean): { sheet: Sheet; removed: number } {
  const first = area.top + (header ? 1 : 0)
  const seen = new Set<string>()
  const kept: number[] = []
  for (let row = first; row <= Math.min(area.bottom, first + 19999); row++) {
    const key = JSON.stringify(Array.from({ length: area.right - area.left + 1 }, (_, i) => (sheet.cells[cellName(area.left + i, row)]?.v ?? '').toLowerCase()))
    if (seen.has(key)) continue
    seen.add(key)
    kept.push(row)
  }
  const last = Math.min(area.bottom, first + 19999)
  const changes: [string, Cell | undefined][] = []
  for (let row = first; row <= last; row++) {
    const from = kept[row - first]
    for (let col = area.left; col <= area.right; col++) {
      const cell = from === undefined ? undefined : sheet.cells[cellName(col, from)]
      changes.push([cellName(col, row), cell && { ...cell, v: shiftFormula(cell.v, 0, row - from) }])
    }
  }
  return { sheet: withCells(sheet, changes), removed: last - first + 1 - kept.length }
}

/** Teilt den Text der ersten Spalte des Bereichs an einem Trennzeichen auf die Spalten rechts daneben auf */
export function splitText(sheet: Sheet, area: Area, separator: string): Sheet {
  const changes: [string, Cell | undefined][] = []
  for (let row = area.top; row <= Math.min(area.bottom, area.top + 4999); row++) {
    const source = sheet.cells[cellName(area.left, row)]
    if (!source || source.v.startsWith('=')) continue
    source.v.split(separator).forEach((part, i) => {
      const col = area.left + i
      if (col >= COLS) return
      const key = cellName(col, row)
      changes.push([key, { ...sheet.cells[key], v: part.trim() }])
    })
  }
  return withCells(sheet, changes)
}

export const newSheet = (name: string): Sheet => ({ name, cells: {}, widths: {} })
export const newWorkbook = (): Workbook => ({ sheets: [newSheet('Tabelle1')] })

export const position = (key: string) => {
  const [, col, row] = key.match(/^([A-Z]+)(\d+)$/)!
  return { col: colIndex(col), row: Number(row) - 1 }
}

export const areaOf = (a: { col: number; row: number }, b: { col: number; row: number }): Area => ({
  left: Math.min(a.col, b.col),
  top: Math.min(a.row, b.row),
  right: Math.max(a.col, b.col),
  bottom: Math.max(a.row, b.row)
})

export const inside = (area: Area, col: number, row: number) => col >= area.left && col <= area.right && row >= area.top && row <= area.bottom
export const overlaps = (a: Area, b: Area) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom
export const sameArea = (a: Area, b: Area) => a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom

/** Die verbundene Zelle, in der die Stelle liegt */
export const mergeAt = (sheet: Sheet, col: number, row: number) => sheet.merges?.find((m) => inside(m, col, row))

/** Vergrößert eine Markierung, bis sie keine verbundene Zelle mehr zerschneidet */
export function expand(sheet: Sheet, area: Area): Area {
  let result = area
  for (let grown = true; grown; ) {
    grown = false
    for (const m of sheet.merges ?? []) {
      if (!overlaps(m, result)) continue
      const next = { left: Math.min(m.left, result.left), top: Math.min(m.top, result.top), right: Math.max(m.right, result.right), bottom: Math.max(m.bottom, result.bottom) }
      if (!sameArea(next, result)) ((result = next), (grown = true))
    }
  }
  return result
}

/** Verbindet den Bereich. Nur der erste Inhalt bleibt erhalten, wie in Excel. */
export function merge(sheet: Sheet, area: Area): Sheet {
  const first = used(sheet, area)
    .filter((c) => c.cell.v !== '')
    .sort((a, b) => a.row - b.row || a.col - b.col)[0]
  const top = cellName(area.left, area.top)
  const changes: [string, Cell | undefined][] = used(sheet, area).map(({ key, cell }) => [key, { ...cell, v: '' }])
  changes.push([top, { v: first?.cell.v ?? '', note: first?.cell.note ?? sheet.cells[top]?.note, s: { ...sheet.cells[top]?.s, ...first?.cell.s, align: 'center' } }])
  return { ...withCells(sheet, changes), merges: [...(sheet.merges ?? []).filter((m) => !overlaps(m, area)), area] }
}

export const unmerge = (sheet: Sheet, area: Area): Sheet => ({ ...sheet, merges: (sheet.merges ?? []).filter((m) => !overlaps(m, area)) })

/** Die belegten Zellen eines Bereichs. Auch bei ganzen Spalten schnell. */
export function used(sheet: Sheet, area: Area) {
  return Object.keys(sheet.cells)
    .map((key) => ({ key, ...position(key), cell: sheet.cells[key] }))
    .filter((c) => inside(area, c.col, c.row))
}

/** Das Rechteck, in dem überhaupt etwas steht */
export function extent(sheet: Sheet): Area {
  const all = Object.keys(sheet.cells).filter((key) => sheet.cells[key].v !== '').map(position)
  return { left: 0, top: 0, right: all.reduce((max, c) => Math.max(max, c.col), 0), bottom: all.reduce((max, c) => Math.max(max, c.row), 0) }
}

/** Markierte ganze Zeilen und Spalten werden für das Ändern auf das Benutzte begrenzt */
export function bounded(sheet: Sheet, area: Area): Area {
  const end = extent(sheet)
  return {
    ...area,
    right: area.right === COLS - 1 ? Math.max(area.left, end.right) : area.right,
    bottom: area.bottom === ROWS - 1 ? Math.max(area.top, end.bottom) : area.bottom
  }
}

const tidy = (cell: Cell): Cell | undefined => {
  const style = cell.s && Object.fromEntries(Object.entries(cell.s).filter(([, v]) => v !== undefined && v !== false))
  const note = cell.note ? { note: cell.note } : undefined
  if (style && Object.keys(style).length) return { v: cell.v, s: style, ...note }
  return cell.v === '' && !note ? undefined : { v: cell.v, ...note }
}

/** Ersetzt Zellen; leere Zellen ohne Formatierung verschwinden */
export function withCells(sheet: Sheet, changes: Iterable<readonly [string, Cell | undefined]>): Sheet {
  const cells = { ...sheet.cells }
  for (const [key, cell] of changes) {
    const next = cell && tidy(cell)
    if (next) cells[key] = next
    else delete cells[key]
  }
  return { ...sheet, cells }
}

export function setValue(sheet: Sheet, col: number, row: number, v: string): Sheet {
  const key = cellName(col, row)
  return withCells(sheet, [[key, { ...sheet.cells[key], v }]])
}

/** Ändert die Formatierung aller Zellen im Bereich, auch der leeren */
export function setStyle(sheet: Sheet, area: Area, patch: Style): Sheet {
  const changes: [string, Cell][] = []
  // Bei sehr großen Markierungen (ganze Spalten) nur bis zum Ende des Benutzten
  const size = (area.right - area.left + 1) * (area.bottom - area.top + 1)
  const limit = size > 20000 ? bounded(sheet, area) : area
  for (let row = limit.top; row <= limit.bottom; row++)
    for (let col = limit.left; col <= limit.right; col++) {
      const key = cellName(col, row)
      const cell = sheet.cells[key] ?? { v: '' }
      changes.push([key, { ...cell, s: { ...cell.s, ...patch } }])
    }
  return withCells(sheet, changes)
}

export function clear(sheet: Sheet, area: Area, what: 'values' | 'styles' | 'all', hidden?: Set<number>): Sheet {
  return withCells(
    sheet,
    used(sheet, area).filter((c) => !hidden?.has(c.row)).map(({ key, cell }) => [key, what === 'values' ? { ...cell, v: '' } : what === 'styles' ? { v: cell.v, note: cell.note } : undefined] as const)
  )
}

export type Block = { cols: number; rows: number; cells: (Cell | undefined)[][]; from: { col: number; row: number } }

/** hidden: ausgefilterte Zeilen, sie werden nicht mitkopiert */
export function copyBlock(sheet: Sheet, area: Area, hidden?: Set<number>): Block {
  const limit = bounded(sheet, area)
  const rows = Array.from({ length: limit.bottom - limit.top + 1 }, (_, r) => limit.top + r).filter((row) => !hidden?.has(row))
  const cells = rows.map((row) => Array.from({ length: limit.right - limit.left + 1 }, (_, c) => sheet.cells[cellName(limit.left + c, row)]))
  return { cols: cells[0].length, rows: cells.length, cells, from: { col: limit.left, row: limit.top } }
}

/** Fügt ein kopiertes Rechteck ein. Ist die Markierung ein Vielfaches davon, wird sie ganz gefüllt. */
export function pasteBlock(sheet: Sheet, block: Block, target: Area): { sheet: Sheet; area: Area } {
  const width = target.right - target.left + 1
  const height = target.bottom - target.top + 1
  const cols = width % block.cols === 0 && width <= 100 ? width : block.cols
  const rows = height % block.rows === 0 && height <= 5000 ? height : block.rows
  const changes: [string, Cell | undefined][] = []
  for (let r = 0; r < rows && target.top + r < ROWS; r++)
    for (let c = 0; c < cols && target.left + c < COLS; c++) {
      const cell = block.cells[r % block.rows][c % block.cols]
      const col = target.left + c
      const row = target.top + r
      const moved = cell && { ...cell, v: shiftFormula(cell.v, col - (block.from.col + (c % block.cols)), row - (block.from.row + (r % block.rows))) }
      changes.push([cellName(col, row), moved])
    }
  return { sheet: withCells(sheet, changes), area: { left: target.left, top: target.top, right: Math.min(COLS, target.left + cols) - 1, bottom: Math.min(ROWS, target.top + rows) - 1 } }
}

/**
 * Ausfüllen: setzt den Ausgangsbereich nach unten oder rechts fort.
 * Zwei oder mehr Zahlen werden als Reihe weitergezählt, alles andere wird wiederholt.
 */
export function fill(sheet: Sheet, source: Area, target: Area): Sheet {
  const down = target.bottom > source.bottom || target.top < source.top
  const changes: [string, Cell | undefined][] = []
  const lines = down ? source.right - source.left + 1 : source.bottom - source.top + 1
  const length = down ? source.bottom - source.top + 1 : source.right - source.left + 1
  const from = down ? source.top : source.left
  const first = down ? target.top : target.left
  const last = down ? target.bottom : target.right
  for (let line = 0; line < lines; line++) {
    const at = (i: number) => (down ? { col: source.left + line, row: i } : { col: i, row: source.top + line })
    const cells = Array.from({ length }, (_, i) => sheet.cells[cellName(at(from + i).col, at(from + i).row)])
    const numbers = cells.map((c) => (c && c.v[0] !== '=' ? readInput(c.v).value : null))
    const series = length > 1 && numbers.every((n) => typeof n === 'number')
    const step = series ? ((numbers[length - 1] as number) - (numbers[0] as number)) / (length - 1) : 0
    for (let i = first; i <= last; i++) {
      if (i >= from && i < from + length) continue
      const index = (((i - from) % length) + length) % length
      const cell = cells[index]
      const offset = i - (from + index)
      let v = cell ? shiftFormula(cell.v, down ? 0 : offset, down ? offset : 0) : ''
      if (series) {
        const next = Number(((numbers[0] as number) + step * (i - from)).toPrecision(12))
        const format = readInput(cells[0]!.v).format
        v = format === 'date' ? new Date(Date.UTC(1899, 11, 30) + next * 86400000).toLocaleDateString('de-DE', { timeZone: 'UTC' }) : format === 'percent' ? `${String(Number((next * 100).toPrecision(12))).replace('.', ',')}%` : format === 'currency' ? `${String(next).replace('.', ',')} €` : String(next).replace('.', ',')
      }
      changes.push([cellName(at(i).col, at(i).row), cell && { ...cell, v }])
    }
  }
  return withCells(sheet, changes)
}

/** Sortiert die Zeilen eines Bereichs nach einer Spalte; die Zellen wandern mit */
export function sortRows(book: Workbook, index: number, area: Area, column: number, descending: boolean): Sheet {
  const sheet = book.sheets[index]
  const value = calculator(book.sheets, book.names)
  const rank = (v: Value) => (v === null || v === '' ? 3 : typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2)
  const rows = Array.from({ length: area.bottom - area.top + 1 }, (_, i) => ({ row: area.top + i, key: value(index, column, area.top + i) }))
  rows.sort((a, b) => {
    // Leere Zellen stehen immer unten
    if (rank(a.key) === 3 || rank(b.key) === 3) return rank(a.key) - rank(b.key)
    const c = rank(a.key) - rank(b.key) || (typeof a.key === 'number' ? a.key - (b.key as number) : String(a.key).localeCompare(String(b.key), 'de', { numeric: true }))
    return descending ? -c : c
  })
  const changes: [string, Cell | undefined][] = []
  rows.forEach((entry, i) => {
    for (let col = area.left; col <= area.right; col++) {
      const cell = sheet.cells[cellName(col, entry.row)]
      changes.push([cellName(col, area.top + i), cell && { ...cell, v: shiftFormula(cell.v, 0, area.top + i - entry.row) }])
    }
  })
  return withCells(sheet, changes)
}

/** Der zusammenhängende Datenblock um eine Zelle */
export function region(sheet: Sheet, col: number, row: number): Area {
  const area = { left: col, right: col, top: row, bottom: row }
  const filled = (c: number, r: number) => (sheet.cells[cellName(c, r)]?.v ?? '') !== ''
  const rowHas = (r: number) => r >= 0 && r < ROWS && Array.from({ length: area.right - area.left + 3 }, (_, i) => area.left - 1 + i).some((c) => c >= 0 && filled(c, r))
  const colHas = (c: number) => c >= 0 && c < COLS && Array.from({ length: area.bottom - area.top + 3 }, (_, i) => area.top - 1 + i).some((r) => r >= 0 && filled(c, r))
  for (let grown = true; grown; ) {
    grown = false
    if (rowHas(area.top - 1)) (area.top--, (grown = true))
    if (rowHas(area.bottom + 1)) (area.bottom++, (grown = true))
    if (colHas(area.left - 1)) (area.left--, (grown = true))
    if (colHas(area.right + 1)) (area.right++, (grown = true))
  }
  return area
}

/** Wohin ein Bereich rückt, wenn Zeilen oder Spalten dazukommen oder wegfallen. null: ganz gelöscht. */
export function shiftArea(area: Area, axis: 'row' | 'col', at: number, count: number): Area | null {
  const [from, to, limit] = axis === 'row' ? (['top', 'bottom', ROWS] as const) : (['left', 'right', COLS] as const)
  let low = area[from]
  let high = area[to]
  if (count > 0) {
    if (at <= low) ((low += count), (high += count))
    else if (at <= high) high += count
  } else {
    const end = at - count - 1
    if (end < low) ((low += count), (high += count))
    else if (at <= high) ((high = high > end ? high + count : at - 1), (low = Math.min(low, at)))
  }
  return high < low || low >= limit ? null : { ...area, [from]: low, [to]: Math.min(high, limit - 1) }
}

/** Passt alles an, was außer den Zellen an Bereichen auf dem Blatt hängt */
function shiftExtras(sheet: Sheet, axis: 'row' | 'col', at: number, count: number): Sheet {
  const moved = <T extends { area: Area }>(list: T[] | undefined) =>
    list?.flatMap((item) => {
      const area = shiftArea(item.area, axis, at, count)
      return area ? [{ ...item, area }] : []
    })
  const merges = sheet.merges?.flatMap((m) => {
    const area = shiftArea(m, axis, at, count)
    return area && (area.right > area.left || area.bottom > area.top) ? [area] : []
  })
  let filter = sheet.filter
  if (filter) {
    // Verschwindet die Überschrift, verschwindet auch der Filter
    const head = shiftArea({ ...filter.area, bottom: filter.area.top }, axis, at, count)
    const area = shiftArea(filter.area, axis, at, count)
    const excluded: Record<number, string[]> = {}
    for (const [key, values] of Object.entries(filter.excluded)) {
      const col = Number(key)
      const next = axis === 'row' ? col : shiftArea({ left: col, right: col, top: 0, bottom: 0 }, axis, at, count)?.left
      if (next !== undefined) excluded[next] = values
    }
    filter = head && area ? { area, excluded } : undefined
  }
  const frozen = axis === 'row' ? sheet.freeze?.rows : sheet.freeze?.cols
  const freeze = sheet.freeze && frozen !== undefined && at < frozen ? { ...sheet.freeze, [axis === 'row' ? 'rows' : 'cols']: Math.max(0, frozen + Math.max(count, at - frozen)) } : sheet.freeze
  const lists = moved(sheet.lists)?.map((list) => (list.from ? { ...list, from: shiftArea(list.from, axis, at, count) ?? undefined } : list))
  const page = sheet.page?.area ? { ...sheet.page, area: shiftArea(sheet.page.area, axis, at, count) ?? undefined } : sheet.page
  const groups = sheet.groups?.flatMap((g) => {
    if (g.axis !== axis) return [g]
    const shifted = shiftArea(axis === 'row' ? { left: 0, right: 0, top: g.from, bottom: g.to } : { left: g.from, right: g.to, top: 0, bottom: 0 }, axis, at, count)
    return shifted ? [{ ...g, from: axis === 'row' ? shifted.top : shifted.left, to: axis === 'row' ? shifted.bottom : shifted.right }] : []
  })
  const sparks = sheet.sparks?.flatMap((spark) => {
    const where = shiftArea({ left: spark.col, right: spark.col, top: spark.row, bottom: spark.row }, axis, at, count)
    const data = shiftArea(spark.data, axis, at, count)
    return where && data ? [{ ...spark, col: where.left, row: where.top, data }] : []
  })
  return { ...sheet, merges, charts: moved(sheet.charts), rules: moved(sheet.rules), tables: moved(sheet.tables), lists, page, sparks, groups, filter, freeze }
}

/** Pivot-Tabellen, die aus dem geänderten Blatt rechnen, behalten ihre Quelle */
function shiftPivot(sheet: Sheet, source: string, axis: 'row' | 'col', at: number, count: number): Sheet {
  if (sheet.pivot?.sheet.toLowerCase() !== source) return sheet
  const area = shiftArea(sheet.pivot.area, axis, at, count)
  if (!area) return { ...sheet, pivot: undefined }
  // Die Felder zählen ab dem linken Rand, eingefügte Spalten davor verschieben nichts
  const field = (offset: number) => {
    const col = sheet.pivot!.area.left + offset
    const next = axis === 'row' ? col : (shiftArea({ left: col, right: col, top: 0, bottom: 0 }, axis, at, count)?.left ?? area.left)
    return Math.max(0, Math.min(area.right - area.left, next - area.left))
  }
  return { ...sheet, pivot: { ...sheet.pivot, area, row: field(sheet.pivot.row), col: sheet.pivot.col === null ? null : field(sheet.pivot.col), value: field(sheet.pivot.value) } }
}

/**
 * Zeilen oder Spalten einfügen (count > 0) oder löschen (count < 0), ab der Stelle at.
 * Alle Formeln der Mappe, die auf dieses Blatt zeigen, werden angepasst.
 */
export function shiftLines(book: Workbook, index: number, axis: 'row' | 'col', at: number, count: number): Workbook {
  const name = book.sheets[index].name.toLowerCase()
  const limit = axis === 'row' ? ROWS : COLS
  const move = (n: number) => (n < at ? n : count < 0 && n < at - count ? null : n + count)

  const adjust = (ref: Ref, other: Ref | null, end: boolean): Ref | null => {
    const n = ref[axis]
    if (n < 0) return ref
    let next = move(n)
    // Liegt nur ein Ende eines Bereichs in den gelöschten Zeilen, rückt es an den Rand
    if (next === null && other && move(other[axis]) !== null) next = end ? at - 1 : at
    return next === null || next < 0 ? null : { ...ref, [axis]: next }
  }

  const sheets = book.sheets.map((sheet, i) => {
    const cells: Record<string, Cell> = {}
    for (const [key, cell] of Object.entries(sheet.cells)) {
      let { col, row } = position(key)
      if (i === index) {
        const next = move(axis === 'row' ? row : col)
        if (next === null || next >= limit) continue
        if (axis === 'row') row = next
        else col = next
      }
      const v = mapRefs(cell.v, (token) => {
        const target = token.sheet === null ? i === index : token.sheet.toLowerCase() === name
        if (!target) return token
        const a = adjust(token.a, token.b, false)
        const b = token.b && adjust(token.b, token.a, true)
        return a && (!token.b || b) ? { sheet: token.sheet, a, b: b || null } : null
      })
      cells[cellName(col, row)] = { ...cell, v }
    }
    if (i !== index) return shiftPivot({ ...sheet, cells }, name, axis, at, count)
    const shifted = shiftExtras(sheet, axis, at, count)
    const moveList = (list: number[] | undefined) => {
      const next = list?.flatMap((n) => {
        const m = move(n)
        return m === null || m >= limit ? [] : [m]
      })
      return next?.length ? next : undefined
    }
    if (axis !== 'col') {
      const heights: Record<number, number> = {}
      for (const [row, height] of Object.entries(sheet.heights ?? {})) {
        const next = move(Number(row))
        if (next !== null && next < limit) heights[next] = height
      }
      return { ...shifted, cells, hideRows: moveList(sheet.hideRows), heights: Object.keys(heights).length ? heights : undefined }
    }
    const widths: Record<number, number> = {}
    for (const [col, width] of Object.entries(sheet.widths)) {
      const next = move(Number(col))
      if (next !== null) widths[next] = width
    }
    return { ...shifted, cells, widths, hideCols: moveList(sheet.hideCols) }
  })
  const names = book.names?.map((n) => ({ ...n, ref: mapRefs(n.ref, (token) => {
    const target = token.sheet !== null && token.sheet.toLowerCase() === name
    if (!target) return token
    const a = adjust(token.a, token.b, false)
    const b = token.b && adjust(token.b, token.a, true)
    return a && (!token.b || b) ? { sheet: token.sheet, a, b: b || null } : null
  }) }))
  return { sheets, names }
}

export function renameSheet(book: Workbook, index: number, name: string): Workbook {
  const old = book.sheets[index].name.toLowerCase()
  return {
    names: book.names?.map((n) => ({ ...n, ref: mapRefs(n.ref, (t) => (t.sheet?.toLowerCase() === old ? { sheet: name, a: t.a, b: t.b } : t)) })),
    sheets: book.sheets.map((sheet, i) => ({
      ...sheet,
      name: i === index ? name : sheet.name,
      pivot: sheet.pivot?.sheet.toLowerCase() === old ? { ...sheet.pivot, sheet: name } : sheet.pivot,
      cells: Object.fromEntries(
        Object.entries(sheet.cells).map(([key, cell]) => [key, { ...cell, v: mapRefs(cell.v, (t) => (t.sheet?.toLowerCase() === old ? { sheet: name, a: t.a, b: t.b } : t)) }])
      )
    }))
  }
}

/** Verbundene Zellen, Diagramme, Filter, Fixierung und Regeln aus einer Datei, geprüft */
function extras(data: any): Partial<Sheet> {
  const whole = (n: unknown, limit: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < limit
  const area = (a: any): Area | null =>
    a && whole(a.left, COLS) && whole(a.right, COLS) && whole(a.top, ROWS) && whole(a.bottom, ROWS) && a.left <= a.right && a.top <= a.bottom ? { left: a.left, top: a.top, right: a.right, bottom: a.bottom } : null
  const list = (value: unknown): any[] => (Array.isArray(value) ? value.slice(0, 500) : [])
  const size = (n: unknown, low: number, high: number, other: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : other)
  const result: Partial<Sheet> = {}

  const hidden = (value: unknown, limit: number) => [...new Set(list(Array.isArray(value) ? value.slice(0, 20000) : []).filter((n) => whole(n, limit)))].sort((a, b) => a - b) as number[]
  const hideRows = hidden(data?.hideRows, ROWS)
  if (hideRows.length) result.hideRows = hideRows
  const hideCols = hidden(data?.hideCols, COLS)
  if (hideCols.length) result.hideCols = hideCols
  const heights: Record<number, number> = {}
  for (const [row, height] of Object.entries(data?.heights ?? {}).slice(0, 20000)) if (whole(Number(row), ROWS) && typeof height === 'number') heights[Number(row)] = size(height, 8, 400, ROW_HEIGHT)
  if (Object.keys(heights).length) result.heights = heights

  const merges: Area[] = []
  for (const entry of list(data?.merges)) {
    const a = area(entry)
    // Überlappende Verbindungen gibt es nicht
    if (a && (a.right - a.left + 1) * (a.bottom - a.top + 1) <= 5000 && !merges.some((m) => overlaps(m, a))) merges.push(a)
  }
  if (merges.length) result.merges = merges

  const charts = list(data?.charts).flatMap((c, i): Chart[] => {
    const a = area(c?.area)
    if (!a || !['column', 'bar', 'line', 'pie'].includes(c.type)) return []
    return [{ id: `c${i}-${a.top}-${a.left}`, type: c.type, area: a, x: size(c.x, 0, 20000, 0), y: size(c.y, 0, 100000, 0), w: size(c.w, 160, 1600, 420), h: size(c.h, 120, 1200, 260), title: typeof c.title === 'string' ? c.title.slice(0, 200) : '' }]
  })
  if (charts.length) result.charts = charts

  const filtered = area(data?.filter?.area)
  if (filtered) {
    const excluded: Record<number, string[]> = {}
    for (const [col, values] of Object.entries(data.filter.excluded ?? {})) if (Array.isArray(values)) excluded[Number(col)] = values.filter((v) => typeof v === 'string')
    result.filter = { area: filtered, excluded }
  }

  const { rows, cols } = data?.freeze ?? {}
  if (whole(rows, 100) && whole(cols, 26) && (rows || cols)) result.freeze = { rows, cols }

  const rules = list(data?.rules).flatMap((r): Rule[] => {
    const a = area(r?.area)
    if (!a || !['gt', 'lt', 'eq', 'between', 'contains', 'duplicate', 'bar'].includes(r.kind)) return []
    const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : undefined)
    return [{ area: a, kind: r.kind, a: text(r.a), b: text(r.b), color: ['red', 'yellow', 'green'].includes(r.color) ? r.color : 'red' }]
  })
  if (rules.length) result.rules = rules

  const lists = list(data?.lists).flatMap((l): DropList[] => {
    const a = area(l?.area)
    if (!a) return []
    const items = list(l.items).filter((v) => typeof v === 'string').map((v: string) => v.slice(0, 200))
    const from = area(l.from)
    return items.length || from ? [{ area: a, items, ...(from && { from }) }] : []
  })
  if (lists.length) result.lists = lists

  const tables = list(data?.tables).flatMap((t): Table[] => {
    const a = area(t?.area)
    return a ? [{ area: a, style: ['pink', 'blue', 'green', 'gray'].includes(t.style) ? t.style : 'pink' }] : []
  })
  if (tables.length) result.tables = tables

  const sparks = list(data?.sparks).flatMap((s): Spark[] => {
    const d = area(s?.data)
    return d && whole(s.col, COLS) && whole(s.row, ROWS) && ['line', 'column'].includes(s.type) ? [{ col: s.col, row: s.row, data: d, type: s.type }] : []
  })
  if (sparks.length) result.sparks = sparks
  if (data?.protected === true) result.protected = true
  const hex = (c: unknown) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined)
  const shapes = list(data?.shapes).flatMap((s): Shape[] => {
    if (!s || typeof s.id !== 'string' || !/^[\w-]{1,40}$/.test(s.id) || !['image', 'rect', 'ellipse', 'line', 'arrow', 'text', 'ink'].includes(s.kind)) return []
    const src = typeof s.src === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(s.src) && s.src.length < 14_000_000 ? s.src : undefined
    if (s.kind === 'image' && !src) return []
    const points = Array.isArray(s.points) && s.points.length >= 4 && s.points.length <= 20000 && s.points.every((n: unknown) => typeof n === 'number' && n >= 0 && n <= 1) ? (s.points as number[]) : undefined
    if (s.kind === 'ink' && !points) return []
    return [{
      id: s.id,
      kind: s.kind,
      x: size(s.x, 0, 100000, 0),
      y: size(s.y, 0, 100000, 0),
      w: size(s.w, 4, 4000, 100),
      h: size(s.h, 4, 4000, 100),
      src: s.kind === 'image' ? src : undefined,
      text: typeof s.text === 'string' ? s.text.slice(0, 2000) : undefined,
      fill: hex(s.fill),
      stroke: hex(s.stroke),
      width: size(s.width, 1, 40, 2),
      flip: s.flip === true,
      points: s.kind === 'ink' ? points : undefined,
      marker: s.marker === true
    }]
  })
  if (shapes.length) result.shapes = shapes
  const groups = list(data?.groups).flatMap((g): Group[] => ((g?.axis === 'row' || g?.axis === 'col') && whole(g.from, g.axis === 'row' ? ROWS : COLS) && whole(g.to, g.axis === 'row' ? ROWS : COLS) && g.from <= g.to ? [{ axis: g.axis, from: g.from, to: g.to, collapsed: g.collapsed === true }] : []))
  if (groups.length) result.groups = groups
  if (typeof data?.color === 'string' && /^#[0-9a-f]{6}$/i.test(data.color)) result.color = data.color
  if (data?.hidden === true) result.hidden = true

  const page = data?.page
  if (page && typeof page === 'object') {
    const one = <T extends string>(value: unknown, allowed: T[]): T => (allowed.includes(value as T) ? (value as T) : allowed[0])
    const printed = area(page.area)
    result.page = {
      margin: one(page.margin, ['normal', 'wide', 'narrow']),
      orientation: one(page.orientation, ['auto', 'portrait', 'landscape']),
      paper: one(page.paper, ['A4', 'A3', 'A5']),
      fit: one(page.fit, ['width', 'page', 'none', 'custom']),
      ...(page.fit === 'custom' && { zoom: size(page.zoom, 25, 400, 100) }),
      repeat: page.repeat === true,
      numbers: page.numbers === true,
      grid: page.grid === true,
      headings: page.headings === true,
      ...(printed && { area: printed })
    }
  }

  const pivot = data?.pivot
  const source = area(pivot?.area)
  if (source && typeof pivot.sheet === 'string') {
    const width = source.right - source.left + 1
    const field = (n: unknown): n is number => whole(n, width)
    if (field(pivot.row) && field(pivot.value) && (pivot.col === null || field(pivot.col)) && ['sum', 'count', 'average', 'max', 'min'].includes(pivot.fn))
      result.pivot = { sheet: pivot.sheet.slice(0, 31), area: source, row: pivot.row, col: pivot.col, value: pivot.value, fn: pivot.fn }
  }
  return result
}

/** Macht aus beliebigen Daten aus einer Datei eine gültige Mappe */
export function normalizeWorkbook(value: unknown): Workbook {
  const data = value as Partial<Workbook> | null
  if (!data || !Array.isArray(data.sheets) || !data.sheets.length) throw new Error('Keine Arbeitsmappe')
  const color = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : undefined)
  const style = (s: any): Style | undefined =>
    s && typeof s === 'object'
      ? {
          b: s.b === true,
          i: s.i === true,
          u: s.u === true,
          wrap: s.wrap === true,
          border: s.border === true,
          font: typeof s.font === 'string' && /^[\w ]{1,40}$/.test(s.font) ? s.font : undefined,
          size: typeof s.size === 'number' && s.size >= 6 && s.size <= 72 ? s.size : undefined,
          color: color(s.color),
          fill: color(s.fill),
          align: ['left', 'center', 'right'].includes(s.align) ? s.align : undefined,
          valign: ['top', 'middle'].includes(s.valign) ? s.valign : undefined,
          format: ['standard', 'number', 'currency', 'percent', 'date', 'text'].includes(s.format) ? s.format : undefined,
          decimals: Number.isInteger(s.decimals) && s.decimals >= 0 && s.decimals <= 10 ? s.decimals : undefined,
          link: typeof s.link === 'string' && /^(https?:\/\/|mailto:)/i.test(s.link) && s.link.length < 2000 ? s.link : undefined,
          unlocked: s.unlocked === true
        }
      : undefined
  const names = (Array.isArray(data.names) ? data.names.slice(0, 500) : []).flatMap((n: any): NameDef[] =>
    n && typeof n.name === 'string' && typeof n.ref === 'string' && n.ref.startsWith('=') && n.ref.length < 500 && !nameProblem(n.name, []) ? [{ name: n.name, ref: n.ref }] : []
  )
  return {
    ...(names.length && { names }),
    sheets: data.sheets.map((sheet: any, i) => {
      const cells: Record<string, Cell> = {}
      for (const [key, cell] of Object.entries<any>(sheet?.cells ?? {})) {
        if (!/^[A-Z]{1,2}[1-9]\d{0,4}$/.test(key) || typeof cell?.v !== 'string') continue
        const next = tidy({ v: cell.v.slice(0, 32000), s: style(cell.s), note: typeof cell.note === 'string' ? cell.note.slice(0, 4000) : undefined })
        if (next) cells[key] = next
      }
      const widths: Record<number, number> = {}
      for (const [col, width] of Object.entries(sheet?.widths ?? {})) if (typeof width === 'number') widths[Number(col)] = Math.min(600, Math.max(24, width))
      const name = typeof sheet?.name === 'string' && sheet.name ? sheet.name.slice(0, 31) : `Tabelle${i + 1}`
      return { name, cells, widths, ...extras(sheet) }
    })
  }
}

/**
 * Zielwertsuche: ändert die Zelle change, bis die Formel in target den Wert goal ergibt.
 * Gibt den gefundenen Wert zurück oder null, wenn es keine Lösung gibt.
 */
export function goalSeek(book: Workbook, index: number, target: { col: number; row: number }, goal: number, change: { col: number; row: number }): number | null {
  const key = cellName(change.col, change.row)
  const original = book.sheets[index].cells[key]
  const text = (x: number) => Number(x.toPrecision(15)).toFixed(10).replace(/\.?0+$/, '').replace('.', ',')
  const miss = (x: number): number | null => {
    const sheets = book.sheets.map((s, i) => (i === index ? withCells(s, [[key, { ...original, v: text(x) }]]) : s))
    const v = calculator(sheets, book.names)(index, target.col, target.row)
    return typeof v === 'number' && Number.isFinite(v) ? v - goal : null
  }
  const start = readInput(original?.v ?? '').value
  let x0 = typeof start === 'number' ? start : 0
  let x1 = x0 + (Math.abs(x0) > 1 ? Math.abs(x0) * 0.1 : 1)
  let f0 = miss(x0)
  if (f0 === null) return null
  const close = (f: number) => Math.abs(f) <= 1e-9 * Math.max(1, Math.abs(goal))
  if (close(f0)) return x0
  for (let i = 0; i < 80; i++) {
    const f1 = miss(x1)
    if (f1 === null) return null
    if (close(f1)) return Number(x1.toPrecision(12))
    if (f1 === f0) return null
    const x2: number = x1 - (f1 * (x1 - x0)) / (f1 - f0)
    if (!Number.isFinite(x2) || Math.abs(x2) > 1e15) return null
    x0 = x1
    f0 = f1
    x1 = x2
  }
  return null
}
