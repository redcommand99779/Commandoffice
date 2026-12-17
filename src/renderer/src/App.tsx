import { useEditor } from '@tiptap/react'
import { memo, useEffect, useState } from 'react'
import { extensions } from './editor'
import MatrixView from './matrix/MatrixView'
import { useWorkbook } from './matrix/useWorkbook'
import { getSettings, showSettings, useSettingsOpen } from './settings'
import SettingsDialog from './SettingsDialog'
import StartPage from './StartPage'
import { useDocument } from './useDocument'
import WordView from './WordView'

export type View = 'start' | 'word' | 'matrix'

// Ein verstecktes Programm wird nicht neu gezeichnet, während man im anderen arbeitet
const whileShown = (before: { hidden: boolean }, after: { hidden: boolean }) => before.hidden && after.hidden
const WordPane = memo(WordView, whileShown)
const MatrixPane = memo(MatrixView, whileShown)

export default function App() {
  const [view, setView] = useState<View>('start')
  // Matrix wird erst beim ersten Öffnen aufgebaut und bleibt dann bestehen
  const [matrixSeen, setMatrixSeen] = useState(false)
  if (view === 'matrix' && !matrixSeen) setMatrixSeen(true)
  // Der Editor lebt hier, damit der Text beim Wechsel zur Startseite erhalten bleibt
  const editor = useEditor({ extensions })
  const file = useDocument(editor)
  const sheet = useWorkbook()
  const settingsOpen = useSettingsOpen()

  async function showWordAfter(action: Promise<boolean>) {
    if (await action) setView('word')
  }

  const actions = {
    onNew: () => void showWordAfter(file.newDocument()),
    onOpen: (path?: string) => void openPath(path)
  }

  const newTable = () => void sheet.newBook().then((done) => done && setView('matrix'))

  /** Öffnet eine Datei mit dem passenden Programm. Ohne Pfad fragt der Öffnen-Dialog. */
  async function openPath(chosen?: string) {
    const path = chosen ?? (await window.api.pickFile(view === 'word' ? 'script' : view === 'matrix' ? 'matrix' : undefined))
    if (!path) return
    if (/\.comatrix$/i.test(path)) {
      if (await sheet.open(path)) setView('matrix')
    } else await showWordAfter(file.openDocument(path))
  }

  // Erst die Sicherungskopie, dann die doppelt angeklickte Datei: So geht nichts Ungespeichertes verloren
  useEffect(() => {
    let stopListening = () => {}
    let closed = false

    async function openRequested() {
      const path = await window.api.takeOpenRequest()
      if (!path) return
      showSettings(false)
      actions.onOpen(path)
    }

    void Promise.all([file.restoreDraft(), sheet.restoreDraft()]).then(([text, table]) => {
      if (text || getSettings().start === 'document') setView('word')
      else if (table) setView('matrix')
      if (closed) return
      stopListening = window.api.onOpenRequest(() => void openRequested())
      void openRequested()
    })
    return () => {
      closed = true
      stopListening()
    }
  }, [])

  useEffect(() => {
    if (view === 'word') editor.commands.focus()
  }, [view])

  // Beim Schließen des Fensters fragt jedes Programm nach seinem Ungespeicherten
  useEffect(() =>
    window.api.onCloseRequest(async () => {
      showSettings(false)
      if (!(await file.mayClose()) || !(await sheet.mayClose())) {
        file.resume()
        sheet.resume()
        window.api.keepWindow()
        return
      }
      await window.api.deleteDraft('script')
      await window.api.deleteDraft('matrix')
      window.api.closeWindow()
    })
  )

  // Tastenkürzel. AltGr meldet sich als Strg+Alt und darf nichts auslösen.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return
      const ctrl = event.ctrlKey && !event.altKey && !event.shiftKey
      const key = event.key.toLowerCase()

      if (event.key === 'F12' && view === 'word') void file.saveDocument(true)
      else if (ctrl && key === 's' && view === 'word') void file.saveDocument()
      else if (event.key === 'F12' && view === 'matrix') void sheet.save(true)
      else if (ctrl && key === 's' && view === 'matrix') void sheet.save()
      else if (ctrl && key === 'n' && view === 'matrix') newTable()
      else if (ctrl && key === 'o') actions.onOpen()
      else if (ctrl && key === 'n') actions.onNew()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <>
      {view === 'start' && <StartPage onWord={() => setView('word')} onMatrix={() => setView('matrix')} onNewTable={newTable} {...actions} />}
      <WordPane
        editor={editor}
        file={file}
        hidden={view !== 'word'}
        onBack={() => setView('start')}
        {...actions}
      />
      {(matrixSeen || view === 'matrix') && <MatrixPane book={sheet} hidden={view !== 'matrix'} onBack={() => setView('start')} onNew={newTable} onOpen={actions.onOpen} />}
      {settingsOpen && <SettingsDialog file={file} />}
    </>
  )
}
