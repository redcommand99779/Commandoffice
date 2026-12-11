import { DocumentBulletListRegular, TextFootnoteRegular, TextQuoteRegular, ImageRegular, TagRegular, TextAddRegular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useState, type ReactNode } from 'react'
import { Menu, MenuItem } from './Menu'
import { citeStyles, hasList, insertCaption, insertEndnote, insertList, sources, styleOf, type CiteStyle, type ListKind, type Source } from './refs'
import { Button, Group, Rows } from './ui'

type Props = { editor: Editor; onUpdate: () => void }

/** Eine Zeile Eingabe in einem Menü */
function Ask({ label, onSubmit }: { label: string; onSubmit: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form className="menu-form" onSubmit={(e) => (e.preventDefault(), text.trim() && (onSubmit(text.trim()), setText('')))}>
      <input aria-label={label} placeholder={label} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
      <button type="submit" disabled={!text.trim()}>
        OK
      </button>
    </form>
  )
}

export function AddText({ editor }: { editor: Editor }) {
  return (
    <Menu trigger={(open, toggle) => <Button title="Absatz ins Inhaltsverzeichnis aufnehmen" big icon={<TextAddRegular />} label="Text hinzufügen ▾" active={open} onClick={toggle} />}>
      {(close) => (
        <>
          <MenuItem label="Nicht im Verzeichnis anzeigen" onClick={() => (close(), editor.chain().focus().setParagraph().run())} />
          {([1, 2, 3] as const).map((level) => (
            <MenuItem key={level} label={`Ebene ${level}`} onClick={() => (close(), editor.chain().focus().setHeading({ level }).run())} />
          ))}
        </>
      )}
    </Menu>
  )
}

export default function ReferenceExtras({ editor, onUpdate }: Props) {
  const { list, style } = useEditorState({ editor, selector: ({ editor }) => ({ list: sources(editor.state.doc.attrs.sources), style: styleOf(editor.state.doc.attrs.citeStyle) }) })
  const [managing, setManaging] = useState(false)

  const setAttr = (name: 'sources' | 'citeStyle', value: unknown) => {
    editor.view.dispatch(editor.state.tr.setDocAttribute(name, value))
    onUpdate()
  }
  const addList = (kind: ListKind) => {
    if (!hasList(editor, kind)) insertList(editor, kind)
    onUpdate()
  }
  const cite = (source: Source) => {
    editor.chain().focus().insertContent({ type: 'citation', attrs: { source: source.id, label: '' } }).run()
    onUpdate()
  }
  const menu = (title: string, label: string, icon: ReactNode, children: (close: () => void) => ReactNode) => (
    <Menu trigger={(open, toggle) => <Button title={title} big icon={icon} label={`${label} ▾`} active={open} onClick={toggle} />}>{children}</Menu>
  )

  return (
    <>
      <Group label="Endnoten">
        {menu('Endnote einfügen', 'Endnote', <TextFootnoteRegular />, (close) => (
          <Ask label="Text der Endnote" onSubmit={(text) => (close(), insertEndnote(editor, text), onUpdate())} />
        ))}
      </Group>

      <Group label="Zitate und Literaturverzeichnis">
        {menu('Zitat einfügen', 'Zitat einfügen', <TextQuoteRegular />, (close) => (
          <>
            {list.length === 0 && <div className="menu-hint">Erst unter „Quellen verwalten“ eine Quelle anlegen</div>}
            {list.map((s) => (
              <MenuItem key={s.id} label={[s.author || s.title, s.year].filter(Boolean).join(', ')} onClick={() => (close(), cite(s))} />
            ))}
          </>
        ))}
        <Rows>
          <Button title="Quellen verwalten" label="Quellen verwalten" onClick={() => setManaging(true)} />
          <label className="field narrow">
            Stil
            <select aria-label="Zitierstil" value={style} onChange={(e) => setAttr('citeStyle', e.target.value)}>
              {(Object.keys(citeStyles) as CiteStyle[]).map((key) => (
                <option key={key} value={key}>
                  {citeStyles[key]}
                </option>
              ))}
            </select>
          </label>
          <Button title="Literaturverzeichnis einfügen" label="Literaturverzeichnis" onClick={() => addList('sources')} />
        </Rows>
      </Group>

      <Group label="Beschriftungen">
        {menu('Beschriftung einfügen', 'Beschriftung', <ImageRegular />, (close) => (
          <>
            <div className="menu-hint">Abbildung</div>
            <Ask label="Text zur Abbildung" onSubmit={(text) => (close(), insertCaption(editor, 'Abbildung', text), onUpdate())} />
            <div className="menu-hint">Tabelle</div>
            <Ask label="Text zur Tabelle" onSubmit={(text) => (close(), insertCaption(editor, 'Tabelle', text), onUpdate())} />
          </>
        ))}
        <Rows>
          <Button title="Abbildungsverzeichnis einfügen" icon={<DocumentBulletListRegular />} label="Abbildungsverzeichnis" onClick={() => addList('figures')} />
          <Button title="Tabellenverzeichnis einfügen" icon={<DocumentBulletListRegular />} label="Tabellenverzeichnis" onClick={() => addList('tables')} />
        </Rows>
      </Group>

      <Group label="Index">
        {menu('Eintrag für den Index markieren', 'Eintrag markieren', <TagRegular />, (close) => (
          <Ask
            label="Stichwort"
            onSubmit={(term) => {
              close()
              editor.chain().focus().insertContentAt(editor.state.selection.to, { type: 'indexMark', attrs: { term } }).run()
              onUpdate()
            }}
          />
        ))}
        <Button title="Index einfügen" big icon={<DocumentBulletListRegular />} label="Index einfügen" onClick={() => addList('index')} />
      </Group>

      {managing && <SourceDialog list={list} onSave={(next) => setAttr('sources', next.length ? next : null)} onClose={() => setManaging(false)} />}
    </>
  )
}

const fields: [keyof Omit<Source, 'id'>, string][] = [['author', 'Autor (Nachname, Vorname)'], ['title', 'Titel'], ['year', 'Jahr'], ['publisher', 'Verlag oder Adresse']]
const blank = (): Source => ({ id: crypto.randomUUID(), author: '', title: '', year: '', publisher: '' })

function SourceDialog({ list, onSave, onClose }: { list: Source[]; onSave: (list: Source[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState(list.length ? list : [blank()])
  return (
    <div className="mail-dialog" role="dialog" aria-label="Quellen verwalten">
      <h3>Quellen</h3>
      <div className="recipient-table">
        <table>
          <thead>
            <tr>
              {fields.map(([key, name]) => (
                <th key={key}>{name}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {fields.map(([key, name]) => (
                  <td key={key}>
                    <input aria-label={name} value={row[key]} maxLength={200} onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, [key]: e.target.value } : r)))} />
                  </td>
                ))}
                <td>
                  <button type="button" title="Quelle entfernen" onClick={() => setRows(rows.filter((r) => r.id !== row.id))}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dialog-actions">
        <button type="button" onClick={() => setRows([...rows, blank()])}>
          Neue Quelle
        </button>
        <span />
        <button type="button" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="primary" onClick={() => (onSave(rows.filter((r) => r.author.trim() || r.title.trim())), onClose())}>
          Übernehmen
        </button>
      </div>
    </div>
  )
}
