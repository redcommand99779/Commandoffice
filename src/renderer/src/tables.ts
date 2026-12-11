import { Extension, type Editor } from '@tiptap/react'
import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import { Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import { CellSelection, TableMap, mergeCells, selectedRect, selectionCell } from '@tiptap/pm/tables'
import type { EditorView } from '@tiptap/pm/view'

// Tabellenformat wie in Word: Vorlagen und Optionen der ganzen Tabelle, Rahmen, Schattierung,
// Ausrichtung und Größe von Zellen, Zeilen und Spalten. Zeilen und Spalten einfügen, verbinden
// und teilen kommen fertig aus dem Tabellen-Baustein.

export const tableStyles = {
  grid: 'Tabellenraster',
  lines: 'Nur Linien',
  none: 'Ohne Rahmen',
  pink: 'Pink',
  blue: 'Hellblau',
  striped: 'Gestreift'
} as const
export type TableStyle = keyof typeof tableStyles

export const tableOptions = {
  totalRow: 'Ergebniszeile',
  bandedRows: 'Gebänderte Zeilen',
  lastColumn: 'Letzte Spalte',
  bandedColumns: 'Gebänderte Spalten',
  repeatHeader: 'Überschriften wiederholen'
} as const
export type TableOption = keyof typeof tableOptions

export const tableWidths = { full: 'Volle Breite', '75': '75 %', '50': '50 %' } as const
export const tableAligns = { left: 'Links', center: 'Zentriert', right: 'Rechts' } as const
export const cellPaddings = { narrow: 'Schmal', normal: 'Normal', wide: 'Breit' } as const

export const verticalAligns = { top: 'Oben', middle: 'Mittig', bottom: 'Unten' } as const
export type VerticalAlign = keyof typeof verticalAligns
export const horizontalAligns = { left: 'links', center: 'zentriert', right: 'rechts' } as const
export type HorizontalAlign = keyof typeof horizontalAligns

export const cellColors = ['#ffe0f7', '#e3eeff', '#e8f7e8', '#fff7d6', '#f3e8ff', '#e0e0e0', '#ff2ec9', '#72aef5']

export const lineStyles = { solid: 'Durchgezogen', dashed: 'Gestrichelt', dotted: 'Gepunktet', double: 'Doppelt' } as const
export const lineWidths = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6]
export const penColors = ['#000000', '#7f7f7f', '#ff2ec9', '#72aef5', '#c00000', '#2e7d32', '#e69500', '#ffffff']
export type Pen = { style: keyof typeof lineStyles; width: number; color: string }
export const defaultPen: Pen = { style: 'solid', width: 0.75, color: '#000000' }

export const borderKinds = {
  all: 'Alle Rahmenlinien',
  outer: 'Rahmenlinien außen',
  inner: 'Rahmenlinien innen',
  top: 'Rahmenlinie oben',
  bottom: 'Rahmenlinie unten',
  left: 'Rahmenlinie links',
  right: 'Rahmenlinie rechts',
  none: 'Kein Rahmen',
  reset: 'Rahmen der Vorlage'
} as const
export type BorderKind = keyof typeof borderKinds

const sides = ['borderTop', 'borderRight', 'borderBottom', 'borderLeft'] as const
type Side = (typeof sides)[number]
const sideCss: Record<Side, string> = { borderTop: 'border-top', borderRight: 'border-right', borderBottom: 'border-bottom', borderLeft: 'border-left' }
const opposite: Record<Side, Side> = { borderTop: 'borderBottom', borderBottom: 'borderTop', borderLeft: 'borderRight', borderRight: 'borderLeft' }

const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
// "hidden" heißt: auch keine Linie von der Nachbarzelle
const isBorder = (value: unknown): value is string => typeof value === 'string' && (value === 'hidden' || /^\d+(\.\d+)?pt (solid|dashed|dotted|double) #[0-9a-f]{6}$/i.test(value))
const penCss = (pen: Pen) => `${pen.width}pt ${pen.style} ${pen.color}`

/** Attribut, das nur bestimmte Werte annimmt und als data-Attribut im HTML steht */
function choice(attribute: string, allowed: readonly string[], fallback: string | null) {
  return {
    default: fallback,
    parseHTML: (el: HTMLElement) => (allowed.includes(el.getAttribute(attribute) ?? '') ? el.getAttribute(attribute) : fallback),
    renderHTML: (attrs: Record<string, unknown>) => {
      const key = attribute.replace('data-', '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
      return attrs[key] && attrs[key] !== fallback ? { [attribute]: String(attrs[key]) } : {}
    }
  }
}

const flag = (attribute: string, key: string) => ({
  default: false,
  parseHTML: (el: HTMLElement) => el.hasAttribute(attribute),
  renderHTML: (attrs: Record<string, unknown>) => (attrs[key] ? { [attribute]: '' } : {})
})

function borderAttribute(side: Side) {
  const data = `data-${sideCss[side]}`
  return {
    default: null,
    parseHTML: (el: HTMLElement) => (isBorder(el.getAttribute(data)) ? el.getAttribute(data) : null),
    renderHTML: (attrs: Record<string, unknown>) => {
      const value = attrs[side]
      return isBorder(value) ? { [data]: value, style: `${sideCss[side]}: ${value === 'hidden' ? 'hidden' : value}` } : {}
    }
  }
}

export type Painter = { kind: 'pen'; pen: Pen } | { kind: 'eraser' }

declare module '@tiptap/react' {
  interface Storage {
    tableFormat: { painter: Painter | null; pen: Pen }
  }
}

export const TableFormat = Extension.create<object, { painter: Painter | null; pen: Pen }>({
  name: 'tableFormat',
  addStorage() {
    return { painter: null, pen: defaultPen }
  },
  addGlobalAttributes() {
    return [
      {
        types: ['tableCell', 'tableHeader'],
        attributes: {
          valign: choice('data-valign', Object.keys(verticalAligns), 'top'),
          direction: choice('data-direction', ['down', 'up'], null),
          shading: {
            default: null,
            parseHTML: (el: HTMLElement) => (isHex(el.getAttribute('data-shading')) ? el.getAttribute('data-shading') : null),
            renderHTML: (attrs: Record<string, unknown>) => (isHex(attrs.shading) ? { 'data-shading': attrs.shading, style: `background-color: ${attrs.shading}` } : {})
          },
          borderTop: borderAttribute('borderTop'),
          borderRight: borderAttribute('borderRight'),
          borderBottom: borderAttribute('borderBottom'),
          borderLeft: borderAttribute('borderLeft')
        }
      },
      {
        types: ['tableRow'],
        attributes: {
          rowHeight: {
            default: null,
            parseHTML: (el: HTMLElement) => Number(el.getAttribute('data-row-height')) || null,
            renderHTML: (attrs: Record<string, unknown>) => (typeof attrs.rowHeight === 'number' ? { 'data-row-height': String(attrs.rowHeight), style: `height: ${attrs.rowHeight}px` } : {})
          }
        }
      },
      {
        types: ['table'],
        attributes: {
          tableStyle: {
            default: 'grid',
            parseHTML: (el: HTMLElement) => (el.getAttribute('data-table-style') as TableStyle) in tableStyles ? el.getAttribute('data-table-style') : 'grid',
            renderHTML: (attrs: Record<string, unknown>) => (attrs.tableStyle && attrs.tableStyle !== 'grid' ? { 'data-table-style': attrs.tableStyle } : {})
          },
          totalRow: flag('data-total-row', 'totalRow'),
          bandedRows: flag('data-banded-rows', 'bandedRows'),
          lastColumn: flag('data-last-column', 'lastColumn'),
          bandedColumns: flag('data-banded-columns', 'bandedColumns'),
          repeatHeader: flag('data-repeat-header', 'repeatHeader'),
          fit: choice('data-fit', ['content'], null),
          tableWidth: {
            default: 'full',
            parseHTML: (el: HTMLElement) => el.getAttribute('data-width') ?? 'full',
            renderHTML: (attrs: Record<string, unknown>) => (attrs.tableWidth === '75' || attrs.tableWidth === '50' ? { 'data-width': attrs.tableWidth } : {})
          },
          tableAlign: {
            default: 'left',
            parseHTML: (el: HTMLElement) => el.getAttribute('data-align') ?? 'left',
            renderHTML: (attrs: Record<string, unknown>) => (attrs.tableAlign === 'center' || attrs.tableAlign === 'right' ? { 'data-align': attrs.tableAlign } : {})
          },
          cellPadding: {
            default: 'normal',
            parseHTML: (el: HTMLElement) => el.getAttribute('data-padding') ?? 'normal',
            renderHTML: (attrs: Record<string, unknown>) => (attrs.cellPadding === 'narrow' || attrs.cellPadding === 'wide' ? { 'data-padding': attrs.cellPadding } : {})
          }
        }
      }
    ]
  },
  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin({
        view: () => ({
          update: (view, previous) => {
            if (view.state.doc !== previous.doc) dropStaleWidths(view)
          }
        }),
        props: {
          // Rahmen übertragen und Radierer: ein Klick auf eine Linie wirkt auf genau diese Linie
          handleDOMEvents: {
            mousedown(view, event) {
              if (!storage.painter) return false
              const cell = (event.target as HTMLElement).closest('td, th')
              if (!cell) return false
              event.preventDefault()
              paintAt(view, cell as HTMLTableCellElement, event, storage.painter)
              return true
            }
          }
        }
      })
    ]
  }
})

// Der Tabellen-Baustein lässt eine entfernte Spaltenbreite in der Anzeige stehen; hier wird sie gelöscht
function dropStaleWidths(view: EditorView): void {
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return !node.isTextblock
    const cols = (view.nodeDOM(pos) as HTMLElement | null)?.querySelectorAll<HTMLElement>(':scope > table > colgroup > col')
    let col = 0
    node.firstChild?.forEach((cell) => {
      for (let i = 0; i < cell.attrs.colspan; i++, col++) {
        if (!cell.attrs.colwidth?.[i]) cols?.[col]?.style.removeProperty('width')
      }
    })
    return true
  })
}

function nearestSide(cell: HTMLElement, event: MouseEvent): Side {
  const box = cell.getBoundingClientRect()
  const distances: [Side, number][] = [
    ['borderTop', event.clientY - box.top],
    ['borderRight', box.right - event.clientX],
    ['borderBottom', box.bottom - event.clientY],
    ['borderLeft', event.clientX - box.left]
  ]
  return distances.sort((a, b) => a[1] - b[1])[0][0]
}

function paintAt(view: EditorView, cell: HTMLTableCellElement, event: MouseEvent, painter: Painter): void {
  const $pos = view.state.doc.resolve(view.posAtDOM(cell, 0))
  let depth = $pos.depth
  while (depth > 0 && !['tableCell', 'tableHeader'].includes($pos.node(depth).type.name)) depth--
  if (!depth) return
  const cellPos = $pos.before(depth)
  const table = $pos.node(depth - 2)
  const tableStart = $pos.start(depth - 2)
  const map = TableMap.get(table)
  const rect = map.findCell(cellPos - tableStart)
  const side = nearestSide(cell, event)

  if (painter.kind === 'pen') {
    const tr = view.state.tr
    applyEdges(tr, tableStart, table, map, rect, { [side]: penCss(painter.pen) })
    view.dispatch(tr)
    return
  }
  // Radierer: die beiden Zellen links und rechts (oder über und unter) der Linie verbinden
  const row = side === 'borderTop' ? rect.top - 1 : side === 'borderBottom' ? rect.bottom : rect.top
  const col = side === 'borderLeft' ? rect.left - 1 : side === 'borderRight' ? rect.right : rect.left
  if (row < 0 || col < 0 || row >= map.height || col >= map.width) return
  const other = tableStart + map.map[row * map.width + col]
  const selection = CellSelection.create(view.state.doc, cellPos, other)
  view.dispatch(view.state.tr.setSelection(selection))
  mergeCells(view.state, view.dispatch)
}

type Rect = { left: number; top: number; right: number; bottom: number }

/**
 * Setzt Linien an den Seiten eines Zellbereichs, und zwar immer auf beiden Seiten einer Linie,
 * damit die Nachbarzelle sie weder überdeckt noch stehen lässt.
 */
function applyEdges(tr: Transaction, tableStart: number, table: PMNode, map: TableMap, rect: Rect, values: Partial<Record<Side, string | null>>, inner?: string | null): void {
  const changes = new Map<number, Partial<Record<Side, string | null>>>()
  const set = (row: number, col: number, side: Side, value: string | null) => {
    if (row < 0 || col < 0 || row >= map.height || col >= map.width) return
    const pos = map.map[row * map.width + col]
    changes.set(pos, { ...changes.get(pos), [side]: value })
  }
  const step: Record<Side, [number, number]> = { borderTop: [-1, 0], borderBottom: [1, 0], borderLeft: [0, -1], borderRight: [0, 1] }
  const both = (row: number, col: number, side: Side, value: string | null) => {
    set(row, col, side, value)
    set(row + step[side][0], col + step[side][1], opposite[side], value)
  }
  for (let row = rect.top; row < rect.bottom; row++) {
    for (let col = rect.left; col < rect.right; col++) {
      const outer: Record<Side, boolean> = { borderTop: row === rect.top, borderBottom: row === rect.bottom - 1, borderLeft: col === rect.left, borderRight: col === rect.right - 1 }
      for (const side of sides) {
        if (outer[side]) {
          if (side in values) both(row, col, side, values[side] ?? null)
        } else if (inner !== undefined) set(row, col, side, inner)
      }
    }
  }
  for (const [pos, attrs] of changes) {
    const node = table.nodeAt(pos)!
    tr.setNodeMarkup(tableStart + pos, undefined, { ...node.attrs, ...attrs })
  }
}

type Found = { tablePos: number; tableStart: number; table: PMNode; map: TableMap; rect: Rect }

/** Die Tabelle, in der die Schreibmarke steht, mit den markierten Zellen als Rechteck */
export function currentTable(state: EditorState): Found | null {
  let $cell: ReturnType<typeof selectionCell>
  try {
    $cell = selectionCell(state)
  } catch {
    // Die Schreibmarke steht nicht in einer Tabelle
    return null
  }
  if (!$cell || $cell.node(-1).type.name !== 'table') return null
  const { map, table, tableStart, left, top, right, bottom } = selectedRect(state)
  return { tablePos: tableStart - 1, tableStart, table, map, rect: { left, top, right, bottom } }
}

export type TableInfo = {
  rows: number
  cols: number
  row: number
  col: number
  style: TableStyle
  headerRow: boolean
  headerColumn: boolean
  attrs: Record<TableOption, boolean> & { tableWidth: string; tableAlign: string; cellPadding: string; fit: string | null }
  rowHeight: number | null
  shading: string | null
}

export function tableInfo(state: EditorState): TableInfo | null {
  const found = currentTable(state)
  if (!found) return null
  const { table, map, rect } = found
  const isHeader = (row: number, col: number) => table.nodeAt(map.map[row * map.width + col])?.type.name === 'tableHeader'
  const headerRow = Array.from({ length: map.width }, (_, c) => isHeader(0, c)).every(Boolean)
  const headerColumn = Array.from({ length: map.height }, (_, r) => isHeader(r, 0)).every(Boolean)
  return {
    rows: map.height,
    cols: map.width,
    row: rect.top + 1,
    col: rect.left + 1,
    style: (table.attrs.tableStyle ?? 'grid') as TableStyle,
    headerRow,
    headerColumn,
    attrs: table.attrs as TableInfo['attrs'],
    rowHeight: table.child(rect.top).attrs.rowHeight ?? null,
    shading: table.nodeAt(map.map[rect.top * map.width + rect.left])?.attrs.shading ?? null
  }
}

export function setTableAttrs(editor: Editor, attrs: Record<string, unknown>): void {
  const found = currentTable(editor.state)
  if (!found) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(found.tablePos, undefined, { ...found.table.attrs, ...attrs }))
}

export function setTableStyle(editor: Editor, style: TableStyle): void {
  setTableAttrs(editor, style === 'striped' ? { tableStyle: style, bandedRows: true } : { tableStyle: style })
}

/** Setzt Attribute in allen markierten Zellen (oder in der Zelle mit der Schreibmarke) */
export function setCells(editor: Editor, attrs: Record<string, unknown>): void {
  const found = currentTable(editor.state)
  if (!found) return
  const tr = editor.state.tr
  for (const pos of found.map.cellsInRect(found.rect)) {
    tr.setNodeMarkup(found.tableStart + pos, undefined, { ...found.table.nodeAt(pos)!.attrs, ...attrs })
  }
  editor.view.dispatch(tr)
}

/** Ausrichtung wie im 3×3-Feld von Word: waagerecht und senkrecht in einem Schritt */
export function alignCells(editor: Editor, vertical: VerticalAlign, horizontal: HorizontalAlign): void {
  editor.chain().focus().setTextAlign(horizontal).run()
  setCells(editor, { valign: vertical })
}

export function setBorders(editor: Editor, kind: BorderKind, pen: Pen): void {
  const found = currentTable(editor.state)
  if (!found) return
  const { tableStart, table, map, rect } = found
  const tr = editor.state.tr
  const line = penCss(pen)
  const all = (value: string | null) => ({ borderTop: value, borderRight: value, borderBottom: value, borderLeft: value })
  if (kind === 'all') applyEdges(tr, tableStart, table, map, rect, all(line), line)
  else if (kind === 'none') applyEdges(tr, tableStart, table, map, rect, all('hidden'), 'hidden')
  else if (kind === 'reset') applyEdges(tr, tableStart, table, map, rect, all(null), null)
  else if (kind === 'outer') applyEdges(tr, tableStart, table, map, rect, all(line))
  else if (kind === 'inner') {
    // Nur die Linien zwischen den markierten Zellen
    for (const pos of map.cellsInRect(rect)) {
      const cell = map.findCell(pos)
      tr.setNodeMarkup(tableStart + pos, undefined, {
        ...table.nodeAt(pos)!.attrs,
        ...(cell.top > rect.top ? { borderTop: line } : {}),
        ...(cell.bottom < rect.bottom ? { borderBottom: line } : {}),
        ...(cell.left > rect.left ? { borderLeft: line } : {}),
        ...(cell.right < rect.right ? { borderRight: line } : {})
      })
    }
  } else {
    const side = ({ top: 'borderTop', bottom: 'borderBottom', left: 'borderLeft', right: 'borderRight' } as const)[kind]
    applyEdges(tr, tableStart, table, map, rect, { [side]: line })
  }
  editor.view.dispatch(tr)
}

export type SelectKind = 'cell' | 'column' | 'row' | 'table'

export function selectInTable(editor: Editor, kind: SelectKind): void {
  const found = currentTable(editor.state)
  if (!found) return
  const { tableStart, map, rect } = found
  const { doc, tr } = editor.state
  const at = (row: number, col: number) => doc.resolve(tableStart + map.map[row * map.width + col])
  const anchor = at(rect.top, rect.left)
  const selection =
    kind === 'cell'
      ? new CellSelection(anchor)
      : kind === 'row'
        ? CellSelection.rowSelection(anchor)
        : kind === 'column'
          ? CellSelection.colSelection(anchor)
          : new CellSelection(at(0, 0), at(map.height - 1, map.width - 1))
  editor.view.dispatch(tr.setSelection(selection))
  editor.view.focus()
}

/** Teilt die Tabelle vor der Zeile mit der Schreibmarke; dazwischen kommt ein leerer Absatz */
export function canSplitTable(state: EditorState): boolean {
  const found = currentTable(state)
  if (!found || found.rect.top === 0) return false
  const { map, rect } = found
  // Keine verbundene Zelle darf über die Trennstelle reichen
  return Array.from({ length: map.width }, (_, c) => map.map[rect.top * map.width + c] !== map.map[(rect.top - 1) * map.width + c]).every(Boolean)
}

export function splitTable(editor: Editor): void {
  if (!canSplitTable(editor.state)) return
  const { tablePos, table, rect } = currentTable(editor.state)!
  const rows: PMNode[] = []
  table.forEach((row) => rows.push(row))
  const first = table.copy(Fragment.from(rows.slice(0, rect.top)))
  const paragraph = editor.schema.nodes.paragraph.create()
  const second = table.copy(Fragment.from(rows.slice(rect.top)))
  const tr = editor.state.tr.replaceWith(tablePos, tablePos + table.nodeSize, [first, paragraph, second])
  tr.setSelection(TextSelection.create(tr.doc, tablePos + first.nodeSize + 1))
  editor.view.dispatch(tr)
  editor.view.focus()
}

export const separators = { tab: ['Tabulatoren', '\t'], semicolon: ['Semikolons', '; '], comma: ['Kommas', ', '] } as const
export type Separator = keyof typeof separators

/** Jede Zeile wird zu einem Absatz, die Zellen werden durch das Trennzeichen getrennt */
export function tableToText(editor: Editor, separator: Separator): void {
  const found = currentTable(editor.state)
  if (!found) return
  const { tablePos, table } = found
  const { schema } = editor.state
  const paragraphs: PMNode[] = []
  table.forEach((row) => {
    const inline: PMNode[] = []
    row.forEach((cell, _, index) => {
      if (index > 0) inline.push(schema.text(separators[separator][1]))
      let blocks = 0
      cell.descendants((node) => {
        if (!node.isTextblock) return true
        if (blocks++ > 0) inline.push(schema.text(' '))
        node.forEach((child) => inline.push(child))
        return false
      })
    })
    paragraphs.push(schema.nodes.paragraph.create(null, inline))
  })
  const tr = editor.state.tr.replaceWith(tablePos, tablePos + table.nodeSize, paragraphs)
  tr.setSelection(TextSelection.near(tr.doc.resolve(tablePos + 1)))
  editor.view.dispatch(tr)
  editor.view.focus()
}

export const formulas = {
  sumAbove: 'Summe darüber',
  sumLeft: 'Summe links',
  average: 'Mittelwert darüber',
  count: 'Anzahl darüber',
  max: 'Maximum darüber',
  min: 'Minimum darüber'
} as const
export type Formula = keyof typeof formulas

// Deutsche Schreibweise: 1.234,5 (auch mit € oder % dahinter)
function parseNumber(text: string): number | null {
  const match = text.trim().match(/^(-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?)\s*(?:€|%|EUR)?$/)
  return match ? Number(match[1].replace(/\./g, '').replace(',', '.')) : null
}

/** Rechnet über die Zahlen darüber (oder links) und schreibt das Ergebnis in die Zelle */
export function insertFormula(editor: Editor, formula: Formula): boolean {
  const found = currentTable(editor.state)
  if (!found) return false
  const { tableStart, table, map, rect } = found
  const own = map.map[rect.top * map.width + rect.left]
  const positions =
    formula === 'sumLeft'
      ? Array.from({ length: rect.left }, (_, c) => map.map[rect.top * map.width + c])
      : Array.from({ length: rect.top }, (_, r) => map.map[r * map.width + rect.left])
  const numbers = [...new Set(positions)].map((pos) => parseNumber(table.nodeAt(pos)!.textContent)).filter((n): n is number => n !== null)
  if (!numbers.length) return false
  const sum = numbers.reduce((a, b) => a + b, 0)
  const value =
    formula === 'average' ? sum / numbers.length : formula === 'count' ? numbers.length : formula === 'max' ? Math.max(...numbers) : formula === 'min' ? Math.min(...numbers) : sum
  const result = value.toLocaleString('de-DE', { maximumFractionDigits: 2 })
  const cell = table.nodeAt(own)!
  const paragraph = editor.schema.nodes.paragraph.create(cell.firstChild?.attrs, editor.schema.text(result))
  const from = tableStart + own + 1
  const tr = editor.state.tr.replaceWith(from, from + cell.content.size, paragraph)
  tr.setSelection(TextSelection.near(tr.doc.resolve(from + paragraph.nodeSize - 1), -1))
  editor.view.dispatch(tr)
  editor.view.focus()
  return true
}

// ---------- Größe ----------

const cellElement = (editor: Editor, pos: number) => editor.view.nodeDOM(pos) as HTMLElement | null

/** Die sichtbaren Spaltenbreiten in Pixeln (unabhängig vom Zoom) */
export function columnWidths(editor: Editor): number[] | null {
  const found = currentTable(editor.state)
  if (!found) return null
  const { tableStart, table, map } = found
  const widths = new Array<number>(map.width).fill(0)
  for (let col = 0; col < map.width; col++) {
    for (let row = 0; row < map.height; row++) {
      const pos = map.map[row * map.width + col]
      const cell = table.nodeAt(pos)!
      const dom = cellElement(editor, tableStart + pos)
      if (!dom) return null
      widths[col] = dom.offsetWidth / cell.attrs.colspan
      if (cell.attrs.colspan === 1) break
    }
  }
  return widths.map(Math.round)
}

function applyWidths(editor: Editor, widths: number[] | null): void {
  const found = currentTable(editor.state)
  if (!found) return
  const { tableStart, table, map } = found
  const tr = editor.state.tr
  for (const pos of new Set(map.map)) {
    const cell = table.nodeAt(pos)!
    const left = map.colCount(pos)
    const colwidth = widths ? widths.slice(left, left + cell.attrs.colspan) : null
    if (JSON.stringify(colwidth) !== JSON.stringify(cell.attrs.colwidth)) tr.setNodeMarkup(tableStart + pos, undefined, { ...cell.attrs, colwidth })
  }
  if (tr.docChanged) editor.view.dispatch(tr)
}

export function setColumnWidth(editor: Editor, width: number): void {
  const found = currentTable(editor.state)
  const widths = columnWidths(editor)
  if (!found || !widths) return
  for (let col = found.rect.left; col < found.rect.right; col++) widths[col] = Math.max(25, Math.round(width))
  applyWidths(editor, widths)
}

/** Alle Spalten gleich breit: die gespeicherten Breiten werden gelöscht */
export function equalColumns(editor: Editor): void {
  applyWidths(editor, null)
}

export function rowHeight(editor: Editor): number | null {
  const found = currentTable(editor.state)
  if (!found) return null
  const dom = cellElement(editor, found.tableStart + found.map.map[found.rect.top * found.map.width + found.rect.left])
  return dom?.parentElement?.offsetHeight ?? null
}

function setRows(editor: Editor, from: number, to: number, height: number | null): void {
  const found = currentTable(editor.state)
  if (!found) return
  const tr = editor.state.tr
  let pos = found.tableStart
  found.table.forEach((row, _, index) => {
    if (index >= from && index < to) tr.setNodeMarkup(pos, undefined, { ...row.attrs, rowHeight: height })
    pos += row.nodeSize
  })
  editor.view.dispatch(tr)
}

export function setRowHeight(editor: Editor, height: number | null): void {
  const found = currentTable(editor.state)
  if (found) setRows(editor, found.rect.top, found.rect.bottom, height === null ? null : Math.max(16, Math.round(height)))
}

/** Alle Zeilen so hoch wie die höchste */
export function equalRows(editor: Editor): void {
  const found = currentTable(editor.state)
  if (!found) return
  const heights = Array.from({ length: found.map.height }, (_, row) => cellElement(editor, found.tableStart + found.map.map[row * found.map.width])?.parentElement?.offsetHeight ?? 0)
  setRows(editor, 0, found.map.height, Math.max(...heights))
}

export type Fit = 'content' | 'window' | 'fixed'

export function autoFit(editor: Editor, fit: Fit): void {
  if (fit === 'fixed') return applyWidths(editor, columnWidths(editor))
  applyWidths(editor, null)
  setTableAttrs(editor, fit === 'content' ? { fit: 'content', tableWidth: 'full' } : { fit: null, tableWidth: 'full' })
}

// ---------- Sortieren ----------

const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })

/** Ob die Tabelle sortiert werden kann: keine verbundenen Zellen und mindestens zwei Zeilen unter der Kopfzeile */
export function canSortTable(state: EditorState): boolean {
  const found = currentTable(state)
  if (!found) return false
  let merged = false
  found.table.descendants((node) => {
    if ((node.attrs.rowspan ?? 1) > 1 || (node.attrs.colspan ?? 1) > 1) merged = true
    return !node.isTextblock
  })
  if (merged) return false
  return found.table.childCount - (hasHeaderRow(found.table) ? 1 : 0) - (found.table.attrs.totalRow ? 1 : 0) >= 2
}

const hasHeaderRow = (table: PMNode) => {
  const first = table.firstChild
  let all = !!first && first.childCount > 0
  first?.forEach((cell) => {
    if (cell.type.name !== 'tableHeader') all = false
  })
  return all
}

/** Sortiert die Zeilen nach dem Text der Spalte mit der Schreibmarke. Kopf- und Ergebniszeile bleiben stehen. */
export function sortTable(editor: Editor, descending: boolean): void {
  if (!canSortTable(editor.state)) return
  const { tablePos, table, rect } = currentTable(editor.state)!
  const rows: PMNode[] = []
  table.forEach((row) => rows.push(row))
  const header = hasHeaderRow(table) ? rows.shift()! : null
  const total = table.attrs.totalRow ? rows.pop()! : null
  const key = (row: PMNode) => row.child(Math.min(rect.left, row.childCount - 1)).textContent.trim()
  const sorted = rows.map((row, index) => ({ row, index })).sort((a, b) => (descending ? -1 : 1) * collator.compare(key(a.row), key(b.row)) || a.index - b.index)
  const next = table.copy(Fragment.from([...(header ? [header] : []), ...sorted.map((s) => s.row), ...(total ? [total] : [])]))
  const tr = editor.state.tr.replaceWith(tablePos, tablePos + table.nodeSize, next)
  // Die Schreibmarke bleibt in derselben Zelle (Zeile und Spalte), sonst verlässt sie die Tabelle
  const map = TableMap.get(next)
  const offset = map.map[rect.top * map.width + rect.left]
  tr.setSelection(TextSelection.near(tr.doc.resolve(tablePos + 1 + offset + 1)))
  editor.view.dispatch(tr)
  editor.view.focus()
}
