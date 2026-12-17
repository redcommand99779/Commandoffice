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
import { chartData, filterArea, hiddenRows, marks } from './features'
import { calculator, cellName, colIndex, display, isError } from './formula'
import Grid, { fontPx, type Clipboard } from './Grid'
import MatrixRibbon, { type RibbonActions, type Tab } from './MatrixRibbon'
import { bounded, clear, COL_WIDTH, COLS, extent, fill, inside, merge, mergeAt, newSheet, overlaps, region, renameSheet, ROW_HEIGHT, ROWS, sameArea, setStyle, shiftLines, sortRows, unmerge, used, type Chart, type ChartType, type RuleKind, type Style } from './model'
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

const tabs: Tab[] = ['Start', 'Einfügen', 'Formeln', 'Daten', 'Ansicht']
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
  const [printing, setPrinting] = useState<'paper' | 'pdf' | null>(null)
  const [painting, setPainting] = useState(false)
  const [chartId, setChartId] = useState<string | null>(null)
  const [ruleKind, setRuleKind] = useState<RuleKind | null>(null)

  const input = useRef<HTMLTextAreaElement>(null)
  const clipboard = useRef<Clipboard>(null)
  const valuesOnly = useRef(false)
  const painter = useRef<Style | null>(null)
  const root = useRef<HTMLDivElement>(null)
  /** Verhindert, dass das Verlassen des Namensfelds eines Blatts ein zweites Mal umbenennt */
  const naming = useRef(false)

  const values = useMemo(() => calculator(book.book.sheets), [book.book])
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
    setChartId(null)
    setRuleKind(null)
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

  const actions: RibbonActions = {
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

  function jumpTo(text: string) {
    const match = text.trim().toUpperCase().match(/^([A-Z]{1,2})(\d{1,5})(?::([A-Z]{1,2})(\d{1,5}))?$/)
    setName(null)
    focusGrid()
    if (!match) return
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

      <Grid book={book} values={values} zoom={zoom} showFormulas={showFormulas} gridlines={gridlines} handles={{ input, clipboard, valuesOnly, painter }} onInsertLines={insertLines} chartId={chartId} onChart={setChartId} />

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
            <span key={index} className={index === sheetIndex ? 'sheettab active' : 'sheettab'}>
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
  const end = extent(sheet)
  // Verbundene Zellen mit Inhalt ragen über das Benutzte hinaus
  for (const m of sheet.merges ?? []) {
    if (!sheet.cells[cellName(m.left, m.top)]) continue
    end.right = Math.max(end.right, m.right)
    end.bottom = Math.max(end.bottom, m.bottom)
  }
  const cols = Array.from({ length: end.right + 1 }, (_, i) => i)
  const rows = Array.from({ length: Math.min(end.bottom + 1, 5000) }, (_, i) => i).filter((row) => !hidden.has(row))
  const widths = cols.map((col) => sheet.widths[col] ?? COL_WIDTH)
  const total = widths.reduce((a, b) => a + b, 0)
  // A4 mit 12 mm Rand: 700 Punkte breit im Hochformat, 1030 im Querformat
  const landscape = total > 700
  const scale = Math.min(1, (landscape ? 1030 : 700) / total)

  return (
    <div className="matrix-print" data-keep>
      <style>{`@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }`}</style>
      <table style={{ width: total, zoom: scale }}>
        <colgroup>
          {widths.map((width, col) => (
            <col key={col} style={{ width }} />
          ))}
        </colgroup>
        <tbody>
          {/* Leere Zeilen behalten ihre Höhe */}
          {rows.map((row) => (
            <tr key={row} style={{ height: 22 }}>
              {cols.map((col) => {
                const m = mergeAt(sheet, col, row)
                // Verdeckte Zellen lässt die erste Zelle der Verbindung weg
                const first = m && m.left === col && row === rows.find((r) => inside(m, col, r))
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
                    colSpan={m ? Math.min(m.right, end.right) - m.left + 1 : undefined}
                    rowSpan={m ? rows.filter((r) => r >= m.top && r <= m.bottom).length : undefined}
                    className={s?.border ? 'bordered' : undefined}
                    style={{
                      fontFamily: s?.font,
                      fontSize: fontPx(s, 1),
                      fontWeight: s?.b ? 700 : undefined,
                      fontStyle: s?.i ? 'italic' : undefined,
                      textDecoration: s?.u ? 'underline' : undefined,
                      color: mark.color ?? s?.color,
                      backgroundColor: mark.fill ?? s?.fill,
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
          ))}
        </tbody>
      </table>
      {/* Diagramme stehen im Ausdruck unter der Tabelle */}
      {sheet.charts?.map((c) => (
        <div key={c.id} className="print-chart" style={{ width: Math.min(c.w, 700), height: (c.h * Math.min(c.w, 700)) / c.w }}>
          <ChartSvg type={c.type} title={c.title} data={chartData(sheet, valueAt, c.area)} width={c.w} height={c.h} />
        </div>
      ))}
    </div>
  )
}
