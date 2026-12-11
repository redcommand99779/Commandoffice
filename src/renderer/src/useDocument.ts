import type { Editor } from '@tiptap/react'
import { EditorState } from '@tiptap/pm/state'
import { useEffect, useRef, useState } from 'react'
import { standardDesign } from './design'
import { defaultPage, isDefaultPage, normalizePage, type PageSettings } from './pageSettings'
import { getSettings, useSettings } from './settings'

/** Die Einstellungen eines neuen Dokuments, wie in den Einstellungen festgelegt */
const newPage = (): PageSettings => ({ ...defaultPage, size: getSettings().paperSize, margins: getSettings().margins, design: standardDesign() })

const emptyDocument = { type: 'doc', content: [{ type: 'paragraph' }] }
const SAVE_DELAY = 1500

export const fileName = (path: string | null) =>
  path ? path.split(/[\\/]/).pop()!.replace(/\.codoc$/i, '') : 'Unbenannt'

/** Verwaltet das geöffnete Dokument: Speichern, Öffnen, Autospeichern und Sicherungskopie. */
export function useDocument(editor: Editor) {
  const [info, setInfo] = useState(() => ({ path: null as string | null, dirty: false, failed: false, page: newPage() }))
  const [autoSave, setAutoSaveState] = useState(() => localStorage.getItem('autoSave') !== 'off')

  // Als Ref, damit Zeitgeber und Ereignisse immer den aktuellen Stand sehen
  const ref = useRef({
    path: null as string | null,
    page: info.page,
    changes: 0,
    savedChanges: 0,
    generation: 0,
    failed: false,
    autoSave,
    timer: undefined as number | undefined,
    busy: false,
    restored: false
  })
  const doc = ref.current

  const isDirty = () =>
    doc.changes !== doc.savedChanges && !(doc.path === null && editor.isEmpty && !Object.values(editor.state.doc.attrs).some(Boolean) && isDefaultPage(doc.page, newPage()))

  const snapshot = () => ({ content: editor.getJSON(), page: doc.page })

  function refresh() {
    const dirty = isDirty()
    window.api.setDirty(dirty)
    setInfo({ path: doc.path, dirty, failed: doc.failed, page: doc.page })
  }

  function stopTimer() {
    window.clearTimeout(doc.timer)
    doc.timer = undefined
  }

  // Der Zeitgeber wird nicht neu gestartet, sonst würde beim Dauertippen nie gespeichert
  function schedule() {
    doc.timer ??= window.setTimeout(() => {
      doc.timer = undefined
      if (doc.busy) schedule()
      else void backUp()
    }, SAVE_DELAY)
  }

  async function backUp() {
    if (!isDirty()) return window.api.deleteDraft()
    if (doc.autoSave && doc.path && (await save(false, true))) return
    await window.api.writeDraft(doc.path, snapshot())
  }

  async function save(saveAs: boolean, silent = false): Promise<boolean> {
    stopTimer()
    const { generation, changes } = doc
    try {
      const path = await window.api.saveFile(doc.path, snapshot(), saveAs)
      if (generation !== doc.generation) return true
      if (!path) {
        if (isDirty()) schedule()
        return false
      }
      doc.path = path
      doc.savedChanges = changes
      doc.failed = false
      refresh()
      if (isDirty()) schedule()
      else await window.api.deleteDraft()
      return true
    } catch {
      doc.failed = true
      refresh()
      if (!silent) await window.api.showError('Das Dokument konnte nicht gespeichert werden.')
      return false
    }
  }

  /** Darf das aktuelle Dokument geschlossen werden? Fragt bei Ungespeichertem nach. */
  async function mayLeave(): Promise<boolean> {
    stopTimer()
    if (!isDirty()) return true
    if (doc.autoSave && doc.path && (await save(false, true))) return true

    const choice = await window.api.askUnsaved(fileName(doc.path))
    if (choice === 'save') return save(false)
    if (choice === 'discard') return true
    schedule()
    return false
  }

  function load(path: string | null, content: object, page: unknown, unsaved = false) {
    const node = editor.schema.nodeFromJSON(content)
    node.check()
    stopTimer()
    // Neuer Zustand, damit „Rückgängig“ nicht ins vorherige Dokument springt
    editor.view.updateState(EditorState.create({ doc: node, plugins: editor.state.plugins }))
    editor.view.dispatch(editor.state.tr)
    doc.generation++
    doc.path = path
    doc.page = normalizePage(page)
    doc.changes = unsaved ? 1 : 0
    doc.savedChanges = 0
    doc.failed = false
    refresh()
  }

  // Verhindert, dass z. B. zweimal Strg+O zwei Dialoge übereinander öffnet
  async function exclusive(action: () => Promise<boolean>): Promise<boolean> {
    if (doc.busy) return false
    doc.busy = true
    try {
      return await action()
    } finally {
      doc.busy = false
    }
  }

  const newDocument = () =>
    exclusive(async () => {
      if (!(await mayLeave())) return false
      load(null, emptyDocument, newPage())
      await window.api.deleteDraft()
      return true
    })

  const openDocument = (chosen?: string) =>
    exclusive(async () => {
      const path = chosen ?? (await window.api.pickFile())
      if (!path) return false
      if (path === doc.path) return true
      if (!(await mayLeave())) return false
      try {
        const stored = await window.api.readFile(path)
        load(path, stored.content, stored.page)
      } catch {
        if (isDirty()) schedule()
        await window.api.showError(`„${fileName(path)}“ konnte nicht geöffnet werden.`)
        return false
      }
      await window.api.deleteDraft()
      return true
    })

  /** Neues, noch nicht gespeichertes Dokument mit vorgegebenem Inhalt (Seriendruck, Umschlag) */
  const createDocument = (content: object, page: PageSettings) =>
    exclusive(async () => {
      if (!(await mayLeave())) return false
      load(null, content, page, true)
      await window.api.deleteDraft()
      schedule()
      return true
    })

  const saveDocument = (saveAs = false) => exclusive(() => save(saveAs))

  const closeApp = () =>
    exclusive(async () => {
      if (!(await mayLeave())) {
        window.api.keepWindow()
        return false
      }
      await window.api.deleteDraft()
      window.api.closeWindow()
      return true
    })

  /** Holt nach einem Absturz die Sicherungskopie zurück. */
  async function restoreDraft(): Promise<boolean> {
    if (doc.restored) return false
    doc.restored = true
    const draft = await window.api.readDraft()
    if (!draft) return false
    try {
      load(draft.path, draft.content, draft.page, true)
      return true
    } catch {
      return false
    }
  }

  function setPage(page: PageSettings) {
    doc.page = page
    doc.changes++
    refresh()
    schedule()
  }

  function setAutoSave(on: boolean) {
    localStorage.setItem('autoSave', on ? 'on' : 'off')
    doc.autoSave = on
    setAutoSaveState(on)
    if (on && isDirty()) schedule()
  }

  useEffect(() => {
    const onUpdate = () => {
      doc.changes++
      refresh()
      schedule()
    }
    editor.on('update', onUpdate)
    const stopListening = window.api.onCloseRequest(() => void closeApp())
    return () => {
      editor.off('update', onUpdate)
      stopListening()
    }
  })

  // Ein noch unberührtes neues Dokument übernimmt geänderte Vorgaben sofort
  const settings = useSettings()
  useEffect(() => {
    if (doc.path || doc.changes) return
    doc.page = newPage()
    refresh()
  }, [settings])

  return { ...info, autoSave, setAutoSave, setPage, newDocument, openDocument, createDocument, saveDocument, restoreDraft }
}

export type DocumentActions = ReturnType<typeof useDocument>
