import type { Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { saveCustomStyle } from './customStyles'

/** Fragt nach einem Namen und speichert die Formatierung an der Schreibmarke als eigene Formatvorlage */
export default function StylePanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])

  function close() {
    onClose()
    editor.commands.focus()
  }

  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        if (saveCustomStyle(editor, name)) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <input
        ref={input}
        className="wide"
        aria-label="Name der Formatvorlage"
        placeholder="Name der neuen Formatvorlage"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" disabled={!name.trim()}>
        Als Formatvorlage speichern
      </button>
      <span className="count">Gespeichert wird die Formatierung an der Schreibmarke: Schrift, Farbe, Abstände, Ausrichtung, Schattierung und Rahmen.</span>
      <button type="button" className="close" title="Schließen (Esc)" onClick={close}>
        ✕
      </button>
    </form>
  )
}
