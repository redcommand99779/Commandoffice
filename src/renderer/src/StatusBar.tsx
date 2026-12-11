import { Add16Regular, Subtract16Regular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { MAX_ZOOM, MIN_ZOOM } from './zoom'

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length

type Props = { editor: Editor; pages: number; pitch: number; zoom: number; onZoom: (zoom: number) => void }

export default function StatusBar({ editor, pages, pitch, zoom, onZoom }: Props) {
  const { words, characters, selected, current } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { doc, selection } = editor.state
      const text = doc.textBetween(0, doc.content.size, '\n', ' ')
      // Die Seite ergibt sich aus der Höhe der Schreibmarke über dem Dokumentanfang
      let current = 1
      try {
        const top = editor.view.coordsAtPos(selection.head).top - editor.view.dom.getBoundingClientRect().top
        current = Math.floor(top / (pitch * (zoom / 100))) + 1
      } catch {
        // Das Fenster ist gerade nicht sichtbar
      }
      return {
        current,
        words: countWords(text),
        characters: text.replace(/\n/g, '').length,
        selected: countWords(doc.textBetween(selection.from, selection.to, '\n', ' '))
      }
    }
  })

  return (
    <footer className="statusbar">
      <span>Seite {Math.min(Math.max(current, 1), pages)} von {pages}</span>
      <span>{selected ? `${selected} von ${words} Wörtern` : words === 1 ? '1 Wort' : `${words} Wörter`}</span>
      <span>{characters} Zeichen</span>

      <div className="zoombar">
        <button type="button" title="Verkleinern" aria-label="Verkleinern" onClick={() => onZoom(zoom - 10)}>
          <Subtract16Regular />
        </button>
        <input
          type="range"
          aria-label="Zoom"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={1}
          value={zoom}
          onChange={(e) => onZoom(Number(e.target.value))}
        />
        <button type="button" title="Vergrößern" aria-label="Vergrößern" onClick={() => onZoom(zoom + 10)}>
          <Add16Regular />
        </button>
        <button type="button" className="zoom-label" title="Zoom auf 100 % zurücksetzen" aria-label="Zoom zurücksetzen" onClick={() => onZoom(100)}>
          {zoom} %
        </button>
      </div>
    </footer>
  )
}
