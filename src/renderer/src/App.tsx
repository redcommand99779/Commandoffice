import { useEditor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { extensions } from './editor'
import { getSettings, showSettings, useSettingsOpen } from './settings'
import SettingsDialog from './SettingsDialog'
import StartPage from './StartPage'
import { useDocument } from './useDocument'
import WordView from './WordView'

export type View = 'start' | 'word'

export default function App() {
  const [view, setView] = useState<View>('start')
  // Der Editor lebt hier, damit der Text beim Wechsel zur Startseite erhalten bleibt
  const editor = useEditor({ extensions })
  const file = useDocument(editor)
  const settingsOpen = useSettingsOpen()

  async function showWordAfter(action: Promise<boolean>) {
    if (await action) setView('word')
  }

  const actions = {
    onNew: () => void showWordAfter(file.newDocument()),
    onOpen: (path?: string) => void showWordAfter(file.openDocument(path))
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

    void file.restoreDraft().then((restored) => {
      if (restored || getSettings().start === 'document') setView('word')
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

  // Tastenkürzel. AltGr meldet sich als Strg+Alt und darf nichts auslösen.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return
      const ctrl = event.ctrlKey && !event.altKey && !event.shiftKey
      const key = event.key.toLowerCase()

      if (event.key === 'F12' && view === 'word') void file.saveDocument(true)
      else if (ctrl && key === 's' && view === 'word') void file.saveDocument()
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
      {view === 'start' && <StartPage onWord={() => setView('word')} {...actions} />}
      <WordView
        editor={editor}
        file={file}
        hidden={view !== 'word'}
        onBack={() => setView('start')}
        {...actions}
      />
      {settingsOpen && <SettingsDialog file={file} />}
    </>
  )
}
