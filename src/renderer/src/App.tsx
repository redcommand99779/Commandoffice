import { useEditor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { extensions } from './editor'
import StartPage from './StartPage'
import { useDocument } from './useDocument'
import WordView from './WordView'

export type View = 'start' | 'word'

export default function App() {
  const [view, setView] = useState<View>('start')
  // Der Editor lebt hier, damit der Text beim Wechsel zur Startseite erhalten bleibt
  const editor = useEditor({ extensions })
  const file = useDocument(editor)

  async function showWordAfter(action: Promise<boolean>) {
    if (await action) setView('word')
  }

  const actions = {
    onNew: () => void showWordAfter(file.newDocument()),
    onOpen: (path?: string) => void showWordAfter(file.openDocument(path))
  }

  useEffect(() => {
    void showWordAfter(file.restoreDraft())
  }, [])

  useEffect(() => {
    if (view === 'word') editor.commands.focus()
  }, [view])

  // Tastenkürzel. AltGr meldet sich als Strg+Alt und darf nichts auslösen.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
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
    </>
  )
}
