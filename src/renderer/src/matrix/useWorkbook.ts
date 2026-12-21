import { useEffect, useRef, useState } from 'react'
import { autoSaveOn, useAutoSave } from '../autosave'
import { reportDirty } from '../dirty'
import { fileName } from '../useDocument'
import { listAt, listItems } from './features'
import { calculator, cellName, readInput } from './formula'
import { areaOf, COLS, expand, inside, mergeAt, newWorkbook, normalizeWorkbook, position, ROWS, withCells, type Area, type Sheet, type Workbook } from './model'

export type Pos = { col: number; row: number }
/** Die Zelle, die gerade bearbeitet wird. byTyping: durch Lostippen begonnen, dann bestätigen die Pfeile. */
export type Editing = { col: number; row: number; text: string; byTyping: boolean; inBar: boolean }

type Snapshot = { book: Workbook; sheet: number; anchor: Pos; focus: Pos }
const HISTORY = 200
const SAVE_DELAY = 1500
const start = (): Snapshot => ({ book: newWorkbook(), sheet: 0, anchor: { col: 0, row: 0 }, focus: { col: 0, row: 0 } })

const clamp = (pos: Pos): Pos => ({ col: Math.max(0, Math.min(COLS - 1, pos.col)), row: Math.max(0, Math.min(ROWS - 1, pos.row)) })

const isPristine = (book: Workbook) => book.sheets.length === 1 && !Object.keys(book.sheets[0].cells).length

/** Verwaltet die geöffnete Arbeitsmappe: Markierung, Eingabe, Rückgängig, Speichern und Sicherungskopie. */
export function useWorkbook() {
  const [, setTick] = useState(0)
  const autoSave = useAutoSave()
  const ref = useRef({
    ...start(),
    editing: null as Editing | null,
    past: [] as Snapshot[],
    future: [] as Snapshot[],
    path: null as string | null,
    changes: 0,
    savedChanges: 0,
    generation: 0,
    failed: false,
    timer: undefined as number | undefined,
    busy: false,
    restored: false
  })
  const s = ref.current
  const render = () => setTick((n) => n + 1)

  const isDirty = () => s.changes !== s.savedChanges && !(s.path === null && isPristine(s.book))
  const snapshot = () => ({ content: s.book, page: null, kind: 'matrix' as const })

  function refresh() {
    reportDirty('matrix', isDirty())
    render()
  }

  function stopTimer() {
    window.clearTimeout(s.timer)
    s.timer = undefined
  }

  function schedule() {
    s.timer ??= window.setTimeout(() => {
      s.timer = undefined
      if (s.busy) schedule()
      else void backUp()
    }, SAVE_DELAY)
  }

  async function backUp() {
    if (!isDirty()) return window.api.deleteDraft('matrix')
    if (autoSaveOn() && s.path && (await save(false, true))) return
    await window.api.writeDraft(s.path, snapshot())
  }

  async function save(saveAs: boolean, silent = false): Promise<boolean> {
    stopTimer()
    const { generation, changes } = s
    try {
      const path = await window.api.saveFile(s.path, snapshot(), saveAs)
      if (generation !== s.generation) return true
      if (!path) {
        if (isDirty()) schedule()
        return false
      }
      s.path = path
      s.savedChanges = changes
      s.failed = false
      refresh()
      if (isDirty()) schedule()
      else await window.api.deleteDraft('matrix')
      return true
    } catch {
      s.failed = true
      refresh()
      if (!silent) await window.api.showError('Die Tabelle konnte nicht gespeichert werden.')
      return false
    }
  }

  // ---- Ändern

  const current = () => s.book.sheets[s.sheet]
  const area = (): Area => expand(current(), areaOf(s.anchor, s.focus))

  function select(anchor: Pos, focus: Pos = anchor) {
    // In einer verbundenen Zelle ist immer die linke obere die aktive
    const to = clamp(anchor)
    const merged = mergeAt(current(), to.col, to.row)
    s.anchor = merged ? { col: merged.left, row: merged.top } : to
    s.focus = clamp(focus)
    render()
  }

  /** Auf einem geschützten Blatt ändern sich nur Zellen, die freigegeben sind */
  function allowed(next: Workbook): boolean {
    const old = current()
    if (!old.protected) return true
    const sheet = next.sheets[s.sheet]
    if (sheet === old) return true
    if (!sheet || !sheet.protected) return !!sheet
    for (const key of new Set([...Object.keys(old.cells), ...Object.keys(sheet.cells)])) if (old.cells[key] !== sheet.cells[key] && !old.cells[key]?.s?.unlocked) return false
    return Object.keys({ ...old, ...sheet }).every((k) => k === 'cells' || (old as Record<string, unknown>)[k] === (sheet as Record<string, unknown>)[k])
  }

  const PROTECTED = 'Das Blatt ist geschützt. Zum Ändern den Schutz unter „Überprüfen“ aufheben.'

  function apply(next: Workbook, extra: Partial<Snapshot> = {}) {
    // Wer nur Blätter ändert, behält die Namen
    const book = 'names' in next ? next : { ...next, names: s.book.names }
    if (!allowed(book)) {
      void window.api.showError(PROTECTED)
      render()
      return
    }
    s.past.push({ book: s.book, sheet: s.sheet, anchor: s.anchor, focus: s.focus })
    if (s.past.length > HISTORY) s.past.shift()
    s.future = []
    Object.assign(s, extra, { book })
    s.changes++
    refresh()
    schedule()
  }

  function change(edit: (sheet: Sheet) => Sheet, extra: Partial<Snapshot> = {}) {
    apply({ sheets: s.book.sheets.map((sheet, i) => (i === s.sheet ? edit(sheet) : sheet)) }, extra)
  }

  function step(from: Snapshot[], to: Snapshot[]) {
    const next = from.pop()
    if (!next) return
    to.push({ book: s.book, sheet: s.sheet, anchor: s.anchor, focus: s.focus })
    Object.assign(s, next)
    s.editing = null
    s.changes++
    refresh()
    schedule()
  }

  function setSheet(index: number) {
    commit()
    s.sheet = index
    select({ col: 0, row: 0 })
  }

  // ---- Eingabe

  function startEdit(options: { text?: string; byTyping?: boolean; inBar?: boolean } = {}) {
    const { col, row } = s.anchor
    if (current().protected && !current().cells[cellName(col, row)]?.s?.unlocked) return void window.api.showError(PROTECTED)
    s.editing = { col, row, text: options.text ?? current().cells[cellName(col, row)]?.v ?? '', byTyping: !!options.byTyping, inBar: !!options.inBar }
    render()
  }

  function setEditing(patch: Partial<Editing>) {
    if (!s.editing) return
    Object.assign(s.editing, patch)
    render()
  }

  /** Schreibt die Eingabe in die Zelle, mit fillArea in die ganze Markierung */
  function commit(fillArea = false) {
    const editing = s.editing
    if (!editing) return
    s.editing = null
    const sheet = current()
    let text = editing.text
    // Fehlende Klammern am Ende ergänzen, wie in Excel
    if (text.startsWith('=')) {
      const bare = text.replace(/"[^"]*"/g, '')
      const open = bare.split('(').length - bare.split(')').length
      if (open > 0) text += ')'.repeat(open)
    }
    const target = fillArea ? area() : areaOf(editing, editing)
    if (!fillArea && text === (sheet.cells[cellName(editing.col, editing.row)]?.v ?? '')) return render()

    // Eine Zelle mit Auswahlliste nimmt nur deren Einträge an
    const list = listAt(sheet, editing.col, editing.row)
    if (list && text !== '' && !text.startsWith('=')) {
      const values = calculator(s.book.sheets, s.book.names)
      const allowed = listItems(sheet, (col, row) => values(s.sheet, col, row), list)
      // Zahlen aus einem Bereich darf man auch ohne ihr Format tippen
      const from = list.from
      if (from) for (const [key, cell] of Object.entries(sheet.cells)) if (inside(from, position(key).col, position(key).row)) allowed.push(cell.v)
      if (!allowed.some((item) => item.toLowerCase() === text.toLowerCase())) {
        render()
        void window.api.showError('Dieser Wert steht nicht in der Auswahlliste.')
        return
      }
    }

    const detected = /^=(HEUTE|DATUM|TODAY|DATE)\(/i.test(text) ? 'date' : text.startsWith('=') ? undefined : readInput(text).format
    const changes: Parameters<typeof withCells>[1] = []
    const written = changes as [string, { v: string; s?: object; note?: string } | undefined][]
    for (let row = target.top; row <= Math.min(target.bottom, target.top + 4999); row++)
      for (let col = target.left; col <= target.right; col++) {
        const key = cellName(col, row)
        const old = sheet.cells[key]
        const style = { ...old?.s }
        if (detected && (!style.format || style.format === 'standard')) style.format = detected
        if (text.includes('\n')) style.wrap = true
        written.push([key, { ...old, v: text, s: style }])
      }
    change((now) => withCells(now, written))
  }

  function cancel() {
    s.editing = null
    render()
  }

  // ---- Datei

  function load(path: string | null, content: unknown, unsaved = false) {
    const book = normalizeWorkbook(content)
    stopTimer()
    Object.assign(s, start(), { book, path, editing: null, past: [], future: [], failed: false })
    s.generation++
    s.changes = unsaved ? 1 : 0
    s.savedChanges = 0
    refresh()
  }

  async function exclusive(action: () => Promise<boolean>): Promise<boolean> {
    if (s.busy) return false
    s.busy = true
    try {
      return await action()
    } finally {
      s.busy = false
    }
  }

  /** Darf die Arbeitsmappe geschlossen werden? Fragt bei Ungespeichertem nach. */
  async function mayLeave(): Promise<boolean> {
    commit()
    stopTimer()
    if (!isDirty()) return true
    if (autoSaveOn() && s.path && (await save(false, true))) return true
    const choice = await window.api.askUnsaved(s.path ? fileName(s.path) : 'Mappe')
    if (choice === 'save') return save(false)
    if (choice === 'discard') return true
    schedule()
    return false
  }

  const newBook = () =>
    exclusive(async () => {
      if (!(await mayLeave())) return false
      load(null, newWorkbook())
      await window.api.deleteDraft('matrix')
      return true
    })

  const open = (path: string) =>
    exclusive(async () => {
      if (path === s.path) return true
      if (!(await mayLeave())) return false
      try {
        load(path, (await window.api.readFile(path)).content)
      } catch {
        if (isDirty()) schedule()
        await window.api.showError(`„${fileName(path)}“ konnte nicht geöffnet werden.`)
        return false
      }
      await window.api.deleteDraft('matrix')
      return true
    })

  const saveBook = (saveAs = false) => {
    commit()
    return exclusive(() => save(saveAs))
  }

  async function restoreDraft(): Promise<boolean> {
    if (s.restored) return false
    s.restored = true
    const draft = await window.api.readDraft('matrix')
    if (!draft) return false
    try {
      load(draft.path, draft.content, true)
      return true
    } catch {
      return false
    }
  }

  // Wird „Automatisch speichern“ eingeschaltet, gleich nachholen
  useEffect(() => {
    if (autoSave && isDirty()) schedule()
  }, [autoSave])

  return {
    book: s.book,
    sheetIndex: s.sheet,
    sheet: current(),
    anchor: s.anchor,
    focus: s.focus,
    area: area(),
    editing: s.editing,
    path: s.path,
    dirty: isDirty(),
    failed: s.failed,
    canUndo: s.past.length > 0,
    canRedo: s.future.length > 0,
    autoSave,
    /** Der aktuelle Stand, auch mitten in einer Ereignisbehandlung */
    now: ref,
    select,
    apply,
    change,
    setSheet,
    undo: () => step(s.past, s.future),
    redo: () => step(s.future, s.past),
    startEdit,
    setEditing,
    commit,
    cancel,
    newBook,
    open,
    save: saveBook,
    mayClose: () => exclusive(mayLeave),
    resume: () => void (isDirty() && schedule()),
    restoreDraft
  }
}

export type WorkbookActions = ReturnType<typeof useWorkbook>
