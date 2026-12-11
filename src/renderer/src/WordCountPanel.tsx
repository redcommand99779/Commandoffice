import { useEditorState, type Editor } from '@tiptap/react'

type Counts = { words: number; characters: number; noSpaces: number; paragraphs: number }

function count(editor: Editor, from: number, to: number): Counts {
  const text = editor.state.doc.textBetween(from, to, ' ', ' ').trim()
  let paragraphs = 0
  editor.state.doc.nodesBetween(from, to, (node) => {
    if (node.isTextblock && node.content.size > 0) paragraphs++
  })
  return {
    words: text ? text.split(/\s+/).length : 0,
    characters: text.length,
    noSpaces: text.replace(/\s/g, '').length,
    paragraphs
  }
}

/** Wörter zählen: für das ganze Dokument und, wenn etwas markiert ist, für die Auswahl */
export default function WordCountPanel({ editor, pages, onClose }: { editor: Editor; pages: number; onClose: () => void }) {
  const { all, selected } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { from, to, empty } = editor.state.selection
      return {
        all: count(editor, 0, editor.state.doc.content.size),
        selected: empty || editor.state.selection.$from.depth === 0 && from === 0 ? null : count(editor, from, to)
      }
    }
  })

  const rows: [string, keyof Counts | 'pages'][] = [
    ['Seiten', 'pages'],
    ['Wörter', 'words'],
    ['Zeichen (mit Leerzeichen)', 'characters'],
    ['Zeichen (ohne Leerzeichen)', 'noSpaces'],
    ['Absätze', 'paragraphs']
  ]

  return (
    <div className="panel counts" role="region" aria-label="Wörter zählen" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <table>
        <thead>
          <tr>
            <th />
            <th>Dokument</th>
            {selected && <th>Auswahl</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              <td data-count={key}>{key === 'pages' ? pages : all[key]}</td>
              {selected && <td data-selected={key}>{key === 'pages' ? '' : selected[key]}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="close" title="Schließen" onClick={onClose}>
        ✕
      </button>
    </div>
  )
}
