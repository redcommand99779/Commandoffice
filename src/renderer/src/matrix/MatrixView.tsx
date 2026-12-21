// Das Fenster von Matrix: Titelleiste, Menüband, Bearbeitungsleiste, Gitter, Blätter und Statusleiste
import { Add16Regular, ArrowLeft20Regular, ArrowRedo20Regular, ArrowUndo20Regular, Dismiss16Regular, Save20Regular, Settings20Regular, Subtract16Regular } from '@fluentui/react-icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import { setAutoSave } from '../autosave'
import Logo from '../Logo'
import { Menu, MenuItem } from '../Menu'
import { showSettings } from '../settings'
import { Button } from '../ui'
import { fileName } from '../useDocument'
import ChartSvg from './Chart'
import { GoalDialog, HelpDialog, LinkDialog, ShapeTextDialog, ListDialog, NamesDialog, NoteDialog, NumberDialog, PivotDialog, SplitDialog, type PivotChoice } from './Dialogs'
import { cellStyles, chartData, filterArea, hiddenRows, listAt, marks } from './features'
import { calculator, cellName, colIndex, colName, display, isError, parse, writeSheet } from './formula'
import Grid, { fontPx, textWidth, type Clipboard } from './Grid'
import MatrixRibbon, { type RibbonActions, type Tab } from './MatrixRibbon'
import type { Pen } from './Shapes'
import ShapeView from './Shapes'
import { bounded, clear, COL_WIDTH, COLS, defaultPage, extent, fill, inside, merge, mergeAt, collapseGroups, goalSeek, groupLines, hiddenLines, nameProblem, newSheet, overlaps, position, region, renameSheet, ROW_HEIGHT, ROWS, removeDuplicates, sameArea, setHeight, setHidden, setStyle, shiftLines, sortRows, splitText, ungroupLines, unmerge, used, withCells, type Area, type Chart, type ChartType, type NameDef, type Page, type Pivot, type RuleKind, type Shape, type Sheet, type Spark, type Style, type TableStyle } from './model'
import { buildPivot } from './pivot'
import RuleDialog, { type NewRule } from './RuleDialog'
import type { WorkbookActions } from './useWorkbook'
import './matrix.css'

type Props = {
  book: WorkbookActions
  hidden: boolean
  onBack: () => void
  onNew: () => void
  onOpen: (path?: string) => void
}

const tabs: Tab[] = ['Start', 'Einfügen', 'Zeichnen', 'Seitenlayout', 'Formeln', 'Daten', 'Überprüfen', 'Ansicht', 'Hilfe']
const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72]
const number = (value: number) => display(Number(value.toPrecision(12)))

export default function MatrixView({ book, hidden, onBack, onNew, onOpen }: Props) {
  const { sheet, sheetIndex, anchor, focus, area, editing } = book
  const [tab, setTab] = useState<Tab>('Start')
  const [zoom, setZoomValue] = useState(100)
  const [showFormulas, setShowFormulas] = useState(false)
  const [gridlines, setGridlines] = useState(true)
  const [formulaBar, setFormulaBar] = useState(true)
  const [finding, setFinding] = useState(false)
  const [search, setSearch] = useState('')
  const [replacement, setReplacement] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ index: number; name: string } | null>(null)
  const [pen, setPen] = useState<Pen | null>(null)
  const [helpKind, setHelpKind] = useState<'keys' | 'functions' | null>(null)
  const [tabMenu, setTabMenu] = useState<{ index: number; x: number; y: number } | null>(null)
  const [printing, setPrinting] = useState<'paper' | 'pdf' | null>(null)
  const [painting, setPainting] = useState(false)
  const [chartId, setChartId] = useState<string | null>(null)
  const [ruleKind, setRuleKind] = useState<RuleKind | null>(null)
  const [dialog, setDialog] = useState<'list' | 'note' | 'pivot' | 'height' | 'width' | 'link' | 'split' | 'names' | 'goal' | 'shapeText' | null>(null)
  const [pivotSource, setPivotSource] = useState<Area | null>(null)
  const [showNotes, setShowNotes] = useState(false)

  const input = useRef<HTMLTextAreaElement>(null)
  const clipboard = useRef<Clipboard>(null)
  const valuesOnly = useRef(false)
  const painter = useRef<Style | null>(null)
  const root = useRef<HTMLDivElement>(null)
  /** Verhindert, dass das Verlassen des Namensfelds eines Blatts ein zweites Mal umbenennt */
  const naming = useRef(false)

  const values = useMemo(() => calculator(book.book.sheets, book.book.names), [book.book])
  const activeKey = cellName(anchor.col, anchor.row)
  const style = sheet.cells[activeKey]?.s ?? {}
  const title = book.path ? fileName(book.path) : 'Mappe'
  const setZoom = (value: number) => setZoomValue(Math.max(50, Math.min(200, Math.round(value))))
  const focusGrid = () => input.current?.focus({ preventScroll: true })
  const chart = sheet.charts?.find((c) => c.id === chartId)
  const hiddenNow = () => hiddenRows(sheet, (col, row) => values(sheetIndex, col, row))

  useEffect(() => {
    if (!hidden) focusGrid()
  }, [hidden])

  useEffect(() => {
    if (!painter.current) setPainting(false)
  })

  useEffect(() => {
    if (!tabMenu) return
    const close = (event: Event) => {
      if (event.type === 'mousedown' ? (event.target as HTMLElement).closest?.('.tab-menu') : (event as KeyboardEvent).key !== 'Escape') return
      setTabMenu(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => (document.removeEventListener('mousedown', close), document.removeEventListener('keydown', close))
  }, [tabMenu])

  useEffect(() => {
    setChartId(null)
    setRuleKind(null)
    setDialog(null)
  }, [sheetIndex, book.path])

  // Strg+Mausrad zoomt die Tabelle
  useEffect(() => {
    const element = root.current!
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      setZoomValue((now) => Math.max(50, Math.min(200, now + (event.deltaY < 0 ? 10 : -10))))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (hidden) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'f' || key === 'h') setFinding(true)
      else if (key === 'p') print('paper')
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // ---- Befehle

  /** Schließt eine offene Eingabe ab und gibt dem Gitter danach wieder die Tastatur */
  function act(action: () => void) {
    book.commit()
    focusGrid()
    action()
  }

  function insertLines(axis: 'row' | 'col', remove: boolean) {
    act(() => {
      const from = axis === 'row' ? area.top : area.left
      const count = (axis === 'row' ? area.bottom : area.right) - from + 1
      if (count >= (axis === 'row' ? ROWS : COLS)) return
      book.apply(shiftLines(book.now.current.book, sheetIndex, axis, from, remove ? -count : count))
    })
  }

  /** AutoSumme und Verwandte: sucht die Zahlen darüber oder links oder rechnet die Markierung aus */
  function autoFunction(fn: string) {
    book.commit()
    focusGrid()
    const isNumber = (col: number, row: number) => typeof values(sheetIndex, col, row) === 'number'
    const range = (left: number, top: number, right: number, bottom: number) => `${cellName(left, top)}:${cellName(right, bottom)}`
    const limit = bounded(sheet, area)
    const merged = mergeAt(sheet, anchor.col, anchor.row)

    if ((limit.right > limit.left || limit.bottom > limit.top) && !(merged && sameArea(merged, area)) && used(sheet, limit).length) {
      const inRow = limit.top === limit.bottom
      book.change((now) => {
        const cells = { ...now.cells }
        if (inRow) {
          if (limit.right + 1 < COLS) cells[cellName(limit.right + 1, limit.top)] = { ...cells[cellName(limit.right + 1, limit.top)], v: `=${fn}(${range(limit.left, limit.top, limit.right, limit.top)})` }
        } else if (limit.bottom + 1 < ROWS) {
          for (let col = limit.left; col <= limit.right; col++) {
            if (!Array.from({ length: limit.bottom - limit.top + 1 }, (_, i) => limit.top + i).some((row) => isNumber(col, row))) continue
            const key = cellName(col, limit.bottom + 1)
            cells[key] = { ...cells[key], v: `=${fn}(${range(col, limit.top, col, limit.bottom)})` }
          }
        }
        return { ...now, cells }
      })
      return
    }

    let text = `=${fn}(`
    let row = anchor.row - 1
    while (row >= 0 && isNumber(anchor.col, row)) row--
    let col = anchor.col - 1
    while (col >= 0 && isNumber(col, anchor.row)) col--
    if (row < anchor.row - 1) text += `${range(anchor.col, row + 1, anchor.col, anchor.row - 1)})`
    else if (col < anchor.col - 1) text += `${range(col + 1, anchor.row, anchor.col - 1, anchor.row)})`
    book.startEdit({ text })
  }

  function insertFunction(fn: string) {
    focusGrid()
    const now = book.now.current.editing
    if (now) book.setEditing({ text: `${now.text.startsWith('=') ? now.text : `=${now.text}`}${fn}(`, byTyping: false })
    else book.startEdit({ text: `=${fn}(` })
  }

  function changeDecimals(step: 1 | -1) {
    act(() => {
      const value = values(sheetIndex, anchor.col, anchor.row)
      const shown = typeof value === 'number' ? (display(value, style.format).match(/,(\d+)/)?.[1].length ?? 0) : 0
      const now = style.decimals ?? shown
      book.change((s) => setStyle(s, area, { decimals: Math.max(0, Math.min(10, now + step)) }))
    })
  }

  function sort(descending: boolean) {
    act(() => {
      const single = area.left === area.right && area.top === area.bottom
      const whole = single ? region(sheet, anchor.col, anchor.row) : bounded(sheet, area)
      const head = { ...whole }
      // Eine Überschrift (nur Text über Zahlen) bleibt oben stehen
      if (head.bottom > head.top) {
        const cols = Array.from({ length: head.right - head.left + 1 }, (_, i) => head.left + i)
        const textOnly = cols.every((col) => typeof values(sheetIndex, col, head.top) !== 'number')
        const numbersBelow = cols.some((col) => typeof values(sheetIndex, col, head.top + 1) === 'number')
        if (textOnly && numbersBelow) head.top++
      }
      if (sheet.merges?.some((m) => overlaps(m, head))) return void window.api.showError('Bereiche mit verbundenen Zellen können nicht sortiert werden.')
      const column = Math.max(head.left, Math.min(head.right, anchor.col))
      const sorted = sortRows(book.now.current.book, sheetIndex, head, column, descending)
      book.change(() => sorted)
    })
  }

  function findNext() {
    const wanted = search.toLowerCase()
    if (!wanted) return
    const hits = used(sheet, { left: 0, top: 0, right: COLS - 1, bottom: ROWS - 1 })
      .filter(({ col, row, cell }) => cell.v.toLowerCase().includes(wanted) || display(values(sheetIndex, col, row), cell.s?.format, cell.s?.decimals).toLowerCase().includes(wanted))
      .sort((a, b) => a.row - b.row || a.col - b.col)
    if (!hits.length) return void window.api.showError('Nichts gefunden.')
    const next = hits.find((hit) => hit.row > anchor.row || (hit.row === anchor.row && hit.col > anchor.col)) ?? hits[0]
    book.select({ col: next.col, row: next.row })
  }

  function replaceAll() {
    if (!search) return
    const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
    book.change((now) => ({
      ...now,
      cells: Object.fromEntries(Object.entries(now.cells).map(([key, cell]) => [key, { ...cell, v: cell.v.replace(pattern, () => replacement) }]))
    }))
  }

  // ---- Diagramme, Filter, Fixieren, verbundene Zellen

  function insertChart(type: ChartType) {
    act(() => {
      const single = area.left === area.right && area.top === area.bottom
      const source = single ? region(sheet, anchor.col, anchor.row) : bounded(sheet, area)
      if (!used(sheet, source).some(({ col, row }) => typeof values(sheetIndex, col, row) === 'number')) return void window.api.showError('Markiere zuerst Zahlen für das Diagramm.')
      // Rechts neben die Daten, mehrere Diagramme versetzt untereinander
      let x = 24
      for (let col = 0; col <= source.right; col++) x += sheet.widths[col] ?? COL_WIDTH
      let y = source.top * ROW_HEIGHT
      while (sheet.charts?.some((c) => Math.abs(c.x - x) < 24 && Math.abs(c.y - y) < 24)) y += 32
      const next: Chart = { id: `d${Date.now()}`, type, area: source, x, y, w: 420, h: 260, title: '' }
      book.change((now) => ({ ...now, charts: [...(now.charts ?? []), next] }))
      setChartId(next.id)
    })
  }

  function setChart(patch: Partial<Chart>) {
    book.commit()
    book.change((now) => ({ ...now, charts: now.charts?.map((c) => (c.id === chartId ? { ...c, ...patch } : c)) }))
  }

  // ---- Bilder, Formen, Zeichnungen

  const shape = sheet.shapes?.find((s) => s.id === chartId)

  /** Wohin eine neue Form kommt: ins sichtbare Feld, mehrere leicht versetzt */
  function freeSpot() {
    let x = 40
    let y = 40
    while (sheet.shapes?.some((s) => Math.abs(s.x - x) < 16 && Math.abs(s.y - y) < 16)) (x += 24), (y += 24)
    return { x, y }
  }

  function addShape(next: Omit<Shape, 'id' | 'x' | 'y'>) {
    const made: Shape = { ...freeSpot(), ...next, id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }
    book.change((now) => ({ ...now, shapes: [...(now.shapes ?? []), made].slice(-500) }))
    setChartId(made.id)
  }

  function insertShape(kind: Shape['kind']) {
    act(() => {
      const base = { stroke: '#d6006e', width: 2 }
      if (kind === 'rect') addShape({ kind, w: 160, h: 90, ...base, fill: '#ffe3f1' })
      else if (kind === 'ellipse') addShape({ kind, w: 150, h: 100, ...base, fill: '#e3f0ff', stroke: '#257de0' })
      else if (kind === 'line' || kind === 'arrow') addShape({ kind, w: 140, h: 60, ...base })
      else addShape({ kind: 'text', w: 180, h: 60, text: 'Text', stroke: '#1d1236', fill: '#fff8c5' })
    })
  }

  async function insertImage() {
    book.commit()
    let src: string | null = null
    try {
      src = await window.api.pickImage()
    } catch {
      return void window.api.showError('Dieses Bild geht nicht. Es muss ein PNG, JPG, GIF oder WebP unter 10 MB sein.')
    }
    if (!src) return
    const picture = new Image()
    picture.onload = () => {
      const scale = Math.min(1, 400 / picture.naturalWidth, 300 / picture.naturalHeight)
      act(() => addShape({ kind: 'image', src: src!, w: Math.max(8, Math.round(picture.naturalWidth * scale)), h: Math.max(8, Math.round(picture.naturalHeight * scale)) }))
    }
    picture.onerror = () => void window.api.showError('Dieses Bild lässt sich nicht öffnen.')
    picture.src = src
  }

  function setShape(patch: Partial<Shape>) {
    book.commit()
    book.change((now) => ({ ...now, shapes: now.shapes?.map((s) => (s.id === chartId ? { ...s, ...patch } : s)) }))
  }

  function removeShape() {
    act(() => {
      book.change((now) => ({ ...now, shapes: now.shapes?.filter((s) => s.id !== chartId) }))
      setChartId(null)
    })
  }

  function shapeOrder(front: boolean) {
    act(() =>
      book.change((now) => {
        const mine = now.shapes?.find((s) => s.id === chartId)
        if (!mine || !now.shapes) return now
        const others = now.shapes.filter((s) => s !== mine)
        return { ...now, shapes: front ? [...others, mine] : [mine, ...others] }
      })
    )
  }

  function removeChart() {
    act(() => {
      book.change((now) => ({ ...now, charts: now.charts?.filter((c) => c.id !== chartId) }))
      setChartId(null)
    })
  }

  function toggleFilter() {
    act(() => {
      if (sheet.filter) return book.change((now) => ({ ...now, filter: undefined }))
      const single = area.left === area.right && area.top === area.bottom
      const source = single ? region(sheet, anchor.col, anchor.row) : bounded(sheet, area)
      if (!used(sheet, source).length) return void window.api.showError('Markiere zuerst eine Tabelle mit Überschriften.')
      book.change((now) => ({ ...now, filter: { area: source, excluded: {} } }))
    })
  }

  function freeze(kind: 'here' | 'row' | 'col' | 'none') {
    act(() => {
      const next = kind === 'row' ? { rows: 1, cols: 0 } : kind === 'col' ? { rows: 0, cols: 1 } : kind === 'here' ? { rows: Math.min(anchor.row, 30), cols: Math.min(anchor.col, 10) } : undefined
      book.change((now) => ({ ...now, freeze: next && (next.rows || next.cols) ? next : undefined }))
    })
  }

  const merged = !!sheet.merges?.some((m) => overlaps(m, area))

  function toggleMerge() {
    act(() => {
      if (merged) return book.change((now) => unmerge(now, area))
      const limit = bounded(sheet, area)
      const cells = (limit.right - limit.left + 1) * (limit.bottom - limit.top + 1)
      if (cells < 2 || cells > 5000) return
      book.change((now) => merge(now, limit), { anchor: { col: limit.left, row: limit.top }, focus: { col: limit.left, row: limit.top } })
    })
  }

  function addRule(rule: NewRule) {
    setRuleKind(null)
    act(() => book.change((now) => ({ ...now, rules: [...(now.rules ?? []), { ...rule, area }] })))
  }

  // ---- Tabellenvorlage, Auswahlliste, Kommentare

  const list = listAt(sheet, anchor.col, anchor.row)
  const inTable = !!sheet.tables?.some((t) => overlaps(filterArea(sheet, { area: t.area, excluded: {} }), area))
  const note = sheet.cells[activeKey]?.note

  /** Die Liste, um die es geht: die Markierung oder der zusammenhängende Block um die Zelle */
  const listed = () => (area.left === area.right && area.top === area.bottom ? region(sheet, anchor.col, anchor.row) : bounded(sheet, area))

  function formatTable(style: TableStyle) {
    act(() => {
      const source = listed()
      if (!used(sheet, source).length) return void window.api.showError('Markiere zuerst eine Tabelle mit Überschriften.')
      // Eine vorhandene Vorlage bekommt nur die neue Farbe
      const old = sheet.tables?.find((t) => overlaps(filterArea(sheet, { area: t.area, excluded: {} }), source))
      book.change((now) => ({
        ...now,
        tables: [...(now.tables ?? []).filter((t) => !overlaps(t.area, old?.area ?? source)), { area: old?.area ?? source, style }],
        filter: now.filter ?? (old ? undefined : { area: source, excluded: {} })
      }))
    })
  }

  function removeTable() {
    act(() =>
      book.change((now) => {
        const gone = now.tables?.filter((t) => overlaps(filterArea(now, { area: t.area, excluded: {} }), area)) ?? []
        const filter = now.filter && gone.some((t) => t.area.left === now.filter!.area.left && t.area.top === now.filter!.area.top) ? undefined : now.filter
        return { ...now, tables: now.tables?.filter((t) => !gone.includes(t)), filter }
      })
    )
  }

  const listSource = () => (!list ? '' : list.from ? `=${cellName(list.from.left, list.from.top)}:${cellName(list.from.right, list.from.bottom)}` : list.items.join('; '))

  function applyList(source: string) {
    const match = source.toUpperCase().replace(/\$/g, '').match(/^=([A-Z]{1,2})(\d{1,5}):([A-Z]{1,2})(\d{1,5})$/)
    if (source.startsWith('=') && !match) return void window.api.showError('Gib den Bereich so an: =A1:A5')
    const from = match ? { left: colIndex(match[1]), top: Number(match[2]) - 1, right: colIndex(match[3]), bottom: Number(match[4]) - 1 } : undefined
    const items = from ? [] : [...new Set(source.split(';').map((item) => item.trim()).filter(Boolean))]
    if (!from && !items.length) return
    setDialog(null)
    act(() => book.change((now) => ({ ...now, lists: [...(now.lists ?? []).filter((l) => !overlaps(l.area, area)), { area: bounded(sheet, area), items, ...(from && { from }) }] })))
  }

  function setNote(text: string) {
    setDialog(null)
    act(() => {
      if (text === (note ?? '')) return
      book.change((now) => withCells(now, [[activeKey, { ...(now.cells[activeKey] ?? { v: '' }), note: text || undefined }]]))
    })
  }

  function gotoNote(step: 1 | -1) {
    act(() => {
      const order = (p: { col: number; row: number }) => p.row * COLS + p.col
      const notes = Object.keys(sheet.cells)
        .filter((key) => sheet.cells[key].note)
        .map(position)
        .sort((a, b) => order(a) - order(b))
      if (!notes.length) return
      const here = order(anchor)
      const next = step > 0 ? (notes.find((p) => order(p) > here) ?? notes[0]) : ([...notes].reverse().find((p) => order(p) < here) ?? notes[notes.length - 1])
      book.select(next)
    })
  }

  // ---- Pivot-Tabelle

  function newPivot() {
    act(() => {
      const source = listed()
      if (source.bottom <= source.top || !used(sheet, source).length) return void window.api.showError('Markiere zuerst eine Tabelle mit Überschriften.')
      setPivotSource(source)
      setDialog('pivot')
    })
  }

  function createPivot(choice: PivotChoice) {
    setDialog(null)
    if (!pivotSource) return
    act(() => {
      const current = book.now.current.book
      const definition: Pivot = { sheet: sheet.name, area: pivotSource, ...choice }
      const built = buildPivot(current, definition)
      if (!built) return
      let n = 1
      while (current.sheets.some((s) => s.name.toLowerCase() === `pivot${n}`)) n++
      const sheets = [...current.sheets, { ...newSheet(`Pivot${n}`), ...built, pivot: definition }]
      book.apply({ sheets }, { sheet: sheets.length - 1, anchor: { col: 0, row: 0 }, focus: { col: 0, row: 0 } })
    })
  }

  function refreshPivot() {
    act(() => {
      const built = sheet.pivot && buildPivot(book.now.current.book, sheet.pivot)
      if (!built) return void window.api.showError('Das Blatt mit den Daten gibt es nicht mehr.')
      // Eigene Breiten bleiben, der Inhalt wird neu gerechnet
      book.change((now) => ({ ...now, cells: built.cells, widths: { ...built.widths, ...now.widths } }))
    })
  }

  // ---- Zellenformatvorlagen, Links, Sparklines, Datentools, Schutz

  function cellStyle(key: string) {
    act(() => {
      const found = cellStyles.find((entry) => entry.key === key)
      if (!found) return
      book.change((now) => setStyle(found.replace ? clear(now, area, 'styles') : now, area, found.style))
    })
  }

  function applyLink(url: string) {
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) && !/^(https?:\/\/|mailto:)/i.test(url)) return void window.api.showError('Das ist keine gültige Adresse.')
    const address = /^(https?:\/\/|mailto:)/i.test(url) ? url : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url) ? `mailto:${url}` : `https://${url}`
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(address)) return void window.api.showError('Das ist keine gültige Adresse.')
    setDialog(null)
    act(() =>
      book.change((now) => {
        const next = setStyle(now, area, { link: address })
        // Eine leere Zelle zeigt die Adresse
        return area.left === area.right && area.top === area.bottom && !(now.cells[activeKey]?.v ?? '') ? withCells(next, [[activeKey, { ...next.cells[activeKey], v: url }]]) : next
      })
    )
  }

  function insertSpark(type: Spark['type']) {
    act(() => {
      const source = bounded(sheet, area)
      if (!used(sheet, source).some(({ col, row }) => typeof values(sheetIndex, col, row) === 'number')) return void window.api.showError('Markiere zuerst Zahlen für die Sparklines.')
      if (source.right + 1 >= COLS) return
      const added: Spark[] = []
      if (source.right > source.left) for (let row = source.top; row <= Math.min(source.bottom, source.top + 199); row++) added.push({ col: source.right + 1, row, data: { ...source, top: row, bottom: row }, type })
      else added.push({ col: source.right + 1, row: source.top, data: source, type })
      book.change((now) => ({ ...now, sparks: [...(now.sparks ?? []).filter((s) => !added.some((a) => a.col === s.col && a.row === s.row)), ...added] }))
    })
  }

  function removeSparks() {
    act(() => book.change((now) => ({ ...now, sparks: now.sparks?.filter((s) => !inside(area, s.col, s.row) && !overlaps(s.data, area)) })))
  }

  function dedupe() {
    act(() => {
      const single = area.left === area.right && area.top === area.bottom
      const target = single ? region(sheet, anchor.col, anchor.row) : bounded(sheet, area)
      const first = target.top + (single ? 1 : 0)
      if (target.bottom < first) return
      const { sheet: next, removed } = removeDuplicates(sheet, target, single)
      if (removed) book.change(() => next)
      void window.api.showInfo(removed ? `${removed} doppelte Zeilen entfernt, ${target.bottom - first + 1 - removed} eindeutige bleiben.` : 'Es wurden keine doppelten Zeilen gefunden.')
    })
  }

  function outline(kind: 'rows' | 'cols' | 'ungroup' | 'collapse' | 'expand') {
    act(() => {
      if (kind === 'rows') return book.change((now) => groupLines(now, 'row', area.top, Math.min(area.bottom, ROWS - 1)))
      if (kind === 'cols') return book.change((now) => groupLines(now, 'col', area.left, area.right))
      if (kind === 'ungroup') return book.change((now) => ungroupLines(ungroupLines(now, 'row', area.top, area.bottom), 'col', area.left, area.right))
      book.change((now) => collapseGroups(now, kind === 'collapse'))
    })
  }

  function seekGoal(target: string, goal: number, change: string) {
    setDialog(null)
    const pos = (name: string) => ({ col: colIndex(name.replace(/\d+/, '')), row: Number(name.replace(/\D+/, '')) - 1 })
    const to = pos(target)
    const from = pos(change)
    if (to.col >= COLS || from.col >= COLS || to.row >= ROWS || from.row >= ROWS || to.row < 0 || from.row < 0) return void window.api.showError('Diese Zelle gibt es nicht.')
    if (!(sheet.cells[target]?.v ?? '').startsWith('=')) return void window.api.showError('In der Zielzelle muss eine Formel stehen.')
    if ((sheet.cells[change]?.v ?? '').startsWith('=')) return void window.api.showError('Die veränderbare Zelle darf keine Formel enthalten.')
    const found = goalSeek(book.book, sheetIndex, to, goal, from)
    if (found === null) return void window.api.showInfo('Für diesen Zielwert wurde keine Lösung gefunden.')
    act(() => book.change((now) => withCells(now, [[change, { ...now.cells[change], v: String(found).replace('.', ',') }]])))
    void window.api.showInfo(`Lösung gefunden: ${change} = ${display(found)}`)
  }

  function split(separator: string) {
    setDialog(null)
    act(() => book.change((now) => splitText(now, bounded(now, area), separator)))
  }

  const locked = !style.unlocked
  const toggleProtect = () => act(() => book.change((now) => ({ ...now, protected: now.protected ? undefined : true })))
  const toggleLock = () => act(() => book.change((now) => setStyle(now, area, { unlocked: locked })))

  // ---- Zeilenhöhe, Spaltenbreite, Ausblenden

  const lastRowOf = () => Math.min(area.bottom, area.top + 1999, ROWS - 1)
  const lastColOf = () => Math.min(area.right, COLS - 1)

  function formatCells(kind: 'rowHeight' | 'colWidth' | 'fitRows' | 'fitCols' | 'hideRows' | 'hideCols' | 'unhide') {
    act(() => {
      if (kind === 'rowHeight') return setDialog('height')
      if (kind === 'colWidth') return setDialog('width')
      if (kind === 'fitRows') return book.change((now) => setHeight(now, area.top, lastRowOf(), null))
      if (kind === 'hideRows') return book.change((now) => setHidden(now, 'row', area.top, Math.min(area.bottom, ROWS - 1), true))
      if (kind === 'hideCols') return book.change((now) => setHidden(now, 'col', area.left, lastColOf(), true))
      if (kind === 'unhide')
        return book.change((now) => {
          const open = setHidden(setHidden(now, 'row', area.top, Math.min(area.bottom, ROWS - 1), false), 'col', area.left, lastColOf(), false)
          // Eingeklappte Gruppen in der Markierung klappen auf
          return { ...open, groups: open.groups?.map((g) => (g.collapsed && (g.axis === 'row' ? g.from <= area.bottom && g.to >= area.top : g.from <= area.right && g.to >= area.left) ? { ...g, collapsed: false } : g)) }
        })
      // Optimale Spaltenbreite: so breit wie der längste Eintrag
      const widths = { ...sheet.widths }
      for (let col = area.left; col <= lastColOf(); col++) {
        let widest = 0
        for (const { cell, row } of used(sheet, { left: col, right: col, top: 0, bottom: ROWS - 1 })) {
          const text = display(values(sheetIndex, col, row), cell.s?.format, cell.s?.decimals)
          widest = Math.max(widest, ...text.split('\n').map((line) => textWidth(line, cell.s, 1)))
        }
        widths[col] = widest ? Math.min(600, Math.ceil(widest) + 14) : COL_WIDTH
      }
      book.change((now) => ({ ...now, widths }))
    })
  }

  function applySize(kind: 'height' | 'width', value: number) {
    setDialog(null)
    act(() => {
      if (kind === 'height') return book.change((now) => setHeight(now, area.top, lastRowOf(), Math.max(8, Math.min(400, Math.round(value)))))
      const widths = { ...sheet.widths }
      for (let col = area.left; col <= lastColOf(); col++) widths[col] = Math.max(24, Math.min(600, Math.round(value)))
      book.change((now) => ({ ...now, widths }))
    })
  }

  const page: Page = sheet.page ?? defaultPage
  const setPage = (patch: Partial<Page>) => act(() => book.change((now) => ({ ...now, page: { ...(now.page ?? defaultPage), ...patch } })))

  const actions: RibbonActions = {
    shape,
    insertShape,
    insertImage,
    setShape,
    removeShape,
    shapeOrder,
    editShapeText: () => act(() => setDialog('shapeText')),
    pen,
    setPen,
    showHelp: setHelpKind,
    outline,
    goalSeek: () => act(() => setDialog('goal')),
    hasGroups: !!sheet.groups?.length,
    names: (book.book.names ?? []).map((n) => n.name),
    editNames: () => act(() => setDialog('names')),
    useName: useNameInFormula,
    cellStyle,
    hasLink: !!style.link,
    editLink: () => act(() => setDialog('link')),
    removeLink: () => act(() => book.change((now) => setStyle(now, area, { link: undefined }))),
    insertSpark,
    removeSparks,
    dedupe,
    splitText: () => act(() => setDialog('split')),
    protectedSheet: !!sheet.protected,
    toggleProtect,
    locked,
    toggleLock,
    formatCells,
    inTable,
    formatTable,
    removeTable,
    hasList: !!list,
    editList: () => act(() => setDialog('list')),
    removeList: () => act(() => book.change((now) => ({ ...now, lists: now.lists?.filter((l) => !overlaps(l.area, area)) }))),
    newPivot,
    isPivot: !!sheet.pivot,
    refreshPivot,
    hasNote: !!note,
    anyNotes: Object.values(sheet.cells).some((c) => c.note),
    editNote: () => act(() => setDialog('note')),
    deleteNote: () => setNote(''),
    gotoNote,
    showNotes,
    setShowNotes,
    page,
    setPage,
    setPrintArea: (set) => setPage({ area: set ? bounded(sheet, area) : undefined }),
    print,
    fontStep: (step) => {
      const size = style.size ?? 11
      const next = step > 0 ? (sizes.find((s) => s > size) ?? 72) : ([...sizes].reverse().find((s) => s < size) ?? 8)
      act(() => book.change((s) => setStyle(s, area, { size: next })))
    },
    merged,
    toggleMerge,
    newRule: (kind) => act(() => setRuleKind(kind)),
    removeRules: (all) => act(() => book.change((now) => ({ ...now, rules: all ? undefined : now.rules?.filter((r) => !overlaps(r.area, area)) }))),
    chart,
    insertChart,
    setChart,
    removeChart,
    filtering: !!sheet.filter,
    filtered: Object.values(sheet.filter?.excluded ?? {}).some((list) => list.length),
    toggleFilter,
    showAll: () => act(() => book.change((now) => ({ ...now, filter: now.filter && { ...now.filter, excluded: {} } }))),
    frozen: !!sheet.freeze,
    freeze,
    style,
    setStyle: (patch) => act(() => book.change((s) => setStyle(s, area, patch))),
    decimals: changeDecimals,
    paste: (only) => act(() => ((valuesOnly.current = !!only), void window.api.edit('paste'))),
    cut: () => act(() => void window.api.edit('cut')),
    copy: () => act(() => void window.api.edit('copy')),
    painting,
    paint: () =>
      act(() => {
        painter.current = painter.current ? null : { ...style }
        setPainting(!!painter.current)
      }),
    insertLines,
    autoFunction,
    insertFunction,
    fill: (direction) =>
      act(() => {
        const down = direction === 'down'
        const limit = bounded(sheet, area)
        const from = down ? (area.top === area.bottom ? Math.max(0, area.top - 1) : area.top) : area.left === area.right ? Math.max(0, area.left - 1) : area.left
        const source = down ? { ...limit, top: from, bottom: from } : { ...limit, left: from, right: from }
        book.change((s) => fill(s, source, down ? { ...limit, top: from } : { ...limit, left: from }))
      }),
    clear: (what) => act(() => book.change((s) => clear(s, area, what))),
    sort,
    find: () => setFinding(true),
    showFormulas,
    setShowFormulas,
    gridlines,
    setGridlines,
    formulaBar,
    setFormulaBar,
    zoom,
    setZoom
  }

  // ---- Drucken und Exportieren

  function print(kind: 'paper' | 'pdf') {
    book.commit()
    setPrinting(kind)
  }

  // Erst wenn die Druckfassung im Fenster steht, wird gedruckt
  useEffect(() => {
    if (!printing) return
    const run = async () => {
      try {
        if (printing === 'paper') await window.api.print()
        else await window.api.exportPdf(title)
      } catch {
        await window.api.showError('Die PDF-Datei konnte nicht gespeichert werden. Ist sie noch geöffnet?')
      }
      setPrinting(null)
    }
    const timer = window.setTimeout(run, 100)
    return () => window.clearTimeout(timer)
  }, [printing])

  function exportCsv() {
    book.commit()
    const end = extent(sheet)
    const lines = Array.from({ length: end.bottom + 1 }, (_, row) =>
      Array.from({ length: end.right + 1 }, (_, col) => {
        const cell = sheet.cells[cellName(col, row)]
        const text = cell ? display(values(sheetIndex, col, row), cell.s?.format, cell.s?.decimals) : ''
        return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
      }).join(';')
    )
    void window.api.exportFile('csv', title, '﻿' + lines.join('\r\n')).catch(() => window.api.showError('Die Datei konnte nicht gespeichert werden.'))
  }

  // ---- Blätter

  function addSheet() {
    act(() => {
      let n = book.book.sheets.length + 1
      while (book.book.sheets.some((s) => s.name.toLowerCase() === `tabelle${n}`)) n++
      const sheets = [...book.now.current.book.sheets, newSheet(`Tabelle${n}`)]
      book.apply({ sheets }, { sheet: sheets.length - 1, anchor: { col: 0, row: 0 }, focus: { col: 0, row: 0 } })
    })
  }

  function removeSheet(index: number) {
    act(() => {
      const sheets = book.now.current.book.sheets.filter((_, i) => i !== index)
      book.apply({ sheets }, { sheet: Math.min(index, sheets.length - 1), anchor: { col: 0, row: 0 }, focus: { col: 0, row: 0 } })
    })
  }

  const tabColors: [string, string][] = [
    ['Pink', '#ff3fb4'],
    ['Blau', '#257de0'],
    ['Grün', '#00b894'],
    ['Orange', '#f47230'],
    ['Lila', '#6a4ce2']
  ]

  /** Ändert die Blätter, ohne die Auswahl zu verlieren; select: Nummer des Blatts, das danach aktiv ist */
  function editSheets(edit: (sheets: Sheet[]) => Sheet[], select: number = sheetIndex) {
    act(() => {
      const sheets = edit(book.now.current.book.sheets)
      book.apply({ sheets }, select === sheetIndex ? {} : { sheet: select, anchor: { col: 0, row: 0 }, focus: { col: 0, row: 0 } })
    })
  }

  function copySheet(index: number) {
    const source = book.book.sheets[index]
    let n = 2
    const base = source.name.slice(0, 26)
    while (book.book.sheets.some((s) => s.name.toLowerCase() === `${base} (${n})`.toLowerCase())) n++
    editSheets((sheets) => [...sheets.slice(0, index + 1), { ...source, name: `${base} (${n})` }, ...sheets.slice(index + 1)], index + 1)
  }

  function moveSheet(index: number, by: -1 | 1) {
    const sheets = book.book.sheets
    let to = index + by
    while (sheets[to]?.hidden) to += by
    if (to < 0 || to >= sheets.length) return
    editSheets((list) => {
      const next = [...list]
      ;[next[index], next[to]] = [next[to], next[index]]
      return next
    }, sheetIndex === index ? to : sheetIndex === to ? index : sheetIndex)
  }

  function hideSheet(index: number) {
    const other = book.book.sheets.findIndex((s, i) => i !== index && !s.hidden)
    if (other < 0) return
    editSheets((sheets) => sheets.map((s, i) => (i === index ? { ...s, hidden: true } : s)), sheetIndex === index ? other : sheetIndex)
  }

  function startRename(index: number, name: string) {
    naming.current = true
    setRenaming({ index, name })
  }

  function cancelRename() {
    naming.current = false
    setRenaming(null)
    focusGrid()
  }

  function finishRename() {
    if (!renaming || !naming.current) return
    naming.current = false
    const { index } = renaming
    const wanted = renaming.name.trim().slice(0, 31)
    setRenaming(null)
    focusGrid()
    const taken = book.book.sheets.some((s, i) => i !== index && s.name.toLowerCase() === wanted.toLowerCase())
    if (!wanted || wanted === book.book.sheets[index].name) return
    if (taken || /[[\]:*?/\\!]/.test(wanted)) return void window.api.showError('Dieser Blattname geht nicht. Er ist schon vergeben oder enthält Zeichen wie : / ? * [ ] !')
    book.apply(renameSheet(book.book, index, wanted))
  }

  // ---- Namensfeld und Bearbeitungsleiste

  /** Der Bezug der Markierung als Name-Bezug, zum Beispiel =Tabelle1!$A$1:$B$5 */
  function selectionRef() {
    const cell = (col: number, row: number) => `$${colName(col)}$${row + 1}`
    const one = area.left === area.right && area.top === area.bottom
    return `=${writeSheet(sheet.name)}!${cell(area.left, area.top)}${one ? '' : `:${cell(area.right, area.bottom)}`}`
  }

  function setNames(names: NameDef[]) {
    setDialog(null)
    act(() => book.apply({ sheets: book.now.current.book.sheets, names: names.length ? names : undefined }))
  }

  function useNameInFormula(name: string) {
    focusGrid()
    const now = book.now.current.editing
    if (now) book.setEditing({ text: `${now.text.startsWith('=') ? now.text : `=${now.text}`}${name}`, byTyping: false })
    else book.startEdit({ text: `=${name}` })
  }

  function jumpTo(text: string) {
    const match = text.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,5})(?::([A-Z]{1,2})(\d{1,5}))?$/)
    setName(null)
    focusGrid()
    if (!match) {
      const wanted = text.trim()
      const found = book.book.names?.find((n) => n.name.toLowerCase() === wanted.toLowerCase())
      if (found) {
        try {
          const node = parse(found.ref.slice(1))
          if (node.kind === 'ref' && node.ref.a.row >= 0) {
            const target = node.ref.sheet === null ? sheetIndex : book.book.sheets.findIndex((s) => s.name.toLowerCase() === node.ref.sheet!.toLowerCase())
            if (target >= 0) {
              if (target !== sheetIndex) book.setSheet(target)
              book.select({ col: node.ref.a.col, row: node.ref.a.row }, node.ref.b ? { col: node.ref.b.col, row: node.ref.b.row } : undefined)
            }
          }
        } catch {
          /* kein Bezug */
        }
      } else if (wanted && !nameProblem(wanted, (book.book.names ?? []).map((n) => n.name))) {
        // Ein neuer Name im Namensfeld benennt die Markierung
        setNames([...(book.book.names ?? []), { name: wanted, ref: selectionRef() }])
      }
      return
    }
    const from = { col: colIndex(match[1]), row: Number(match[2]) - 1 }
    book.select(from, match[3] ? { col: colIndex(match[3]), row: Number(match[4]) - 1 } : from)
  }

  function finishBar(save: boolean, dc = 0, dr = 0) {
    if (save) book.commit()
    else book.cancel()
    focusGrid()
    if (dc || dr) book.select({ col: book.now.current.anchor.col + dc, row: book.now.current.anchor.row + dr })
  }

  // ---- Summen in der Statusleiste

  const stats = useMemo(() => {
    if (area.left === area.right && area.top === area.bottom) return null
    const hidden = hiddenNow()
    const found = used(sheet, area)
      .filter(({ row }) => !hidden.has(row))
      .map(({ col, row }) => values(sheetIndex, col, row))
    const filled = found.filter((v) => v !== null && v !== '')
    const numbers = filled.filter((v): v is number => typeof v === 'number')
    if (filled.length < 2 && !numbers.length) return null
    const sum = numbers.reduce((a, b) => a + b, 0)
    return { count: filled.length, sum: numbers.length ? sum : null, average: numbers.length ? sum / numbers.length : null, broken: found.some(isError) }
  }, [sheet, anchor, focus, values])

  const status = book.failed ? 'Speichern fehlgeschlagen' : book.dirty ? 'Nicht gespeichert' : book.path ? 'Gespeichert' : ''
  const raw = sheet.cells[activeKey]?.v ?? ''

  return (
    <div className="matrix" ref={root} hidden={hidden}>
      <header className="titlebar">
        <button className="back" onClick={() => (book.commit(), onBack())}>
          <ArrowLeft20Regular /> Startseite
        </button>
        <div className="quick">
          <Button title="Speichern (Strg+S)" icon={<Save20Regular />} onClick={() => void book.save()} />
          <Button title="Rückgängig (Strg+Z)" icon={<ArrowUndo20Regular />} disabled={!book.canUndo} onClick={() => act(book.undo)} />
          <Button title="Wiederholen (Strg+Y)" icon={<ArrowRedo20Regular />} disabled={!book.canRedo} onClick={() => act(book.redo)} />
        </div>
        <Logo program="matrix" size={24} />
        <span className="doc-title" title={book.path ?? undefined} data-keep={book.path ? true : undefined}>
          {title} – Commandoffice Matrix
        </span>
        <span className="status">{status}</span>
        <label className="autosave" title="Speichert Änderungen von selbst, sobald das Dokument eine Datei hat">
          Automatisch speichern
          <input type="checkbox" role="switch" checked={book.autoSave} onChange={(e) => setAutoSave(e.target.checked)} />
        </label>
        <div className="quick">
          <Button title="Einstellungen" icon={<Settings20Regular />} onClick={() => showSettings()} />
        </div>
      </header>

      <div className="tabbar">
        <nav className="tabs">
          <Menu trigger={(_, toggle) => <button type="button" className="tab" onClick={toggle}>Datei</button>}>
            {(close) => (
              <>
                <MenuItem label="Neue Tabelle" onClick={() => (close(), onNew())} />
                <MenuItem label="Öffnen…" onClick={() => (close(), onOpen())} />
                <MenuItem label="Speichern" onClick={() => (close(), void book.save())} />
                <MenuItem label="Speichern unter…" onClick={() => (close(), void book.save(true))} />
                <MenuItem label="Drucken…" onClick={() => (close(), print('paper'))} />
                <MenuItem label="Als PDF speichern…" onClick={() => (close(), print('pdf'))} />
                <MenuItem label="Als CSV speichern…" onClick={() => (close(), exportCsv())} />
                <MenuItem label="Einstellungen" onClick={() => (close(), showSettings())} />
              </>
            )}
          </Menu>
          {tabs.map((entry) => (
            <button key={entry} className={entry === tab ? 'tab active' : 'tab'} onMouseDown={(e) => e.preventDefault()} onClick={() => setTab(entry)}>
              {entry}
            </button>
          ))}
        </nav>
      </div>

      <div
        className="ribbon-host"
        onWheel={(event) => {
          const target = event.target as HTMLElement
          const ribbon = target.closest('.ribbon')
          if (ribbon && !event.ctrlKey && !target.closest('.menu')) ribbon.scrollLeft += event.deltaY
        }}
      >
        <MatrixRibbon tab={tab} actions={actions} />
      </div>

      {formulaBar && (
        <div className="formulabar">
          <input
            className="namebox"
            aria-label="Namensfeld"
            data-keep
            value={name ?? activeKey}
            onFocus={(e) => (book.commit(), e.target.select())}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setName(null)}
            onKeyDown={(e) => {
              // Sonst käme der Zeilenumbruch in der Zelle an, die gleich die Tastatur bekommt
              if (e.key === 'Enter') (e.preventDefault(), jumpTo(e.currentTarget.value))
              else if (e.key === 'Escape') (setName(null), focusGrid())
            }}
          />
          <Button title="Abbrechen" label="✕" disabled={!editing} onClick={() => finishBar(false)} />
          <Button title="Eingeben" label="✓" disabled={!editing} onClick={() => finishBar(true)} />
          <span className="fx">fx</span>
          <input
            className="formula-input"
            aria-label="Bearbeitungsleiste"
            data-keep
            spellCheck={false}
            value={editing ? editing.text.replace(/\n/g, '⏎') : raw.replace(/\n/g, '⏎')}
            onFocus={() => (book.now.current.editing ? book.setEditing({ inBar: true, byTyping: false }) : book.startEdit({ inBar: true }))}
            onChange={(e) => book.setEditing({ text: e.target.value.replace(/⏎/g, '\n'), inBar: true })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.preventDefault(), finishBar(true, 0, 1))
              else if (e.key === 'Tab') (e.preventDefault(), finishBar(true, e.shiftKey ? -1 : 1, 0))
              else if (e.key === 'Escape') finishBar(false)
            }}
          />
        </div>
      )}

      {finding && (
        <div className="findbar">
          <input autoFocus placeholder="Suchen" aria-label="Suchen" data-keep value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' ? findNext() : e.key === 'Escape' && (setFinding(false), focusGrid()))} />
          <button type="button" onClick={findNext}>Weitersuchen</button>
          <input placeholder="Ersetzen durch" aria-label="Ersetzen durch" data-keep value={replacement} onChange={(e) => setReplacement(e.target.value)} />
          <button type="button" onClick={replaceAll}>Alle ersetzen</button>
          <button type="button" aria-label="Schließen" title="Schließen" onClick={() => (setFinding(false), focusGrid())}>
            <Dismiss16Regular />
          </button>
        </div>
      )}

      <Grid book={book} values={values} zoom={zoom} showFormulas={showFormulas} gridlines={gridlines} handles={{ input, clipboard, valuesOnly, painter }} onInsertLines={insertLines} chartId={chartId} onChart={setChartId} pen={tab === 'Zeichnen' ? pen : null} showNotes={showNotes} onNote={actions.editNote} onDeleteNote={actions.deleteNote} />

      {dialog === 'height' && <NumberDialog title="Zeilenhöhe" label="Höhe in Punkten" initial={sheet.heights?.[anchor.row] ?? ROW_HEIGHT} min={8} max={400} onClose={() => (setDialog(null), focusGrid())} onApply={(n) => applySize('height', n)} />}
      {dialog === 'width' && <NumberDialog title="Spaltenbreite" label="Breite in Punkten" initial={sheet.widths[anchor.col] ?? COL_WIDTH} min={24} max={600} onClose={() => (setDialog(null), focusGrid())} onApply={(n) => applySize('width', n)} />}
      {dialog === 'shapeText' && shape && <ShapeTextDialog initial={shape.text ?? ''} onClose={() => (setDialog(null), focusGrid())} onApply={(text) => (setDialog(null), setShape({ text }), focusGrid())} />}
      {helpKind && <HelpDialog kind={helpKind} onClose={() => (setHelpKind(null), focusGrid())} />}
      {dialog === 'goal' && <GoalDialog target={activeKey} onClose={() => (setDialog(null), focusGrid())} onApply={seekGoal} />}
      {dialog === 'names' && <NamesDialog names={book.book.names ?? []} suggestion={selectionRef()} onClose={() => (setDialog(null), focusGrid())} onApply={setNames} />}
      {dialog === 'link' && <LinkDialog initial={style.link ?? ''} onClose={() => (setDialog(null), focusGrid())} onApply={applyLink} />}
      {dialog === 'split' && <SplitDialog onClose={() => (setDialog(null), focusGrid())} onApply={split} />}
      {dialog === 'list' && <ListDialog initial={listSource()} onClose={() => (setDialog(null), focusGrid())} onApply={applyList} />}
      {dialog === 'note' && <NoteDialog initial={note ?? ''} onClose={() => (setDialog(null), focusGrid())} onApply={setNote} />}
      {dialog === 'pivot' && pivotSource && (
        <PivotDialog
          area={pivotSource}
          headings={Array.from({ length: pivotSource.right - pivotSource.left + 1 }, (_, i) => display(values(sheetIndex, pivotSource.left + i, pivotSource.top)))}
          // Die erste Spalte mit Zahlen ist als Wertefeld vorgeschlagen
          numeric={Math.max(
            0,
            Array.from({ length: pivotSource.right - pivotSource.left + 1 }, (_, i) => i).find((i) => typeof values(sheetIndex, pivotSource.left + i, pivotSource.top + 1) === 'number') ?? 0
          )}
          onClose={() => (setDialog(null), focusGrid())}
          onApply={createPivot}
        />
      )}
      {ruleKind && <RuleDialog kind={ruleKind} onClose={() => (setRuleKind(null), focusGrid())} onApply={addRule} />}

      <div className="sheetbar">
        {book.book.sheets.map((entry, index) =>
          renaming?.index === index ? (
            <input
              key={index}
              autoFocus
              aria-label="Blattname"
              data-keep
              value={renaming.name}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setRenaming({ index, name: e.target.value })}
              onBlur={finishRename}
              onKeyDown={(e) => (e.key === 'Enter' ? (e.preventDefault(), finishRename()) : e.key === 'Escape' && cancelRename())}
            />
          ) : (
            <span
              key={index}
              className={index === sheetIndex ? 'sheettab active' : 'sheettab'}
              hidden={entry.hidden}
              style={entry.color ? { borderBottom: `3px solid ${entry.color}`, borderRadius: '6px 6px 0 0' } : undefined}
              onContextMenu={(e) => {
                e.preventDefault()
                setTabMenu({ index, x: e.clientX, y: e.clientY })
              }}
            >
              <button type="button" data-keep onClick={() => (book.setSheet(index), focusGrid())} onDoubleClick={() => startRename(index, entry.name)} title="Doppelklick zum Umbenennen">
                {entry.name}
              </button>
              {index === sheetIndex && book.book.sheets.length > 1 && (
                <button type="button" className="sheet-close" aria-label="Blatt löschen" title="Blatt löschen" onClick={() => removeSheet(index)}>
                  <Dismiss16Regular />
                </button>
              )}
            </span>
          )
        )}
        <button type="button" className="sheet-add" aria-label="Neues Blatt" title="Neues Blatt" onClick={addSheet}>
          <Add16Regular />
        </button>
        {tabMenu && (
          <div className="menu context tab-menu" style={{ position: 'fixed', left: Math.min(tabMenu.x, window.innerWidth - 240), bottom: window.innerHeight - tabMenu.y + 6, top: 'auto' }} onMouseDown={(e) => (e.preventDefault(), e.stopPropagation())}>
            <MenuItem label="Umbenennen" onClick={() => (setTabMenu(null), startRename(tabMenu.index, book.book.sheets[tabMenu.index].name))} />
            <MenuItem label="Blatt kopieren" onClick={() => (setTabMenu(null), copySheet(tabMenu.index))} />
            <MenuItem label="Nach links verschieben" disabled={!book.book.sheets.slice(0, tabMenu.index).some((s) => !s.hidden)} onClick={() => (setTabMenu(null), moveSheet(tabMenu.index, -1))} />
            <MenuItem label="Nach rechts verschieben" disabled={!book.book.sheets.slice(tabMenu.index + 1).some((s) => !s.hidden)} onClick={() => (setTabMenu(null), moveSheet(tabMenu.index, 1))} />
            <div className="menu-separator" />
            {tabColors.map(([name, color]) => (
              <MenuItem key={color} label={`Registerfarbe ${name}`} checked={book.book.sheets[tabMenu.index].color === color} onClick={() => (setTabMenu(null), editSheets((sheets) => sheets.map((s, i) => (i === tabMenu.index ? { ...s, color } : s))))} />
            ))}
            <MenuItem label="Keine Registerfarbe" onClick={() => (setTabMenu(null), editSheets((sheets) => sheets.map((s, i) => (i === tabMenu.index ? { ...s, color: undefined } : s))))} />
            <div className="menu-separator" />
            <MenuItem label="Ausblenden" disabled={book.book.sheets.filter((s) => !s.hidden).length < 2} onClick={() => (setTabMenu(null), hideSheet(tabMenu.index))} />
            {book.book.sheets.map((s, i) =>
              s.hidden ? <MenuItem key={i} label={`Einblenden: ${s.name}`} onClick={() => (setTabMenu(null), editSheets((sheets) => sheets.map((x, k) => (k === i ? { ...x, hidden: undefined } : x))))} /> : null
            )}
            <MenuItem label="Löschen" disabled={book.book.sheets.length < 2} onClick={() => (setTabMenu(null), removeSheet(tabMenu.index))} />
          </div>
        )}
      </div>

      <footer className="statusbar">
        <span>{editing ? (editing.byTyping ? 'Eingeben' : 'Bearbeiten') : 'Bereit'}</span>
        <span className="stats">
          {stats?.average != null && <span>Mittelwert: {number(stats.average)}</span>}
          {stats && <span>Anzahl: {stats.count}</span>}
          {stats?.sum != null && <span>Summe: {number(stats.sum)}</span>}
        </span>
        <div className="zoombar">
          <button type="button" title="Verkleinern" aria-label="Verkleinern" onClick={() => setZoom(zoom - 10)}>
            <Subtract16Regular />
          </button>
          <input type="range" aria-label="Zoom" min={50} max={200} step={5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          <button type="button" title="Vergrößern" aria-label="Vergrößern" onClick={() => setZoom(zoom + 10)}>
            <Add16Regular />
          </button>
          <button type="button" className="zoom-label" title="Zoom auf 100 % zurücksetzen" aria-label="Zoom zurücksetzen" onClick={() => setZoom(100)}>
            {zoom} %
          </button>
        </div>
      </footer>

      {printing && <PrintTable book={book} values={values} />}
    </div>
  )
}

/** Nur für den Druck: das benutzte Rechteck des Blatts als Tabelle */
function PrintTable({ book, values }: { book: WorkbookActions; values: ReturnType<typeof calculator> }) {
  const { sheet, sheetIndex } = book
  const valueAt = (col: number, row: number) => values(sheetIndex, col, row)
  const hidden = hiddenRows(sheet, valueAt)
  const markOf = marks(sheet, valueAt)
  const page = sheet.page ?? defaultPage
  const end = extent(sheet)
  // Verbundene Zellen mit Inhalt ragen über das Benutzte hinaus
  for (const m of sheet.merges ?? []) {
    if (!sheet.cells[cellName(m.left, m.top)]) continue
    end.right = Math.max(end.right, m.right)
    end.bottom = Math.max(end.bottom, m.bottom)
  }
  const printed = page.area ?? end
  const cols = Array.from({ length: printed.right - printed.left + 1 }, (_, i) => printed.left + i).filter((col) => !hiddenLines(sheet, 'col').has(col))
  const rows = Array.from({ length: Math.min(printed.bottom - printed.top + 1, 5000) }, (_, i) => printed.top + i).filter((row) => !hidden.has(row))
  const widths = cols.map((col) => sheet.widths[col] ?? COL_WIDTH)
  const headWidth = page.headings ? 40 : 0
  const total = widths.reduce((a, b) => a + b, headWidth)

  // Papiermaße in Millimetern, bedruckbare Fläche in Bildpunkten
  const [short, long] = { A4: [210, 297], A3: [297, 420], A5: [148, 210] }[page.paper]
  const margin = { narrow: 7, normal: 12, wide: 25 }[page.margin]
  const pixels = (mm: number) => ((mm - 2 * margin) * 96) / 25.4
  const landscape = page.orientation === 'landscape' || (page.orientation === 'auto' && total > pixels(short))
  const tall = (rows.length + (page.headings ? 1 : 0)) * ROW_HEIGHT
  const scale = page.fit === 'custom' ? (page.zoom ?? 100) / 100 : page.fit === 'none' ? 1 : Math.min(1, pixels(landscape ? long : short) / total, page.fit === 'page' ? pixels(landscape ? short : long) / (tall * 1.04) : 1)
  // Mit Druckbereich kommen nur Diagramme mit, deren Zahlen darin stehen
  const charts = sheet.charts?.filter((c) => !page.area || overlaps(page.area, c.area))

  /** Leere Zeilen behalten ihre Höhe */
  const renderRow = (row: number) => (
      <tr key={row} style={{ height: sheet.heights?.[row] ?? 22 }}>
        {page.headings && <th>{row + 1}</th>}
        {cols.map((col) => {
          const m = mergeAt(sheet, col, row)
          // Verdeckte Zellen lässt die erste Zelle der Verbindung weg
          const first = m && col === Math.max(m.left, printed.left) && row === rows.find((r) => inside(m, col, r))
          if (m && !first) return null
          const from = m ? { col: m.left, row: m.top } : { col, row }
          const cell = sheet.cells[cellName(from.col, from.row)]
          const s = cell?.s
          const value = cell?.v ? values(sheetIndex, from.col, from.row) : null
          const text = display(value, s?.format, s?.decimals)
          const mark = markOf(from.col, from.row, value, text)
          return (
            <td
              key={col}
              colSpan={m ? Math.min(m.right, printed.right) - Math.max(m.left, printed.left) + 1 : undefined}
              rowSpan={m ? rows.filter((r) => r >= m.top && r <= m.bottom).length : undefined}
              className={s?.border ? 'bordered' : undefined}
              style={{
                fontFamily: s?.font,
                fontSize: fontPx(s, 1),
                fontWeight: s?.b || mark.bold ? 700 : undefined,
                fontStyle: s?.i ? 'italic' : undefined,
                textDecoration: s?.u ? 'underline' : undefined,
                color: mark.color ?? s?.color,
                backgroundColor: mark.fill ?? s?.fill ?? mark.band,
                backgroundImage: mark.bar && `linear-gradient(90deg, ${mark.bar.color} ${mark.bar.percent}%, transparent ${mark.bar.percent}%)`,
                textAlign: s?.align ?? (typeof value === 'number' ? 'right' : 'left'),
                verticalAlign: s?.valign,
                whiteSpace: s?.wrap ? 'pre-wrap' : 'pre'
              }}
            >
              {text}
            </td>
          )
        })}
      </tr>
  )

  return (
    <div className="matrix-print" data-keep>
      <style>{`@page { size: ${page.paper} ${landscape ? 'landscape' : 'portrait'}; margin: ${margin}mm; }${page.numbers ? ' @page { @bottom-center { content: "Seite " counter(page) " von " counter(pages); font: 10px sans-serif; color: #555555; } }' : ''}`}</style>
      <table className={page.grid ? 'gridded' : undefined} style={{ width: total, zoom: scale }}>
        <colgroup>
          {page.headings && <col style={{ width: headWidth }} />}
          {widths.map((width, col) => (
            <col key={col} style={{ width }} />
          ))}
        </colgroup>
        {(page.headings || page.repeat) && (
          <thead>
            {page.headings && (
              <tr className="headings">
                <th />
                {cols.map((col) => (
                  <th key={col}>{colName(col)}</th>
                ))}
              </tr>
            )}
            {page.repeat && rows.length > 0 && renderRow(rows[0])}
          </thead>
        )}
        <tbody>
          {rows.slice(page.repeat ? 1 : 0).map(renderRow)}
        </tbody>
      </table>
      {sheet.shapes?.map((s) => (
        <div key={s.id} className="print-shape" style={{ width: s.w, height: s.h }}>
          <ShapeView shape={s} />
        </div>
      ))}
      {/* Diagramme stehen im Ausdruck unter der Tabelle */}
      {charts?.map((c) => (
        <div key={c.id} className="print-chart" style={{ width: Math.min(c.w, 700), height: (c.h * Math.min(c.w, 700)) / c.w }}>
          <ChartSvg type={c.type} title={c.title} data={chartData(sheet, valueAt, c.area)} width={c.w} height={c.h} />
        </div>
      ))}
    </div>
  )
}
