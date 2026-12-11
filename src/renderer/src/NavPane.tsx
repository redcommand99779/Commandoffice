import { useEditorState, type Editor } from '@tiptap/react'
import { useState } from 'react'

type Heading = { level: number; text: string; pos: number }

/** Navigationsbereich: Alle Überschriften des Dokuments. Ein Klick springt dorthin. */
export default function NavPane({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [filter, setFilter] = useState('')
  const headings = useEditorState({
    editor,
    selector: ({ editor }) => {
      const list: Heading[] = []
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading' && node.textContent.trim()) {
          list.push({ level: node.attrs.level as number, text: node.textContent, pos })
        }
      })
      return list
    }
  })

  const shown = headings.filter((h) => h.text.toLowerCase().includes(filter.trim().toLowerCase()))

  function jump(pos: number) {
    editor.chain().focus().setTextSelection(pos + 1).run()
    const dom = editor.view.nodeDOM(pos)
    if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'start' })
  }

  return (
    <aside className="navpane" aria-label="Navigationsbereich">
      <div className="navpane-head">
        <strong>Navigation</strong>
        <button type="button" className="navpane-close" title="Navigationsbereich schließen" aria-label="Navigationsbereich schließen" onClick={onClose}>
          ✕
        </button>
      </div>
      <input
        type="search"
        placeholder="Im Dokument suchen"
        aria-label="Überschriften filtern"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <nav>
        {shown.map((h) => (
          <button key={h.pos} type="button" className={`nav-item level-${h.level}`} onClick={() => jump(h.pos)}>
            {h.text}
          </button>
        ))}
        {headings.length === 0 && <p className="hint">Noch keine Überschriften. Wähle für eine Zeile die Formatvorlage „Überschrift 1“.</p>}
        {headings.length > 0 && shown.length === 0 && <p className="hint">Nichts gefunden.</p>}
      </nav>
    </aside>
  )
}
