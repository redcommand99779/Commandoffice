import {
  CommentAddRegular,
  DataPieRegular,
  DocumentHeaderRegular,
  DocumentPageNumberRegular,
  DocumentRegular,
  EmojiRegular,
  MathFormulaRegular,
  PuzzlePieceRegular,
  SignatureRegular,
  TextEffectsRegular,
  TextCaseUppercaseRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useState, type ReactNode } from 'react'
import {
  blocks,
  chartData,
  chartKinds,
  chartSvg,
  covers,
  equations,
  insertChart,
  insertCover,
  insertEquation,
  insertPictogram,
  insertSignature,
  mathSigns,
  pictograms,
  pictogramSvg,
  saveBlocks,
  selectionBlock,
  type ChartKind
} from './inserts'
import { insertText } from './insertables'
import { Menu, MenuItem } from './Menu'
import { aligns, alignNames, type PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

type Props = { editor: Editor; page: PageSettings; onChange: (page: PageSettings) => void; onPageParts: () => void; onComment: () => void }

const menu = (title: string, label: string, icon: ReactNode, items: (close: () => void) => ReactNode, active = false, big = true) => (
  <Menu trigger={(open, toggle) => <Button title={title} big={big} icon={icon} label={`${label} ▾`} active={open || active} onClick={toggle} />}>{items}</Menu>
)

export function CoverMenu({ editor }: { editor: Editor }) {
  return menu(
    'Deckblatt einfügen',
    'Deckblatt',
    <DocumentRegular />,
    (close) => Object.keys(covers).map((name) => <MenuItem key={name} label={name} onClick={() => (close(), insertCover(editor, name))} />),
    false,
    false
  )
}

export default function InsertExtras({ editor, page, onChange, onPageParts, onComment }: Props) {
  const { dropCap, selected } = useEditorState({
    editor,
    selector: ({ editor }) => ({ dropCap: !!editor.getAttributes('paragraph').dropCap, selected: !editor.state.selection.empty })
  })
  const [chart, setChart] = useState(false)
  const [saved, setSaved] = useState(blocks)
  const [name, setName] = useState('')
  const keep = (list: typeof saved) => (setSaved(list), saveBlocks(list))

  return (
    <>
      <Group label="Illustrationen">
        <Rows>
          {menu('Piktogramm einfügen', 'Piktogramme', <EmojiRegular />, (close) => (
            <div className="icon-grid">
              {Object.entries(pictograms).map(([key, path]) => (
                <button key={key} type="button" title={key} aria-label={`Piktogramm ${key}`} onClick={() => (close(), insertPictogram(editor, key))}>
                  <img alt="" src={`data:image/svg+xml;utf8,${encodeURIComponent(pictogramSvg(path))}`} />
                </button>
              ))}
            </div>
          ), false, false)}
          <Button title="Diagramm einfügen" icon={<DataPieRegular />} label="Diagramm" onClick={() => setChart(true)} />
        </Rows>
      </Group>

      <Group label="Kommentare">
        <Button title="Neuer Kommentar" big icon={<CommentAddRegular />} label="Kommentar" onClick={onComment} />
      </Group>

      <Group label="Kopf- und Fußzeile">
        <Rows>
          <Button title="Kopfzeile bearbeiten" icon={<DocumentHeaderRegular />} label="Kopfzeile" onClick={onPageParts} />
          <Button title="Fußzeile bearbeiten" icon={<DocumentHeaderRegular />} label="Fußzeile" onClick={onPageParts} />
          {menu(
            'Seitenzahl einfügen',
            'Seitenzahl',
            <DocumentPageNumberRegular />,
            (close) => (
              <>
                <MenuItem label="Keine" checked={page.numbers === 'none'} onClick={() => (close(), onChange({ ...page, numbers: 'none' }))} />
                {aligns.map((a) => (
                  <MenuItem key={a} label={`Unten ${alignNames[a].toLowerCase()}`} checked={page.numbers === a} onClick={() => (close(), onChange({ ...page, numbers: a }))} />
                ))}
                <MenuItem label="Mit Gesamtzahl (Seite 1 von 3)" checked={page.ofTotal} onClick={() => (close(), onChange({ ...page, ofTotal: !page.ofTotal }))} />
              </>
            ),
            page.numbers !== 'none',
            false
          )}
        </Rows>
      </Group>

      <Group label="Textbausteine">
        {menu('Schnellbausteine', 'Schnellbausteine', <PuzzlePieceRegular />, (close) => (
          <>
            <form
              className="menu-form"
              onSubmit={(e) => {
                e.preventDefault()
                const title = name.trim()
                if (!title || !selected) return
                keep([...saved.filter((b) => b.name !== title), { name: title, content: selectionBlock(editor) }])
                setName('')
              }}
            >
              <input aria-label="Name des Bausteins" placeholder="Auswahl speichern als" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              <button type="submit" disabled={!name.trim() || !selected}>
                OK
              </button>
            </form>
            {saved.length === 0 && <div className="menu-hint">Text markieren und speichern</div>}
            {saved.map((b) => (
              <MenuItem key={b.name} label={b.name} onClick={() => (close(), editor.chain().focus().insertContent(b.content).run())} />
            ))}
            {saved.length > 0 && <div className="menu-separator" />}
            {saved.map((b) => (
              <MenuItem key={`x-${b.name}`} label={`„${b.name}“ löschen`} onClick={() => keep(saved.filter((o) => o.name !== b.name))} />
            ))}
          </>
        ))}
        <Rows>
          <Button
            title="WordArt: Schmuckschrift für den Absatz"
            icon={<TextEffectsRegular />}
            label="WordArt"
            active={editor.isActive('paragraph', { styleName: 'wordart' })}
            onClick={() => editor.chain().focus().setBlockFormat({ styleName: editor.isActive('paragraph', { styleName: 'wordart' }) ? null : 'wordart' }).run()}
          />
          <Button title="Initiale: großer erster Buchstabe" icon={<TextCaseUppercaseRegular />} label="Initiale" active={dropCap} onClick={() => editor.chain().focus().setBlockFormat({ dropCap: !dropCap }).run()} />
          <Button title="Signaturzeile einfügen" icon={<SignatureRegular />} label="Signaturzeile" onClick={() => insertSignature(editor, '')} />
        </Rows>
        {menu('Formel einfügen', 'Formel', <MathFormulaRegular />, (close) => (
          <>
            {equations.map(([title, text]) => (
              <MenuItem key={title} label={`${title}:  ${text}`} onClick={() => (close(), insertEquation(editor, text))} />
            ))}
            <div className="menu-separator" />
            <div className="symbol-grid">
              {mathSigns.map((sign) => (
                <button key={sign} type="button" aria-label={`Zeichen ${sign}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insertText(editor, sign)}>
                  {sign}
                </button>
              ))}
            </div>
          </>
        ))}
      </Group>

      {chart && <ChartDialog editor={editor} onClose={() => setChart(false)} />}
    </>
  )
}

function ChartDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [kind, setKind] = useState<ChartKind>('bar')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('Januar; 12\nFebruar; 19\nMärz; 8')
  const data = chartData(text)
  return (
    <div className="mail-dialog" role="dialog" aria-label="Diagramm">
      <h3>Diagramm</h3>
      <label>
        Art
        <select value={kind} onChange={(e) => setKind(e.target.value as ChartKind)}>
          {(Object.keys(chartKinds) as ChartKind[]).map((key) => (
            <option key={key} value={key}>
              {chartKinds[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Titel
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Werte (eine Zeile je Wert: Name; Zahl)
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {data.length > 0 && <img className="chart-preview" alt="Vorschau" src={`data:image/svg+xml;utf8,${encodeURIComponent(chartSvg(kind, title, data))}`} />}
      <div className="dialog-actions">
        <span />
        <button type="button" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="primary" disabled={!data.length} onClick={() => (insertChart(editor, kind, title, data), onClose())}>
          Einfügen
        </button>
      </div>
    </div>
  )
}
