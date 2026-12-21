// Das Zellengitter. Gezeichnet wird nur, was gerade sichtbar ist.
// Ein unsichtbares Eingabefeld liegt auf der aktiven Zelle und nimmt Tastatur und Zwischenablage an.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'
import { MenuItem } from '../Menu'
import ChartSvg from './Chart'
import { chartData, columnValues, filterArea, hiddenRows, listAt, listItems, marks } from './features'
import { cellName, colName, display, readInput, serialDate, type Value } from './formula'
import ShapeView, { type Pen } from './Shapes'
import SparkSvg from './Spark'
import { areaOf, clear, collapseGroups, hiddenLines, COL_WIDTH, COLS, copyBlock, extent, fill, inside, mergeAt, pasteBlock, ROW_HEIGHT, ROWS, sameArea, setStyle, sortRows, used, withCells, type Area, type Block, type Cell, type Chart, type Shape, type Sheet, type Style } from './model'
import type { Pos, WorkbookActions } from './useWorkbook'

const HEAD_W = 46
const HEAD_H = 22
/** Unsichtbares, markiertes Zeichen im ruhenden Eingabefeld: Ohne Markierung meldet der Browser kein Kopieren */
const REST = '\u200b'

export type Clipboard = { block: Block; text: string; cut: boolean; sheet: number; area: Area; source: Sheet }

export type GridHandles = {
  input: RefObject<HTMLTextAreaElement | null>
  clipboard: RefObject<Clipboard | null>
  /** Beim nächsten Einfügen nur Werte übernehmen */
  valuesOnly: RefObject<boolean>
  /** Format, das „Format übertragen“ auf die nächste Markierung anwendet */
  painter: RefObject<Style | null>
}

type Props = {
  book: WorkbookActions
  values: (sheet: number, col: number, row: number) => Value
  zoom: number
  showFormulas: boolean
  gridlines: boolean
  handles: GridHandles
  onInsertLines: (axis: 'row' | 'col', remove: boolean) => void
  /** Das angeklickte Diagramm */
  chartId: string | null
  onChart: (id: string | null) => void
  /** Der Stift aus dem Reiter Zeichnen; null: nicht am Zeichnen */
  pen: Pen | null
  /** Alle Kommentare gleichzeitig zeigen */
  showNotes: boolean
  onNote: () => void
  onDeleteNote: () => void
}

const measure = document.createElement('canvas').getContext('2d')!

/** Schriftgröße in Pixeln. factor 1 entspricht 100 % Zoom. */
export const fontPx = (style: Style | undefined, factor: number) => ((style?.size ?? 11) * 4 * factor) / 3

export function textWidth(text: string, style: Style | undefined, zoom: number) {
  measure.font = `${style?.i ? 'italic ' : ''}${style?.b ? 'bold ' : ''}${fontPx(style, zoom)}px "${style?.font ?? 'Calibri'}", sans-serif`
  return measure.measureText(text).width
}

/** Fügt Tabulator-getrennten Text ein, wie ihn andere Programme in die Zwischenablage legen */
function parseTable(text: string): string[][] {
  const rows: string[][] = [[]]
  const pattern = /("(?:[^"]|"")*"|[^\t\r\n]*)(\t|\r\n|\n|\r|$)/g
  for (const match of text.matchAll(pattern)) {
    const [, field, end] = match
    rows[rows.length - 1].push(field.length > 1 && field.startsWith('"') && field.endsWith('"') ? field.slice(1, -1).replace(/""/g, '"') : field)
    if (end === '') break
    if (end !== '\t') rows.push([])
  }
  // Der letzte Zeilenumbruch ergibt keine eigene Zeile
  if (rows.length > 1 && rows[rows.length - 1].join('') === '') rows.pop()
  return rows
}

/** Der Ausschnitt, in dem beim Markieren gezogen wird */
function followPointer(move: (event: MouseEvent) => void, done: () => void) {
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
    done()
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}

export default function Grid({ book, values, zoom, showFormulas, gridlines, handles, onInsertLines, chartId, onChart, pen, showNotes, onNote, onDeleteNote }: Props) {
  const { sheet, sheetIndex, anchor, focus, area, editing } = book
  const z = zoom / 100
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ left: 0, top: 0, width: 1200, height: 700 })
  const [resize, setResize] = useState<{ col: number; width: number } | null>(null)
  const [fillTo, setFillTo] = useState<Area | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [filterMenu, setFilterMenu] = useState<{ col: number; x: number; y: number } | null>(null)
  /** Ein Diagramm, das gerade gezogen oder in der Größe geändert wird */
  const [dragged, setDragged] = useState<Chart | null>(null)
  const [draggedShape, setDraggedShape] = useState<Shape | null>(null)
  const [stroke, setStroke] = useState<number[] | null>(null)
  const [listMenu, setListMenu] = useState<{ x: number; y: number } | null>(null)
  /** Der Kommentar unter der Maus */
  const [bubble, setBubble] = useState<{ x: number; y: number; note: string } | null>(null)
  /** Der per Klick in eine Formel eingefügte Bezug, solange er noch geändert werden kann */
  const pointing = useRef<{ start: number; end: number } | null>(null)
  const caret = useRef<number | null>(null)

  // ---- Maße

  const hiddenCols = useMemo(() => hiddenLines(sheet, 'col'), [sheet.hideCols, sheet.groups])
  const sparkAt = useMemo(() => new Map((sheet.sparks ?? []).map((spark) => [`${spark.col},${spark.row}`, spark])), [sheet.sparks])
  const widthOf = (col: number) => (hiddenCols.has(col) ? 0 : Math.round((resize?.col === col ? resize.width : (sheet.widths[col] ?? COL_WIDTH)) * z))
  const lefts = [0]
  for (let col = 0; col < COLS; col++) lefts.push(lefts[col] + widthOf(col))
  const rowH = Math.round(ROW_HEIGHT * z)

  const valueAt = (col: number, row: number) => values(sheetIndex, col, row)
  const hidden = useMemo(() => hiddenRows(sheet, valueAt), [sheet, values])
  const markOf = useMemo(() => marks(sheet, valueAt), [sheet, values])
  const filtered = sheet.filter && filterArea(sheet, sheet.filter)
  const frozenRows = sheet.freeze?.rows ?? 0
  const frozenCols = sheet.freeze?.cols ?? 0

  // Zeilen mit großer Schrift oder Zeilenumbruch werden höher, ausgefilterte verschwinden
  const tall = useMemo(() => {
    const heights = new Map<number, number>()
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const style = cell.s
      if (!style?.wrap && !(style?.size && style.size > 12)) continue
      const [, name, number] = key.match(/^([A-Z]+)(\d+)$/)!
      const row = Number(number) - 1
      const col = [...name].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
      let lines = 1
      if (style.wrap && cell.v) {
        const room = Math.max(10, widthOf(col) - 8)
        const text = display(values(sheetIndex, col, row), style.format, style.decimals)
        lines = text.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(textWidth(part, style, z) / room)), 0)
      }
      const height = Math.ceil(lines * fontPx(style, z) * 1.3 + 4)
      if (height > (heights.get(row) ?? rowH)) heights.set(row, height)
    }
    for (const [row, height] of Object.entries(sheet.heights ?? {})) heights.set(Number(row), Math.round(height * z))
    for (const row of hidden) heights.set(row, 0)
    let sum = 0
    return [...heights].sort((a, b) => a[0] - b[0]).map(([row, height]) => ({ row, height, before: sum, after: (sum += height - rowH) }))
  }, [sheet, z, values, hidden])

  /** Index des letzten Eintrags in tall, der vor der Zeile liegt */
  const tallBefore = (row: number) => {
    let low = 0
    let high = tall.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (tall[mid].row < row) low = mid + 1
      else high = mid
    }
    return low - 1
  }
  const topOf = (row: number) => row * rowH + (tall[tallBefore(row)]?.after ?? 0)
  const heightOf = (row: number) => topOf(row + 1) - topOf(row)
  const totalH = topOf(ROWS)

  function indexAt(position: number, start: (i: number) => number, count: number) {
    let low = 0
    let high = count - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (start(mid) <= position) low = mid
      else high = mid - 1
    }
    return low
  }
  const colAt = (x: number) => indexAt(x, (i) => lefts[i], COLS)
  const rowAt = (y: number) => indexAt(y, topOf, ROWS)

  function pointed(event: { clientX: number; clientY: number }): Pos {
    const rect = body.current!.getBoundingClientRect()
    const outer = scroller.current!.getBoundingClientRect()
    // Über einem fixierten Bereich zählt die Stelle im Fenster, nicht die gescrollte
    const fixedX = event.clientX - outer.left - HEAD_W
    const fixedY = event.clientY - outer.top - HEAD_H
    const x = frozenCols && fixedX < lefts[frozenCols] ? Math.max(0, fixedX) : event.clientX - rect.left
    const y = frozenRows && fixedY < topOf(frozenRows) ? Math.max(0, fixedY) : event.clientY - rect.top
    return { col: colAt(x), row: rowAt(y) }
  }

  const box = (a: Area): CSSProperties => ({ left: lefts[a.left], top: topOf(a.top), width: lefts[a.right + 1] - lefts[a.left], height: topOf(a.bottom + 1) - topOf(a.top) })

  // ---- Ausschnitt

  useLayoutEffect(() => {
    const element = scroller.current!
    const update = () => setView({ left: element.scrollLeft, top: element.scrollTop, width: element.clientWidth, height: element.clientHeight })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    element.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', update)
    }
  }, [])

  function reveal(pos: Pos) {
    const element = scroller.current!
    const whole = area.bottom === ROWS - 1 && area.top === 0
    const wide = area.right === COLS - 1 && area.left === 0
    if (!wide && pos.col >= frozenCols) {
      if (lefts[pos.col] - lefts[frozenCols] < element.scrollLeft) element.scrollLeft = lefts[pos.col] - lefts[frozenCols]
      else if (lefts[pos.col + 1] + HEAD_W > element.scrollLeft + element.clientWidth) element.scrollLeft = lefts[pos.col + 1] + HEAD_W - element.clientWidth
    }
    if (!whole && pos.row >= frozenRows) {
      if (topOf(pos.row) - topOf(frozenRows) < element.scrollTop) element.scrollTop = topOf(pos.row) - topOf(frozenRows)
      else if (topOf(pos.row + 1) + HEAD_H > element.scrollTop + element.clientHeight) element.scrollTop = topOf(pos.row + 1) + HEAD_H - element.clientHeight
    }
  }

  useEffect(() => reveal(focus), [focus.col, focus.row, sheetIndex])

  // Beim Blattwechsel oben beginnen, das Eingabefeld bekommt die Tastatur
  useEffect(() => handles.input.current?.focus({ preventScroll: true }), [sheetIndex])

  useLayoutEffect(() => {
    if (caret.current === null || !editing) return
    const field = document.activeElement as HTMLTextAreaElement
    field.setSelectionRange?.(caret.current, caret.current)
    caret.current = null
  })

  const focusInput = () => handles.input.current?.focus({ preventScroll: true })

  useLayoutEffect(() => {
    if (!editing && document.activeElement === handles.input.current) handles.input.current?.select()
  })

  // ---- Maus

  /** Klick in eine Zelle während einer Formel schreibt den Bezug an die Schreibstelle */
  function pointInto(event: ReactMouseEvent): boolean {
    const now = book.now.current.editing
    const field = document.activeElement
    if (!now || !now.text.startsWith('=') || !(field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement)) return false
    const at = field.selectionStart ?? now.text.length
    const last = pointing.current
    const reuse = last && at === last.end
    if (!reuse && !/[=(;,+\-*/^&<>:]\s*$/.test(now.text.slice(0, at))) return false
    event.preventDefault()

    const start = reuse ? last.start : at
    const end = reuse ? last.end : at
    const before = now.text.slice(0, start)
    const after = now.text.slice(end)
    const first = pointed(event)
    const write = (to: Pos) => {
      const a = areaOf(first, to)
      const text = a.left === a.right && a.top === a.bottom ? cellName(a.left, a.top) : `${cellName(a.left, a.top)}:${cellName(a.right, a.bottom)}`
      pointing.current = { start, end: start + text.length }
      caret.current = start + text.length
      book.setEditing({ text: before + text + after })
    }
    write(first)
    followPointer((move) => write(pointed(move)), () => {})
    return true
  }

  function applyPainter() {
    const style = handles.painter.current
    if (!style) return
    handles.painter.current = null
    const { sheet: index, book: now, anchor, focus } = book.now.current
    const all: Style = { b: false, i: false, u: false, wrap: false, border: false, font: undefined, size: undefined, color: undefined, fill: undefined, align: undefined, format: undefined, decimals: undefined, ...style }
    if (now.sheets[index]) book.change((sheet) => setStyle(sheet, areaOf(anchor, focus), all))
  }

  function onCellDown(event: ReactMouseEvent) {
    if ((event.target as HTMLElement).closest('textarea, .fill-handle')) return
    if (event.button === 2) return
    if (event.button !== 0) return
    if (pointInto(event)) return
    event.preventDefault()
    pointing.current = null
    book.commit()
    const pos = pointed(event)
    const from = event.shiftKey ? book.now.current.anchor : pos
    book.select(from, pos)
    focusInput()
    followPointer((move) => book.select(from, pointed(move)), applyPainter)
  }

  function onHandleDown(event: ReactMouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    book.commit()
    const source = area
    let target: Area | null = null
    followPointer(
      (move) => {
        const pos = pointed(move)
        const dy = pos.row > source.bottom ? pos.row - source.bottom : pos.row < source.top ? source.top - pos.row : 0
        const dx = pos.col > source.right ? pos.col - source.right : pos.col < source.left ? source.left - pos.col : 0
        target = !dx && !dy ? null : dy >= dx ? { ...source, top: Math.min(source.top, pos.row), bottom: Math.max(source.bottom, pos.row) } : { ...source, left: Math.min(source.left, pos.col), right: Math.max(source.right, pos.col) }
        setFillTo(target)
      },
      () => {
        setFillTo(null)
        if (!target) return
        const to = target
        book.change((now) => fill(now, source, to), { anchor: { col: to.left, row: to.top }, focus: { col: to.right, row: to.bottom } })
      }
    )
  }

  function onHeaderDown(event: ReactMouseEvent, axis: 'col' | 'row', index: number) {
    if (event.button !== 0) return
    event.preventDefault()
    book.commit()
    const from = event.shiftKey ? (axis === 'col' ? book.now.current.anchor.col : book.now.current.anchor.row) : index
    const pick = (to: number) =>
      axis === 'col' ? book.select({ col: from, row: 0 }, { col: to, row: ROWS - 1 }) : book.select({ col: 0, row: from }, { col: COLS - 1, row: to })
    pick(index)
    focusInput()
    followPointer((move) => pick(axis === 'col' ? pointed(move).col : pointed(move).row), applyPainter)
  }

  function onResizeDown(event: ReactMouseEvent, col: number) {
    event.preventDefault()
    event.stopPropagation()
    const from = event.clientX
    const width = sheet.widths[col] ?? COL_WIDTH
    let next = width
    followPointer(
      (move) => setResize({ col, width: (next = Math.max(24, Math.min(600, Math.round(width + (move.clientX - from) / z)))) }),
      () => {
        setResize(null)
        if (next !== width) book.change((now) => ({ ...now, widths: { ...now.widths, [col]: next } }))
      }
    )
  }

  function fitColumn(col: number) {
    let widest = 0
    for (const { cell, row } of used(sheet, { left: col, right: col, top: 0, bottom: ROWS - 1 })) {
      const text = display(values(sheetIndex, col, row), cell.s?.format, cell.s?.decimals)
      widest = Math.max(widest, ...text.split('\n').map((line) => textWidth(line, cell.s, 1)))
    }
    book.change((now) => ({ ...now, widths: { ...now.widths, [col]: widest ? Math.min(600, Math.ceil(widest) + 14) : COL_WIDTH } }))
  }

  // ---- Zwischenablage

  function copy(event: React.ClipboardEvent, cut: boolean) {
    if (book.now.current.editing) return
    event.preventDefault()
    const block = copyBlock(sheet, area, hidden)
    // Ausgefilterte Zeilen fehlen im Block, daher die Zeilennummern mitzählen
    const copied: number[] = []
    for (let row = block.from.row; copied.length < block.rows && row < ROWS; row++) if (!hidden.has(row)) copied.push(row)
    const text = block.cells
      .map((line, r) =>
        line
          .map((cell, c) => {
            const shown = cell ? display(values(sheetIndex, block.from.col + c, copied[r]), cell.s?.format, cell.s?.decimals) : ''
            return /[\t\n"]/.test(shown) ? `"${shown.replace(/"/g, '""')}"` : shown
          })
          .join('\t')
      )
      .join('\r\n')
    event.clipboardData.setData('text/plain', text)
    handles.clipboard.current = { block, text, cut, sheet: sheetIndex, source: sheet, area: { ...area, right: block.from.col + block.cols - 1, bottom: copied[copied.length - 1] ?? area.top } }
    book.select(anchor, focus)
  }

  function paste(event: React.ClipboardEvent) {
    if (book.now.current.editing) return
    event.preventDefault()
    const text = event.clipboardData.getData('text/plain')
    const clip = handles.clipboard.current
    const own = clip && text.replace(/\r\n/g, '\n') === clip.text.replace(/\r\n/g, '\n') ? clip : null
    const onlyValues = handles.valuesOnly.current
    handles.valuesOnly.current = false
    // Verschoben wird nur, wenn das Quellblatt seit dem Ausschneiden unverändert ist, sonst ginge Neues verloren
    const moving = !!own?.cut && book.book.sheets[own.sheet] === own.source

    let block: Block
    if (own && !onlyValues) {
      // Ausgeschnittenes wird verschoben, seine Formeln bleiben, wie sie sind
      block = own.cut ? { ...own.block, from: { col: area.left, row: area.top } } : own.block
    } else {
      if (!text) return
      const rows = parseTable(text)
      const cols = Math.max(...rows.map((line) => line.length))
      const cells = rows.map((line) =>
        Array.from({ length: cols }, (_, c): Cell | undefined => {
          let v = line[c] ?? ''
          // Fremder Text wird nie als Formel ausgeführt
          if (v.startsWith('=')) v = `'${v}`
          const format = readInput(v).format
          return v === '' ? undefined : { v, s: format ? { format } : undefined }
        })
      )
      block = { cols, rows: cells.length, cells, from: { col: area.left, row: area.top } }
    }

    // Eine einzelne Zelle in eine verbundene einfügen füllt nicht die verdeckten mit
    const merged = mergeAt(sheet, area.left, area.top)
    const single = !!own?.cut || (block.cols === 1 && block.rows === 1 && !!merged && sameArea(merged, area))
    const target = single ? { left: area.left, top: area.top, right: area.left, bottom: area.top } : area
    if (own && moving) {
      const source = own.area
      const sheets = book.book.sheets.map((s, i) => (i === own.sheet ? clear(s, source, 'all') : s))
      const result = pasteBlock(sheets[sheetIndex], block, target)
      sheets[sheetIndex] = result.sheet
      handles.clipboard.current = null
      book.apply({ sheets }, { anchor: { col: result.area.left, row: result.area.top }, focus: { col: result.area.right, row: result.area.bottom } })
      return
    }
    const result = pasteBlock(sheet, block, target)
    const pasted = result.area
    book.change(() => result.sheet, { anchor: { col: pasted.left, row: pasted.top }, focus: { col: pasted.right, row: pasted.bottom } })
  }

  // ---- Tastatur

  const filled = (col: number, row: number) => (sheet.cells[cellName(col, row)]?.v ?? '') !== ''

  /** Strg+Pfeil: ans Ende des Blocks oder zum nächsten Eintrag */
  function jump(from: Pos, dc: number, dr: number): Pos {
    const valid = (p: Pos) => p.col >= 0 && p.col < COLS && p.row >= 0 && p.row < ROWS
    const next = (p: Pos) => ({ col: p.col + dc, row: p.row + dr })
    let pos = from
    if (valid(next(pos)) && filled(pos.col, pos.row) && filled(next(pos).col, next(pos).row)) {
      while (valid(next(pos)) && filled(next(pos).col, next(pos).row)) pos = next(pos)
      return pos
    }
    while (valid(next(pos))) {
      pos = next(pos)
      if (filled(pos.col, pos.row)) break
    }
    return pos
  }

  /** Ein Schritt weiter: über verbundene Zellen hinweg und an ausgefilterten Zeilen vorbei */
  function step(from: Pos, dc: number, dr: number): Pos {
    const merged = mergeAt(sheet, from.col, from.row)
    const col = dc > 0 && merged ? merged.right + 1 : dc < 0 && merged ? merged.left - 1 : from.col + dc
    let row = dr > 0 && merged ? merged.bottom + 1 : dr < 0 && merged ? merged.top - 1 : from.row + dr
    while (dr && hidden.has(row)) row += dr
    let next = col
    while (dc && hiddenCols.has(next)) next += dc
    return { col: next, row }
  }

  function move(dc: number, dr: number) {
    book.select(step(book.now.current.anchor, dc, dr))
  }

  function toggle(key: 'b' | 'i' | 'u') {
    const on = !sheet.cells[cellName(anchor.col, anchor.row)]?.s?.[key]
    book.change((now) => setStyle(now, area, { [key]: on }))
  }

  function onEditingKey(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    const now = book.now.current.editing!
    const ctrl = event.ctrlKey && !event.altKey
    if (event.key === 'Escape') {
      event.preventDefault()
      book.cancel()
    } else if (event.key === 'Enter' && event.altKey) {
      event.preventDefault()
      const field = event.currentTarget
      const at = field.selectionStart
      caret.current = at + 1
      book.setEditing({ text: now.text.slice(0, at) + '\n' + now.text.slice(field.selectionEnd) })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      book.commit(ctrl)
      if (!ctrl) move(0, event.shiftKey ? -1 : 1)
    } else if (event.key === 'Tab') {
      event.preventDefault()
      book.commit()
      move(event.shiftKey ? -1 : 1, 0)
    } else if (event.key === 'F2') {
      event.preventDefault()
      book.setEditing({ byTyping: !now.byTyping })
    } else if (event.key === 'F4') {
      // Bezug an der Schreibstelle: A1 → $A$1 → A$1 → $A1
      event.preventDefault()
      const at = event.currentTarget.selectionStart
      for (const match of now.text.matchAll(/(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g)) {
        const [all, c, col, r, row] = match
        if (at < match.index || at > match.index + all.length) continue
        const state = c && r ? 1 : r ? 2 : c ? 3 : 0
        const next = [`$${col}$${row}`, `${col}$${row}`, `$${col}${row}`, `${col}${row}`][state]
        caret.current = match.index + next.length
        book.setEditing({ text: now.text.slice(0, match.index) + next + now.text.slice(match.index + all.length) })
        break
      }
    } else if (now.byTyping && !now.text.startsWith('=') && event.key.startsWith('Arrow') && !event.shiftKey) {
      event.preventDefault()
      book.commit()
      move(event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0, event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (book.now.current.editing) return onEditingKey(event)
    // AltGr meldet sich als Strg+Alt: Damit werden Zeichen wie @ und € getippt
    const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey
    const key = event.key
    const lower = key.toLowerCase()
    const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const page = Math.max(1, Math.floor(view.height / rowH) - 2)

    // Alt+Pfeil nach unten öffnet die Auswahlliste
    if (event.altKey && key === 'ArrowDown' && listAt(sheet, anchor.col, anchor.row)) {
      event.preventDefault()
      const button = scroller.current!.querySelector('.grid-cells .list-button')
      if (button) openList(button)
      return
    }
    if (event.shiftKey && key === 'F2') {
      event.preventDefault()
      return onNote()
    }

    // Ein angeklicktes Diagramm nimmt Entf und Escape an
    if (chartId && (key === 'Delete' || key === 'Backspace' || key === 'Escape')) {
      event.preventDefault()
      if (key !== 'Escape') book.change((now) => ({ ...now, charts: now.charts?.filter((c) => c.id !== chartId), shapes: now.shapes?.filter((s) => s.id !== chartId) }))
      return onChart(null)
    }

    if (directions[key]) {
      const [dc, dr] = directions[key]
      const from = event.shiftKey ? focus : anchor
      const to = ctrl ? jump(from, dc, dr) : step(from, dc, dr)
      if (event.shiftKey) book.select(anchor, to)
      else book.select(to)
    } else if (key === 'PageDown' || key === 'PageUp') {
      const from = event.shiftKey ? focus : anchor
      const to = { col: from.col, row: from.row + (key === 'PageDown' ? page : -page) }
      if (event.shiftKey) book.select(anchor, to)
      else book.select(to)
    } else if (key === 'Home') {
      const to = { col: 0, row: ctrl ? 0 : (event.shiftKey ? focus : anchor).row }
      if (event.shiftKey) book.select(anchor, to)
      else book.select(to)
    } else if (ctrl && key === 'End') {
      const end = extent(sheet)
      const to = { col: end.right, row: end.bottom }
      if (event.shiftKey) book.select(anchor, to)
      else book.select(to)
    } else if (key === 'Enter') move(0, event.shiftKey ? -1 : 1)
    else if (key === 'Tab') move(event.shiftKey ? -1 : 1, 0)
    else if (key === 'F2') book.startEdit()
    else if (key === 'Delete') book.change((now) => clear(now, area, 'values', hidden))
    else if (key === 'Backspace') book.startEdit({ text: '', byTyping: false })
    else if (key === 'Escape') {
      handles.clipboard.current = null
      handles.painter.current = null
      book.select(anchor, focus)
    } else if (ctrl && lower === 'a') book.select({ col: 0, row: 0 }, { col: COLS - 1, row: ROWS - 1 })
    else if (ctrl && lower === 'z') book.undo()
    else if (ctrl && lower === 'y') book.redo()
    else if (ctrl && lower === 'b') toggle('b')
    else if (ctrl && lower === 'i') toggle('i')
    else if (ctrl && lower === 'u') toggle('u')
    else if (ctrl && lower === 'd') {
      const top = area.top === area.bottom ? Math.max(0, area.top - 1) : area.top
      book.change((now) => fill(now, { ...area, top, bottom: top }, { ...area, top }))
    } else if (ctrl && lower === 'r') {
      const left = area.left === area.right ? Math.max(0, area.left - 1) : area.left
      book.change((now) => fill(now, { ...area, left, right: left }, { ...area, left }))
    } else if (ctrl && key === '.') {
      const now = new Date()
      book.startEdit({ text: serialDate(Math.floor((now.getTime() - now.getTimezoneOffset() * 60000 - Date.UTC(1899, 11, 30)) / 86400000)).toLocaleDateString('de-DE', { timeZone: 'UTC' }), byTyping: true })
    } else if (ctrl && key === ' ') book.select({ col: area.left, row: 0 }, { col: area.right, row: ROWS - 1 })
    else if (event.shiftKey && key === ' ') book.select({ col: 0, row: area.top }, { col: COLS - 1, row: area.bottom })
    else return
    event.preventDefault()
  }

  function onType(event: React.ChangeEvent<HTMLTextAreaElement>) {
    pointing.current = null
    const text = event.target.value.replace(REST, '')
    if (book.now.current.editing) book.setEditing({ text, inBar: false })
    else if (text) book.startEdit({ text, byTyping: true })
  }

  // ---- Zeichnen

  const firstCol = colAt(view.left)
  const lastCol = Math.min(COLS - 1, colAt(view.left + view.width) + 1)
  const firstRow = rowAt(view.top)
  const lastRow = Math.min(ROWS - 1, rowAt(view.top + view.height) + 1)
  const cols = Array.from({ length: lastCol - firstCol + 1 }, (_, i) => firstCol + i)
  const rows = Array.from({ length: lastRow - firstRow + 1 }, (_, i) => firstRow + i)

  function renderCell(col: number, row: number) {
    if (hidden.has(row) || hiddenCols.has(col)) return null
    const merged = mergeAt(sheet, col, row)
    if (merged && (merged.left !== col || merged.top !== row)) return null
    const key = cellName(col, row)
    const cell = sheet.cells[key]
    const style = cell?.s
    const value = cell?.v ? values(sheetIndex, col, row) : null
    let text = showFormulas && cell?.v.startsWith('=') ? cell.v : display(value, style?.format, style?.decimals)
    let width = lefts[(merged?.right ?? col) + 1] - lefts[col]
    const height = topOf((merged?.bottom ?? row) + 1) - topOf(row)
    let overflow = false
    const align = style?.align ?? (typeof value === 'number' ? 'right' : typeof value === 'string' || value === null || showFormulas ? 'left' : 'center')

    if (text && !style?.wrap) {
      const need = textWidth(text, style, z) + 6
      if (need > width) {
        if (typeof value === 'number' && !showFormulas) {
          // Zahlen werden nie abgeschnitten: erst weniger Nachkommastellen, sonst ####
          let short: string | null = null
          if (!style?.format || style.format === 'standard')
            for (let digits = 6; digits >= 0 && short === null; digits--) {
              const rounded = display(value, 'standard', digits)
              if (textWidth(rounded, style, z) + 6 <= width) short = rounded
            }
          text = short ?? '#'.repeat(Math.max(1, Math.floor((width - 6) / textWidth('#', style, z))))
        } else if (align === 'left' && !merged) {
          // Langer Text läuft in leere Nachbarzellen weiter
          for (let next = col + 1; next < COLS && width < need && !filled(next, row); next++) {
            width = lefts[next + 1] - lefts[col]
            overflow = true
          }
        }
      }
    }

    const mark = markOf(col, row, value, text)
    const fillColor = mark.fill ?? style?.fill ?? mark.band
    const note = cell?.note
    const spark = sparkAt.get(`${col},${row}`)
    const isHead = filtered && row === filtered.top && col >= filtered.left && col <= filtered.right

    const look: CSSProperties = {
      left: lefts[col],
      top: topOf(row),
      width,
      height,
      fontFamily: style?.font ? `"${style.font}", sans-serif` : undefined,
      fontSize: fontPx(style, z),
      fontWeight: style?.b || mark.bold ? 700 : undefined,
      fontStyle: style?.i ? 'italic' : undefined,
      textDecoration: style?.u || style?.link ? 'underline' : undefined,
      color: mark.color ?? style?.color ?? (style?.link ? '#2563eb' : fillColor ? '#1d1236' : undefined),
      backgroundColor: fillColor,
      backgroundImage: mark.bar && `linear-gradient(90deg, ${mark.bar.color} ${mark.bar.percent}%, transparent ${mark.bar.percent}%)`,
      justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
      alignItems: style?.valign === 'top' ? 'flex-start' : style?.valign === 'middle' ? 'center' : undefined,
      textAlign: align
    }
    const classes = ['cell', style?.wrap && 'wrap', style?.border && 'bordered', overflow && 'overflow', merged && 'merged', isHead && 'filter-head', note && 'noted', typeof value === 'object' && value && 'failed']
    return (
      <div
        key={key}
        className={classes.filter(Boolean).join(' ')}
        style={look}
        data-cell={key}
        onMouseEnter={
          note
            ? (e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setBubble({ x: r.right + 6, y: r.top, note })
              }
            : undefined
        }
        onMouseLeave={note ? () => setBubble(null) : undefined}
      >
        {spark && (
          <SparkSvg
            type={spark.type}
            width={width}
            height={height}
            values={(() => {
              const list: (number | null)[] = []
              for (let r = spark.data.top; r <= Math.min(spark.data.bottom, spark.data.top + 199); r++)
                for (let c = spark.data.left; c <= Math.min(spark.data.right, spark.data.left + 199); c++) {
                  const v = valueAt(c, r)
                  list.push(typeof v === 'number' ? v : null)
                }
              return list
            })()}
          />
        )}
        <span>{text}</span>
        {note && <i className="note-mark" />}
        {isHead && (
          <button
            type="button"
            className={`filter-button${sheet.filter!.excluded[col]?.length ? ' active' : ''}`}
            aria-label={`Filter ${colName(col)}`}
            onMouseDown={(e) => (e.preventDefault(), e.stopPropagation())}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              book.commit()
              setFilterMenu({ col, x: r.left, y: r.bottom + 2 })
            }}
          >
            ▾
          </button>
        )}
      </div>
    )
  }

  /** Alle Zellen eines Ausschnitts, auch verbundene, deren erste Zelle außerhalb liegt */
  function renderCells(rowList: number[], colList: number[]) {
    const cells = rowList.flatMap((row) => colList.map((col) => renderCell(col, row)))
    for (const m of sheet.merges ?? []) {
      if (rowList.includes(m.top) && colList.includes(m.left)) continue
      if (rowList.some((row) => row >= m.top && row <= m.bottom) && colList.some((col) => col >= m.left && col <= m.right)) cells.push(renderCell(m.left, m.top))
    }
    return cells
  }

  /** Markierung, aktive Zelle und Ausfüllkästchen; in jedem Bereich einmal */
  const overlays = () => (
    <>
      <div className="grid-selection" style={box(area)} />
      <div className="grid-active" style={box(active)} />
      {clip && clip.sheet === sheetIndex && clip.source === sheet && <div className="grid-copied" style={box(clip.area)} />}
      {fillTo && <div className="grid-filling" style={box(fillTo)} />}
      {!editing && !chartId && listAt(sheet, anchor.col, anchor.row) && (
        <button
          type="button"
          className="list-button"
          aria-label="Auswahlliste öffnen"
          style={{ left: lefts[atRight] + 1, top: topOf(anchor.row), height: rowH }}
          onMouseDown={(e) => (e.preventDefault(), e.stopPropagation())}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => openList(e.currentTarget)}
        >
          ▾
        </button>
      )}
      {!editing && !chartId && <div className="fill-handle" style={{ left: lefts[area.right + 1] - 4, top: topOf(area.bottom + 1) - 4 }} onMouseDown={onHandleDown} />}
    </>
  )

  const colHead = (col: number, offset: number, top?: number) =>
    hiddenCols.has(col) ? null : (
    <div key={col} className={`col-head${col >= area.left && col <= area.right ? ' active' : ''}${groupAt('col', col) ? ' grouped' : ''}`} style={{ left: offset + lefts[col], width: lefts[col + 1] - lefts[col], top, height: top === undefined ? undefined : HEAD_H }} onMouseDown={(e) => onHeaderDown(e, 'col', col)}>
      {colName(col)}
      {toggleFor('col', col)}
      <span className="col-resize" onMouseDown={(e) => onResizeDown(e, col)} onDoubleClick={() => fitColumn(col)} />
    </div>
    )

  const groupAt = (axis: 'row' | 'col', n: number) => sheet.groups?.some((g) => g.axis === axis && n >= g.from && n <= g.to)
  /** Das Plus oder Minus steht hinter der Gruppe, wie in Excel */
  const toggleFor = (axis: 'row' | 'col', n: number) => {
    const g = sheet.groups?.find((x) => x.axis === axis && x.to + 1 === n)
    return g ? (
      <button type="button" className="group-toggle" aria-label={g.collapsed ? 'Gruppe ausklappen' : 'Gruppe einklappen'} title={g.collapsed ? 'Ausklappen' : 'Einklappen'} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => (e.stopPropagation(), book.change((now) => collapseGroups(now, 'toggle', axis, n)))}>
        {g.collapsed ? '+' : '−'}
      </button>
    ) : null
  }

  const rowHead = (row: number, left?: number) =>
    hidden.has(row) ? null : (
      <div key={row} className={`row-head${groupAt('row', row) ? ' grouped' : ''}${row >= area.top && row <= area.bottom ? ' active' : ''}${hidden.size && filtered && row > filtered.top && row <= filtered.bottom ? ' filtered' : ''}`} style={{ top: topOf(row), height: heightOf(row), left, width: left === undefined ? undefined : HEAD_W }} onMouseDown={(e) => onHeaderDown(e, 'row', row)}>
        {row + 1}
        {toggleFor('row', row)}
      </div>
    )

  // ---- Auswahlliste

  function openList(button: Element) {
    const r = button.getBoundingClientRect()
    setListMenu({ x: r.right - Math.max(150, lefts[atRight] - lefts[anchor.col]), y: r.bottom + 2 })
  }

  function choose(item: string) {
    setListMenu(null)
    book.startEdit({ text: item })
    book.commit()
    focusInput()
  }

  // ---- Diagramme

  function onChartDown(event: ReactMouseEvent, chart: Chart, resizing: boolean) {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    book.commit()
    focusInput()
    onChart(chart.id)
    const from = { x: event.clientX, y: event.clientY }
    let next = chart
    followPointer(
      (move) => {
        const dx = (move.clientX - from.x) / z
        const dy = (move.clientY - from.y) / z
        next = resizing
          ? { ...chart, w: Math.round(Math.max(160, Math.min(1600, chart.w + dx))), h: Math.round(Math.max(120, Math.min(1200, chart.h + dy))) }
          : { ...chart, x: Math.round(Math.max(0, chart.x + dx)), y: Math.round(Math.max(0, chart.y + dy)) }
        setDragged(next)
      },
      () => {
        setDragged(null)
        if (next !== chart) book.change((now) => ({ ...now, charts: now.charts?.map((c) => (c.id === chart.id ? next : c)) }))
      }
    )
  }

  function onShapeDown(event: ReactMouseEvent, shape: Shape, resizing: boolean) {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    book.commit()
    focusInput()
    if (pen?.tool === 'eraser') {
      if (shape.kind === 'ink') book.change((now) => ({ ...now, shapes: now.shapes?.filter((s) => s.id !== shape.id) }))
      return
    }
    onChart(shape.id)
    const from = { x: event.clientX, y: event.clientY }
    let next = shape
    followPointer(
      (move) => {
        const dx = (move.clientX - from.x) / z
        const dy = (move.clientY - from.y) / z
        next = resizing
          ? { ...shape, w: Math.round(Math.max(8, Math.min(4000, shape.w + dx))), h: Math.round(Math.max(8, Math.min(4000, shape.h + dy))) }
          : { ...shape, x: Math.round(Math.max(0, shape.x + dx)), y: Math.round(Math.max(0, shape.y + dy)) }
        setDraggedShape(next)
      },
      () => {
        setDraggedShape(null)
        if (next !== shape) book.change((now) => ({ ...now, shapes: now.shapes?.map((s) => (s.id === shape.id ? next : s)) }))
      }
    )
  }

  /** Zeichnen mit der Maus: die Punkte werden gesammelt und am Ende zu einer Zeichnung */
  function onDrawDown(event: ReactMouseEvent) {
    if (event.button !== 0 || !pen || pen.tool === 'eraser') return
    event.preventDefault()
    event.stopPropagation()
    book.commit()
    const rect = body.current!.getBoundingClientRect()
    const at = (e: { clientX: number; clientY: number }) => [(e.clientX - rect.left) / z, (e.clientY - rect.top) / z]
    let points = at(event)
    setStroke(points)
    followPointer(
      (move) => {
        const [x, y] = at(move)
        const [lx, ly] = points.slice(-2)
        if (Math.hypot(x - lx, y - ly) < 1.5) return
        points = [...points, x, y]
        setStroke(points)
      },
      () => {
        setStroke(null)
        if (points.length < 4) points = [...points, points[0] + 0.1, points[1] + 0.1]
        const pad = pen.width + 2
        const xs = points.filter((_, i) => i % 2 === 0)
        const ys = points.filter((_, i) => i % 2 === 1)
        const x = Math.max(0, Math.min(...xs) - pad)
        const y = Math.max(0, Math.min(...ys) - pad)
        const w = Math.max(...xs) + pad - x
        const h = Math.max(...ys) + pad - y
        const shape: Shape = {
          id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          kind: 'ink',
          x: Math.round(x),
          y: Math.round(y),
          w: Math.round(w),
          h: Math.round(h),
          stroke: pen.color,
          width: pen.width,
          marker: pen.tool === 'marker',
          points: points.map((n, i) => Math.max(0, Math.min(1, i % 2 === 0 ? (n - x) / w : (n - y) / h)))
        }
        book.change((now) => ({ ...now, shapes: [...(now.shapes ?? []), shape].slice(-500) }))
      }
    )
  }

  const activeStyle = sheet.cells[cellName(anchor.col, anchor.row)]?.s
  const at = editing ?? anchor
  const activeMerge = mergeAt(sheet, at.col, at.row)
  const atRight = (activeMerge?.right ?? at.col) + 1
  const atHeight = topOf((activeMerge?.bottom ?? at.row) + 1) - topOf(at.row)
  const lines = editing?.text.split('\n') ?? ['']
  const editorStyle: CSSProperties = {
    left: lefts[at.col],
    top: topOf(at.row),
    width: editing ? Math.min(Math.max(lefts[atRight] - lefts[at.col], ...lines.map((line) => textWidth(line, activeStyle, z) + 16)), 640) : lefts[atRight] - lefts[at.col],
    height: editing ? Math.max(atHeight, Math.ceil(lines.length * fontPx(activeStyle, z) * 1.3 + 6)) : atHeight,
    fontFamily: activeStyle?.font ? `"${activeStyle.font}", sans-serif` : undefined,
    fontSize: fontPx(activeStyle, z)
  }

  const clip = handles.clipboard.current
  const active: Area = mergeAt(sheet, anchor.col, anchor.row) ?? { left: anchor.col, right: anchor.col, top: anchor.row, bottom: anchor.row }

  // Die Menüs schließen sich bei Klick daneben und mit Escape
  useEffect(() => {
    if (!menu && !filterMenu && !listMenu) return
    const close = (event: Event) => {
      if (event.type === 'mousedown' ? (event.target as HTMLElement).closest?.('.menu, .list-button') : (event as KeyboardEvent).key !== 'Escape') return
      setMenu(null)
      setFilterMenu(null)
      setListMenu(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [menu, filterMenu, listMenu])

  useEffect(() => setFilterMenu(null), [sheetIndex])
  useEffect(() => setListMenu(null), [sheetIndex, anchor.col, anchor.row])
  useEffect(() => setBubble(null), [sheet])

  const cellEvents = {
    onMouseDown: (e: ReactMouseEvent) => {
      // Strg+Klick auf einen Link öffnet ihn
      if (e.button === 0 && e.ctrlKey) {
        const at = pointed(e)
        const link = sheet.cells[cellName(at.col, at.row)]?.s?.link
        if (link) {
          e.preventDefault()
          void window.api.openLink(link)
          return
        }
      }
      if (e.button === 0) onChart(null)
      onCellDown(e)
    },
    onDoubleClick: (e: ReactMouseEvent) => {
      if (!(e.target as HTMLElement).closest('textarea, .fill-handle, .list-button') && !book.now.current.editing) book.startEdit()
    },
    onContextMenu: (e: ReactMouseEvent) => {
      e.preventDefault()
      const pos = pointed(e)
      book.commit()
      onChart(null)
      if (!inside(area, pos.col, pos.row)) book.select(pos)
      focusInput()
      setMenu({ x: e.clientX, y: e.clientY })
    }
  }

  const frozenColList = Array.from({ length: frozenCols }, (_, i) => i)
  const frozenRowList = Array.from({ length: frozenRows }, (_, i) => i)
  const frozenW = lefts[frozenCols]
  const frozenH = topOf(frozenRows)
  // Liegt die aktive Zelle fest, muss das Eingabefeld mitwandern
  const stuckCol = at.col < frozenCols
  const stuckRow = at.row < frozenRows
  if (stuckCol) editorStyle.left = lefts[at.col] + view.left
  if (stuckRow) editorStyle.top = topOf(at.row) + view.top
  if (stuckCol || stuckRow) editorStyle.zIndex = 10

  return (
    <div className={`sheetgrid${gridlines ? '' : ' no-lines'}`} ref={scroller}>
      <div className="grid-canvas" data-keep style={{ width: HEAD_W + lefts[COLS], height: HEAD_H + totalH }}>
        <div className="grid-top" style={{ height: HEAD_H }}>
          <button type="button" className="grid-corner" style={{ width: HEAD_W, height: HEAD_H }} aria-label="Alles markieren" onMouseDown={(e) => (e.preventDefault(), book.commit(), book.select({ col: 0, row: 0 }, { col: COLS - 1, row: ROWS - 1 }), focusInput())} />
          {cols.map((col) => colHead(col, HEAD_W))}
        </div>
        {/* Fixierte Zeilen und Spalten kleben beim Scrollen am Rand */}
        {frozenRows > 0 && (
          <div className="freeze-top" style={{ top: HEAD_H }}>
            <div className="freeze-pane bottom-line" style={{ left: HEAD_W, width: lefts[COLS], height: frozenH }} {...cellEvents}>
              {renderCells(frozenRowList, cols)}
              {overlays()}
            </div>
          </div>
        )}
        {frozenCols > 0 && (
          <div className="freeze-left" style={{ left: HEAD_W }}>
            <div className="freeze-pane right-line" style={{ left: 0, width: frozenW, height: totalH }} {...cellEvents}>
              {renderCells(rows, frozenColList)}
              {overlays()}
            </div>
          </div>
        )}
        {(frozenRows > 0 || frozenCols > 0) && (
          <div className="freeze-corner" style={{ left: HEAD_W, top: HEAD_H }}>
            {frozenRows > 0 && frozenCols > 0 && (
              <div className="freeze-pane bottom-line right-line" style={{ left: 0, width: frozenW, height: frozenH }} {...cellEvents}>
                {renderCells(frozenRowList, frozenColList)}
                {overlays()}
              </div>
            )}
            {frozenColList.map((col) => colHead(col, 0, -HEAD_H))}
            {frozenRowList.map((row) => rowHead(row, -HEAD_W))}
          </div>
        )}
        <div className="grid-left" style={{ width: HEAD_W, height: totalH }}>
          {rows.map((row) => rowHead(row))}
        </div>
        <div
          className="grid-cells"
          ref={body}
          style={{ left: HEAD_W, top: HEAD_H, width: lefts[COLS], height: totalH }}
          {...cellEvents}
        >
          {renderCells(rows, cols)}
          {overlays()}
          {sheet.charts?.map((stored) => {
            const chart = dragged?.id === stored.id ? dragged : stored
            return (
              <div
                key={chart.id}
                className={`chart-box${chart.id === chartId ? ' selected' : ''}`}
                style={{ left: chart.x * z, top: chart.y * z, width: chart.w * z, height: chart.h * z }}
                onMouseDown={(e) => onChartDown(e, chart, false)}
                onDoubleClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), onChart(chart.id))}
              >
                <ChartSvg type={chart.type} title={chart.title} data={chartData(sheet, valueAt, chart.area)} width={chart.w} height={chart.h} />
                {chart.id === chartId && <span className="chart-resize" onMouseDown={(e) => onChartDown(e, chart, true)} />}
              </div>
            )
          })}
          {sheet.shapes?.map((stored) => {
            const shape = draggedShape?.id === stored.id ? draggedShape : stored
            return (
              <div
                key={shape.id}
                className={`shape-box shape-${shape.kind}${shape.id === chartId ? ' selected' : ''}${pen && pen.tool !== 'eraser' ? ' passive' : ''}${pen?.tool === 'eraser' && shape.kind === 'ink' ? ' erasable' : ''}`}
                style={{ left: shape.x * z, top: shape.y * z, width: shape.w * z, height: shape.h * z }}
                onMouseDown={(e) => onShapeDown(e, shape, false)}
                onDoubleClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), onChart(shape.id))}
              >
                <div className="shape-inner" style={{ width: shape.w, height: shape.h, transform: `scale(${z})`, transformOrigin: '0 0' }}>
                  <ShapeView shape={shape} />
                </div>
                {shape.id === chartId && <span className="chart-resize" onMouseDown={(e) => onShapeDown(e, shape, true)} />}
              </div>
            )
          })}
          {pen && pen.tool !== 'eraser' && (
            <div className="draw-layer" onMouseDown={onDrawDown}>
              {stroke && (
                <svg width="100%" height="100%" aria-hidden>
                  <polyline points={stroke.reduce((text, n, i) => text + (i % 2 === 0 ? `${n * z},` : `${n * z} `), '')} fill="none" stroke={pen.color} strokeWidth={pen.width * z} strokeLinecap="round" strokeLinejoin="round" opacity={pen.tool === 'marker' ? 0.4 : 1} />
                </svg>
              )}
            </div>
          )}
          {showNotes &&
            Object.entries(sheet.cells).map(([key, cell]) => {
              if (!cell.note) return null
              const [, letters, digits] = key.match(/^([A-Z]+)(\d+)$/)!
              const col = [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
              const row = Number(digits) - 1
              if (hidden.has(row) || col >= COLS) return null
              return (
                <div key={key} className="note-bubble" data-keep style={{ left: lefts[col + 1] + 8, top: topOf(row) }}>
                  {cell.note}
                </div>
              )
            })}
          <textarea
            ref={handles.input}
            className={`cell-editor${editing ? ' open' : ''}`}
            style={editorStyle}
            aria-label="Zelle"
            spellCheck={false}
            value={editing ? editing.text : REST}
            onFocus={(e) => !book.now.current.editing && e.target.select()}
            autoFocus
            onChange={onType}
            onKeyDown={onKeyDown}
            onCopy={(e) => copy(e, false)}
            onCut={(e) => copy(e, true)}
            onPaste={paste}
          />
        </div>
      </div>
      {menu && (
          <ContextList
            style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.max(8, Math.min(menu.y, window.innerHeight - 370)) }}
            onClose={() => (setMenu(null), focusInput())}
            onInsert={onInsertLines}
            onClear={() => book.change((now) => clear(now, area, 'values', hidden))}
            onNote={onNote}
            onDeleteNote={sheet.cells[cellName(anchor.col, anchor.row)]?.note ? onDeleteNote : undefined}
          />
      )}
      {listMenu && listAt(sheet, anchor.col, anchor.row) && (
        <div className="menu context list-menu" data-keep style={{ left: Math.max(8, Math.min(listMenu.x, window.innerWidth - 230)), top: Math.max(8, Math.min(listMenu.y, window.innerHeight - 310)) }}>
          {listItems(sheet, valueAt, listAt(sheet, anchor.col, anchor.row)!).map((item) => (
            <MenuItem key={item} label={item} checked={display(valueAt(anchor.col, anchor.row), sheet.cells[cellName(anchor.col, anchor.row)]?.s?.format) === item} onClick={() => choose(item)} />
          ))}
        </div>
      )}
      {bubble && !showNotes && !menu && (
        <div className="note-bubble floating" data-keep style={{ left: Math.min(bubble.x, window.innerWidth - 240), top: Math.min(bubble.y, window.innerHeight - 120) }}>
          {bubble.note}
        </div>
      )}
      {filterMenu && filtered && sheet.filter && (
        <FilterList
          key={filterMenu.col}
          x={filterMenu.x}
          y={filterMenu.y}
          entries={columnValues(sheet, valueAt, filterMenu.col)}
          excluded={sheet.filter.excluded[filterMenu.col] ?? []}
          onClose={() => (setFilterMenu(null), focusInput())}
          onSort={(descending) => {
            const rowsOnly = { ...filtered, top: filtered.top + 1 }
            if (rowsOnly.bottom < rowsOnly.top) return
            const sorted = sortRows(book.now.current.book, sheetIndex, rowsOnly, filterMenu.col, descending)
            book.change(() => sorted)
          }}
          onApply={(excluded) => book.change((now) => ({ ...now, filter: { area: filtered, excluded: { ...now.filter!.excluded, [filterMenu.col]: excluded } } }))}
        />
      )}
    </div>
  )
}

/** Das Menü an einer gefilterten Überschrift */
function FilterList(props: { x: number; y: number; entries: string[]; excluded: string[]; onClose: () => void; onSort: (descending: boolean) => void; onApply: (excluded: string[]) => void }) {
  const [off, setOff] = useState(() => new Set(props.excluded))
  const [search, setSearch] = useState('')
  const shown = props.entries.filter((entry) => entry.toLowerCase().includes(search.toLowerCase()))
  const run = (action: () => void) => () => (props.onClose(), action())
  const check = (entries: string[], on: boolean) => setOff((now) => new Set(on ? [...now].filter((e) => !entries.includes(e)) : [...now, ...entries]))
  return (
    <div className="menu filter-menu" style={{ left: Math.min(props.x, window.innerWidth - 260), top: Math.max(8, Math.min(props.y, window.innerHeight - 440)) }}>
      <MenuItem label="Von A bis Z sortieren" onClick={run(() => props.onSort(false))} />
      <MenuItem label="Von Z bis A sortieren" onClick={run(() => props.onSort(true))} />
      <input placeholder="Suchen" aria-label="Werte suchen" data-keep value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="filter-values">
        <label className="check">
          <input type="checkbox" checked={shown.every((entry) => !off.has(entry))} onChange={(e) => check(shown, e.target.checked)} />
          (Alles auswählen)
        </label>
        {shown.map((entry) => (
          <label key={entry} className="check" data-keep>
            <input type="checkbox" checked={!off.has(entry)} onChange={(e) => check([entry], e.target.checked)} />
            {entry === '' ? '(Leere)' : entry}
          </label>
        ))}
      </div>
      <div className="filter-actions">
        <button type="button" className="primary" disabled={props.entries.length > 0 && props.entries.every((entry) => off.has(entry))} onClick={run(() => props.onApply([...off]))}>
          OK
        </button>
        <button type="button" onClick={props.onClose}>Abbrechen</button>
      </div>
    </div>
  )
}

function ContextList({ style, onClose, onInsert, onClear, onNote, onDeleteNote }: { style: CSSProperties; onClose: () => void; onInsert: Props['onInsertLines']; onClear: () => void; onNote: () => void; onDeleteNote?: () => void }) {
  const items: [string, () => void][] = [
    ['Ausschneiden', () => void window.api.edit('cut')],
    ['Kopieren', () => void window.api.edit('copy')],
    ['Einfügen', () => void window.api.edit('paste')],
    ['Zeilen einfügen', () => onInsert('row', false)],
    ['Spalten einfügen', () => onInsert('col', false)],
    ['Zeilen löschen', () => onInsert('row', true)],
    ['Spalten löschen', () => onInsert('col', true)],
    ['Inhalte löschen', onClear],
    ['Kommentar…', onNote]
  ]
  if (onDeleteNote) items.push(['Kommentar löschen', onDeleteNote])
  return (
    <div className="menu context" style={style} onMouseDown={(e) => (e.preventDefault(), e.stopPropagation())}>
      {items.map(([label, run]) => (
        <MenuItem key={label} label={label} onClick={() => (onClose(), run())} />
      ))}
    </div>
  )
}
