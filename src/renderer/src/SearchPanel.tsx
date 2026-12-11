import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { getSearch, moveSearch, replaceAll, replaceCurrent, setSearch } from './search'

export default function SearchPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [term, setTerm] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { count, index } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const search = getSearch(editor.state)
      return { count: search.matches.length, index: search.index }
    }
  })

  const showCurrent = () =>
    requestAnimationFrame(() => editor.view.dom.querySelector('.search-current')?.scrollIntoView({ block: 'center' }))

  const run = (action: () => void) => {
    action()
    showCurrent()
  }

  useEffect(() => {
    run(() => setSearch(editor, term, matchCase))
  }, [term, matchCase])

  // Beim Schließen verschwinden die Hervorhebungen
  useEffect(() => {
    input.current?.focus()
    return () => {
      if (!editor.isDestroyed) setSearch(editor, '', false)
    }
  }, [])

  function close() {
    const match = getSearch(editor.state).matches[index]
    onClose()
    if (match) editor.chain().focus().setTextSelection(match).run()
    else editor.commands.focus()
  }

  return (
    <div
      className="panel"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <input
        ref={input}
        id="search-term"
        placeholder="Suchen"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') run(() => moveSearch(editor, e.shiftKey ? -1 : 1))
        }}
      />
      <span className="count">{term ? (count ? `${index + 1} von ${count}` : 'Keine Treffer') : ''}</span>
      <button title="Vorheriger (Umschalt+Enter)" disabled={!count} onClick={() => run(() => moveSearch(editor, -1))}>
        ↑
      </button>
      <button title="Nächster (Enter)" disabled={!count} onClick={() => run(() => moveSearch(editor, 1))}>
        ↓
      </button>
      <input
        id="search-replacement"
        placeholder="Ersetzen durch"
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
      />
      <button disabled={!count} onClick={() => run(() => replaceCurrent(editor, replacement))}>
        Ersetzen
      </button>
      <button disabled={!count} onClick={() => replaceAll(editor, replacement)}>
        Alle ersetzen
      </button>
      <label>
        <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
        Groß-/Kleinschreibung
      </label>
      <button className="close" title="Schließen (Esc)" onClick={close}>
        ✕
      </button>
    </div>
  )
}
