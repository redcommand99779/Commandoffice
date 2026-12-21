// Pivot-Tabelle: fasst die Zeilen einer Liste nach einer oder zwei Spalten zusammen
import { filterArea, shownText } from './features'
import { calculator, cellName } from './formula'
import type { Cell, Pivot, PivotFn, Workbook } from './model'

export const pivotFns: Record<PivotFn, string> = { sum: 'Summe', count: 'Anzahl', average: 'Mittelwert', max: 'Maximum', min: 'Minimum' }

const MAX_ROWS = 2000
const MAX_COLS = 90
const TOTAL = 'Gesamtergebnis'

type Group = { count: number; numbers: number; sum: number; min: number; max: number }
const empty = (): Group => ({ count: 0, numbers: 0, sum: 0, min: Infinity, max: -Infinity })

function add(group: Group, value: unknown) {
  if (value === null || value === '') return
  group.count++
  if (typeof value !== 'number') return
  group.numbers++
  group.sum += value
  group.min = Math.min(group.min, value)
  group.max = Math.max(group.max, value)
}

function result(group: Group, fn: PivotFn): number | null {
  if (fn === 'count') return group.count || null
  if (!group.numbers) return null
  return fn === 'sum' ? group.sum : fn === 'average' ? group.sum / group.numbers : fn === 'max' ? group.max : group.min
}

/** Die Zellen des Pivot-Blatts. null, wenn es das Quellblatt nicht mehr gibt. */
export function buildPivot(book: Workbook, pivot: Pivot): { cells: Record<string, Cell>; widths: Record<number, number> } | null {
  const index = book.sheets.findIndex((s) => s.name.toLowerCase() === pivot.sheet.toLowerCase())
  if (index < 0) return null
  const sheet = book.sheets[index]
  const calculate = calculator(book.sheets, book.names)
  const value = (col: number, row: number) => calculate(index, col, row)
  const area = filterArea(sheet, { area: pivot.area, excluded: {} })
  const text = (offset: number, row: number) => shownText(sheet, value, area.left + offset, row)

  const groups = new Map<string, Group>()
  const rowKeys = new Set<string>()
  const colKeys = new Set<string>()
  const key = (row: string | null, col: string | null) => JSON.stringify([row, col])
  const group = (row: string | null, col: string | null) => {
    const id = key(row, col)
    let found = groups.get(id)
    if (!found) groups.set(id, (found = empty()))
    return found
  }

  for (let row = area.top + 1; row <= area.bottom; row++) {
    // Ganz leere Zeilen zählen nicht mit
    if (text(pivot.row, row) === '' && text(pivot.value, row) === '') continue
    const r = text(pivot.row, row) || '(Leer)'
    const c = pivot.col === null ? null : text(pivot.col, row) || '(Leer)'
    if (!rowKeys.has(r) && rowKeys.size >= MAX_ROWS) continue
    if (c !== null && !colKeys.has(c) && colKeys.size >= MAX_COLS) continue
    rowKeys.add(r)
    if (c !== null) colKeys.add(c)
    const v = value(area.left + pivot.value, row)
    for (const target of c === null ? [group(r, null), group(null, null)] : [group(r, c), group(r, null), group(null, c), group(null, null)]) add(target, v)
  }

  const sorted = (set: Set<string>) => [...set].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
  const rows = sorted(rowKeys)
  const cols = sorted(colKeys)
  const cells: Record<string, Cell> = {}
  const head = { b: true, fill: '#ffe0f7' }
  const word = (t: string) => (t.startsWith('=') ? `'${t}` : t)
  const set = (col: number, row: number, v: string, s?: Cell['s']) => (cells[cellName(col, row)] = s ? { v, s } : { v })
  const number = (col: number, row: number, g: Group | undefined, bold: boolean) => {
    const n = g && result(g, pivot.fn)
    if (n === null || n === undefined) return
    set(col, row, String(Number(n.toPrecision(12))).replace('.', ','), bold ? { b: true } : undefined)
  }

  const title = `${pivotFns[pivot.fn]} von ${text(pivot.value, area.top)}`
  set(0, 0, word(text(pivot.row, area.top)), head)
  const heads = pivot.col === null ? [] : cols
  heads.forEach((c, i) => set(i + 1, 0, word(c), head))
  set(heads.length + 1, 0, pivot.col === null ? word(title) : TOTAL, head)
  rows.forEach((r, i) => {
    set(0, i + 1, word(r))
    heads.forEach((c, j) => number(j + 1, i + 1, groups.get(key(r, c)), false))
    number(heads.length + 1, i + 1, groups.get(key(r, null)), pivot.col !== null)
  })
  const last = rows.length + 1
  set(0, last, TOTAL, head)
  heads.forEach((c, j) => number(j + 1, last, groups.get(key(null, c)), true))
  number(heads.length + 1, last, groups.get(key(null, null)), true)
  // Bei zwei Feldern steht darunter, was gerechnet wurde
  if (pivot.col !== null) set(0, last + 1, word(title), { i: true })

  const widths: Record<number, number> = { 0: 150 }
  for (let i = 1; i <= heads.length + 1; i++) widths[i] = pivot.col === null ? 150 : 110
  return { cells, widths }
}
