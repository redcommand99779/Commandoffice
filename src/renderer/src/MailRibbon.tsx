import {
  ArrowLeft20Regular,
  ArrowNext20Regular,
  ArrowPrevious20Regular,
  ArrowRight20Regular,
  CheckmarkCircle20Regular,
  ContactCard24Regular,
  DocumentArrowRightRegular,
  DocumentBulletListRegular,
  Eye24Regular,
  Mail32Regular,
  PeopleEdit32Regular,
  PeopleList32Regular,
  Search20Regular,
  Tag32Regular,
  TextFieldRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import { useRef, useState } from 'react'
import { ADDRESS, fieldLabel, GREETING, mergeData, mergedDocument, parseCsv, previewRecord, showRecord, standardColumns, type MergeData } from './merge'
import { Menu, MenuItem } from './Menu'
import { defaultPage, type PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

type Props = {
  editor: Editor
  page: PageSettings
  /** Öffnet ein neues, noch nicht gespeichertes Dokument mit diesem Inhalt */
  onCreate: (content: object, page: PageSettings) => Promise<boolean>
  onPrint: () => void
  highlight: boolean
  onHighlight: (on: boolean) => void
}

export default function MailRibbon({ editor, page, onCreate, onPrint, highlight, onHighlight }: Props) {
  const { raw, index } = useEditorState({ editor, selector: ({ editor }) => ({ raw: editor.state.doc.attrs.merge as unknown, index: previewRecord(editor) }) })
  const data = mergeData(raw)
  const [dialog, setDialog] = useState<'list' | 'envelope' | 'label' | null>(null)
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const count = data?.rows.length ?? 0

  const setData = (next: MergeData | null) => editor.view.dispatch(editor.state.tr.setDocAttribute('merge', next))
  const insert = (field: string) => editor.chain().focus().insertContent({ type: 'mergeField', attrs: { field } }).run()
  const go = (to: number) => showRecord(editor, Math.min(count - 1, Math.max(0, to)))

  const load = async (chosen: File | undefined) => {
    if (!chosen) return
    // Excel speichert CSV-Dateien oft in der Windows-Zeichentabelle statt in UTF-8
    const bytes = await chosen.arrayBuffer()
    let text = new TextDecoder('utf-8').decode(bytes)
    if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(bytes)
    const next = parseCsv(text)
    if (next) setData(next), setMessage(`${next.rows.length} Empfänger geladen`)
    else setMessage('Die Datei enthält keine lesbare Liste')
  }

  const check = () => {
    if (!data) return
    const missing = new Set<string>()
    let empty = 0
    editor.state.doc.descendants((node) => {
      if (node.type.name !== 'mergeField') return
      const field = node.attrs.field as string
      if (field === ADDRESS || field === GREETING) return
      const column = data.columns.findIndex((c) => c.toLowerCase() === field.toLowerCase())
      if (column < 0) missing.add(field)
      else empty += data.rows.filter((row) => !row[column].trim()).length
    })
    setMessage(missing.size ? `Spalte fehlt: ${[...missing].join(', ')}` : empty ? `${empty} leere Werte in verwendeten Feldern` : 'Keine Fehler gefunden')
  }

  const find = () => {
    const needle = search.trim().toLowerCase()
    if (!data || !needle) return
    const from = (index ?? -1) + 1
    const found = [...data.rows.keys()].map((i) => (i + from) % count).find((i) => data.rows[i].some((c) => c.toLowerCase().includes(needle)))
    if (found === undefined) setMessage('Niemand gefunden')
    else go(found)
  }

  const finish = async (print: boolean) => {
    if (!data || !count) return
    const content = mergedDocument(editor.getJSON() as JSONContent, data)
    if ((await onCreate(content, page)) && print) onPrint()
  }

  const none = !data || count === 0

  return (
    <div className="ribbon">
      <Group label="Erstellen">
        <Button title="Umschlag erstellen" big icon={<Mail32Regular />} label="Umschläge" onClick={() => setDialog('envelope')} />
        <Button title="Etiketten erstellen" big icon={<Tag32Regular />} label="Etiketten" onClick={() => setDialog('label')} />
      </Group>

      <Group label="Seriendruck starten">
        <Menu trigger={(open, toggle) => <Button title="Empfänger auswählen" big icon={<PeopleList32Regular />} label="Empfänger auswählen ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <MenuItem label="Neue Liste eingeben" onClick={() => (close(), data || setData({ columns: standardColumns, rows: [standardColumns.map(() => '')] }), setDialog('list'))} />
              <MenuItem label="Liste aus Datei laden (CSV)" onClick={() => (close(), file.current?.click())} />
              <MenuItem label="Liste entfernen" disabled={!data} onClick={() => (close(), showRecord(editor, null), setData(null))} />
            </>
          )}
        </Menu>
        <input ref={file} type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => (void load(e.target.files?.[0]), (e.target.value = ''))} />
        <Button title="Empfängerliste bearbeiten" big icon={<PeopleEdit32Regular />} label="Liste bearbeiten" disabled={!data} onClick={() => setDialog('list')} />
      </Group>

      <Group label="Schreib- und Einfügefelder">
        <Button title="Seriendruckfelder farbig hervorheben" big icon={<TextFieldRegular />} label="Felder hervorheben" active={highlight} onClick={() => onHighlight(!highlight)} />
        <Rows>
          <Button title="Adressblock einfügen" icon={<ContactCard24Regular />} label="Adressblock" disabled={!data} onClick={() => insert(ADDRESS)} />
          <Button title="Grußzeile einfügen" icon={<ContactCard24Regular />} label="Grußzeile" disabled={!data} onClick={() => insert(GREETING)} />
          <Menu trigger={(open, toggle) => <Button title="Seriendruckfeld einfügen" icon={<DocumentBulletListRegular />} label="Feld einfügen ▾" disabled={!data} active={open} onClick={toggle} />}>
            {(close) => data?.columns.map((column) => <MenuItem key={column} label={fieldLabel(column)} onClick={() => (close(), insert(column))} />)}
          </Menu>
        </Rows>
      </Group>

      <Group label="Vorschau Ergebnisse">
        <Button title="Vorschau: Werte statt Feldnamen zeigen" big icon={<Eye24Regular />} label="Vorschau" active={index !== null} disabled={none} onClick={() => showRecord(editor, index === null ? 0 : null)} />
        <Rows>
          <div className="record-nav">
            <Button title="Erster Empfänger" icon={<ArrowPrevious20Regular />} disabled={index === null} onClick={() => go(0)} />
            <Button title="Vorheriger Empfänger" icon={<ArrowLeft20Regular />} disabled={index === null} onClick={() => go((index ?? 0) - 1)} />
            <span>{index === null ? '–' : `${index + 1}/${count}`}</span>
            <Button title="Nächster Empfänger" icon={<ArrowRight20Regular />} disabled={index === null} onClick={() => go((index ?? 0) + 1)} />
            <Button title="Letzter Empfänger" icon={<ArrowNext20Regular />} disabled={index === null} onClick={() => go(count - 1)} />
          </div>
          <form className="record-search" onSubmit={(e) => (e.preventDefault(), find())}>
            <input aria-label="Empfänger suchen" placeholder="Empfänger suchen" value={search} disabled={none} onChange={(e) => setSearch(e.target.value)} />
            <Button title="Suchen" icon={<Search20Regular />} disabled={none} onClick={find} />
          </form>
          <Button title="Auf Fehler überprüfen" icon={<CheckmarkCircle20Regular />} label="Fehler prüfen" disabled={none} onClick={check} />
        </Rows>
      </Group>

      <Group label="Fertig stellen">
        <Menu trigger={(open, toggle) => <Button title="Fertig stellen und zusammenführen" big icon={<DocumentArrowRightRegular />} label="Zusammenführen ▾" disabled={none} active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <MenuItem label="Als neues Dokument bearbeiten" onClick={() => (close(), void finish(false))} />
              <MenuItem label="Alle drucken" onClick={() => (close(), void finish(true))} />
            </>
          )}
        </Menu>
        {message && <div className="mail-message">{message}</div>}
      </Group>

      {dialog === 'list' && data && <RecipientDialog data={data} onSave={setData} onClose={() => setDialog(null)} />}
      {(dialog === 'envelope' || dialog === 'label') && <PrintItemDialog kind={dialog} page={page} onCreate={onCreate} onClose={() => setDialog(null)} />}
    </div>
  )
}

function RecipientDialog({ data, onSave, onClose }: { data: MergeData; onSave: (data: MergeData) => void; onClose: () => void }) {
  const [rows, setRows] = useState(data.rows.length ? data.rows : [data.columns.map(() => '')])
  const change = (r: number, c: number, value: string) => setRows(rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)))

  return (
    <div className="mail-dialog" role="dialog" aria-label="Empfängerliste">
      <h3>Empfängerliste</h3>
      <div className="recipient-table">
        <table>
          <thead>
            <tr>
              {data.columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <input aria-label={`${data.columns[c]} ${r + 1}`} value={cell} maxLength={300} onChange={(e) => change(r, c, e.target.value)} />
                  </td>
                ))}
                <td>
                  <button type="button" title="Zeile entfernen" onClick={() => setRows(rows.filter((_, i) => i !== r))}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dialog-actions">
        <button type="button" onClick={() => setRows([...rows, data.columns.map(() => '')])}>
          Neuer Empfänger
        </button>
        <span />
        <button type="button" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="primary" onClick={() => (onSave({ columns: data.columns, rows: rows.filter((row) => row.some((c) => c.trim())) }), onClose())}>
          Übernehmen
        </button>
      </div>
    </div>
  )
}

const labelFormats = { '3x8': { name: '3 × 8 (24 Stück)', columns: 3, rows: 8 }, '3x7': { name: '3 × 7 (21 Stück)', columns: 3, rows: 7 }, '2x7': { name: '2 × 7 (14 Stück)', columns: 2, rows: 7 } } as const

const paragraphs = (text: string, attrs: Record<string, unknown> = {}): JSONContent[] =>
  text.split('\n').map((line) => ({ type: 'paragraph', attrs: { spaceAfter: 0, ...attrs }, content: line ? [{ type: 'text', text: line }] : [] }))

function PrintItemDialog({ kind, page, onCreate, onClose }: { kind: 'envelope' | 'label'; page: PageSettings; onCreate: Props['onCreate']; onClose: () => void }) {
  const [text, setText] = useState('')
  const [sender, setSender] = useState(() => localStorage.getItem('mail.sender') ?? '')
  const [format, setFormat] = useState<keyof typeof labelFormats>('3x8')

  const create = async () => {
    let content: JSONContent[]
    let next: PageSettings
    if (kind === 'envelope') {
      localStorage.setItem('mail.sender', sender)
      content = [...paragraphs(sender), ...paragraphs('\n\n'), ...paragraphs(text, { indent: 11 })]
      next = { ...defaultPage, design: page.design, size: 'DL', landscape: true, margins: 'narrow' }
    } else {
      const { columns, rows } = labelFormats[format]
      const cell = () => ({ type: 'tableCell', content: paragraphs(text) })
      content = [{ type: 'table', content: Array.from({ length: rows }, () => ({ type: 'tableRow', content: Array.from({ length: columns }, cell) })) }, { type: 'paragraph' }]
      next = { ...defaultPage, design: page.design, margins: 'narrow' }
    }
    if (await onCreate({ type: 'doc', content }, next)) onClose()
  }

  return (
    <div className="mail-dialog" role="dialog" aria-label={kind === 'envelope' ? 'Umschlag' : 'Etiketten'}>
      <h3>{kind === 'envelope' ? 'Umschlag (DL)' : 'Etiketten'}</h3>
      {kind === 'envelope' && (
        <label>
          Absender
          <textarea rows={3} value={sender} onChange={(e) => setSender(e.target.value)} />
        </label>
      )}
      <label>
        {kind === 'envelope' ? 'Empfänger' : 'Text je Etikett'}
        <textarea rows={4} value={text} autoFocus onChange={(e) => setText(e.target.value)} />
      </label>
      {kind === 'label' && (
        <label>
          Aufteilung
          <select value={format} onChange={(e) => setFormat(e.target.value as keyof typeof labelFormats)}>
            {Object.entries(labelFormats).map(([key, f]) => (
              <option key={key} value={key}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="dialog-actions">
        <span />
        <button type="button" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="primary" disabled={!text.trim()} onClick={() => void create()}>
          Neues Dokument
        </button>
      </div>
    </div>
  )
}
