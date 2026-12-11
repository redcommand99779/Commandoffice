import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useRef } from 'react'
import { deleteFootnote, findFootnote, maxFootnoteLength, setFootnoteText } from './footnotes'

/** Text einer Fußnote bearbeiten. Die Leiste zeigt die Fußnote mit der gegebenen Kennung. */
export default function FootnotePanel({ editor, id, onClose }: { editor: Editor; id: string; onClose: () => void }) {
  const note = useEditorState({ editor, selector: ({ editor }) => findFootnote(editor, id) ?? null })
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [id])
  // Wurde die Fußnote im Text gelöscht, gibt es nichts mehr zu bearbeiten
  useEffect(() => {
    if (!note) onClose()
  }, [note, onClose])

  function close() {
    onClose()
    editor.commands.focus()
  }

  if (!note) return null
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <label htmlFor="footnote-text">Fußnote {note.number}</label>
      <input
        id="footnote-text"
        ref={input}
        className="wide"
        aria-label="Text der Fußnote"
        placeholder="Text der Fußnote"
        maxLength={maxFootnoteLength}
        value={note.text}
        onChange={(e) => setFootnoteText(editor, id, e.target.value)}
      />
      <button
        type="button"
        onClick={() => {
          deleteFootnote(editor, id)
          editor.commands.focus()
        }}
      >
        Fußnote löschen
      </button>
      <span className="count">Fußnoten stehen gesammelt am Ende des Dokuments.</span>
      <button type="button" className="close" title="Schließen (Esc)" onClick={close}>
        ✕
      </button>
    </form>
  )
}
