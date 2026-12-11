import {
  CalendarLtr20Regular,
  CheckboxChecked20Regular,
  DocumentLock32Regular,
  DocumentOnePage32Regular,
  List20Regular,
  Options20Regular,
  Ruler20Regular,
  TextboxRegular,
  TextBulletListSquare20Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import { NodeSelection } from '@tiptap/pm/state'
import { useState } from 'react'
import { controlKinds, insertControl, lockOf, setLock, type ControlKind, type Lock } from './controls'
import { Menu, MenuItem } from './Menu'
import { normalizePage, type PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

type Props = {
  editor: Editor
  page: PageSettings
  onCreate: (content: object, page: PageSettings) => Promise<boolean>
  design: boolean
  onDesign: (on: boolean) => void
}

type Template = { name: string; content: JSONContent; page: unknown }
const TEMPLATES = 'templates'

function templates(): Template[] {
  try {
    const list = JSON.parse(localStorage.getItem(TEMPLATES) ?? '[]')
    return Array.isArray(list) ? list.filter((t) => typeof t?.name === 'string' && t.content) : []
  } catch {
    return []
  }
}

const icons: Record<ControlKind, React.ReactNode> = {
  text: <TextboxRegular />,
  check: <CheckboxChecked20Regular />,
  dropdown: <List20Regular />,
  combo: <TextBulletListSquare20Regular />,
  date: <CalendarLtr20Regular />
}

const locks: Record<Lock, string> = { none: 'Keine Einschränkung', forms: 'Nur Formulare ausfüllen', readonly: 'Schreibgeschützt' }

export default function DevRibbon({ editor, page, onCreate, design, onDesign }: Props) {
  const { lock, selected } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { selection } = editor.state
      const node = selection instanceof NodeSelection && selection.node.type.name === 'control' ? selection.node : null
      return { lock: lockOf(editor.state.doc.attrs.locked), selected: node ? { pos: selection.from, attrs: node.attrs as { kind: ControlKind; title: string; options: string } } : null }
    }
  })
  const [saved, setSaved] = useState(templates)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')

  const store = (list: Template[]) => {
    try {
      localStorage.setItem(TEMPLATES, JSON.stringify(list))
      setSaved(list)
    } catch {
      setMessage('Die Vorlage ist zu groß (Bilder verkleinern)')
    }
  }
  const change = (attrs: Record<string, string>) => {
    if (!selected) return
    editor.view.dispatch(editor.state.tr.setNodeMarkup(selected.pos, undefined, { ...editor.state.doc.nodeAt(selected.pos)!.attrs, ...attrs }))
    editor.commands.setNodeSelection(selected.pos)
  }

  return (
    <div className="ribbon">
      <Group label="Steuerelemente">
        <Rows>
          {(['text', 'check', 'date'] as ControlKind[]).map((kind) => (
            <Button key={kind} title={`${controlKinds[kind]} einfügen`} icon={icons[kind]} label={controlKinds[kind]} disabled={lock !== 'none'} onClick={() => insertControl(editor, kind)} />
          ))}
        </Rows>
        <Rows>
          {(['dropdown', 'combo'] as ControlKind[]).map((kind) => (
            <Button key={kind} title={`${controlKinds[kind]} einfügen`} icon={icons[kind]} label={controlKinds[kind]} disabled={lock !== 'none'} onClick={() => insertControl(editor, kind)} />
          ))}
          <Button title="Entwurfsmodus: Steuerelemente umrahmen" icon={<Ruler20Regular />} label="Entwurfsmodus" active={design} onClick={() => onDesign(!design)} />
        </Rows>
        <Menu trigger={(open, toggle) => <Button title="Eigenschaften des ausgewählten Steuerelements" big icon={<Options20Regular />} label="Eigenschaften ▾" disabled={!selected} active={open} onClick={toggle} />}>
          {() =>
            selected && (
              <div className="control-props">
                <label>
                  Titel
                  <input aria-label="Titel des Steuerelements" defaultValue={selected.attrs.title} maxLength={80} onBlur={(e) => change({ title: e.target.value })} />
                </label>
                {(selected.attrs.kind === 'dropdown' || selected.attrs.kind === 'combo') && (
                  <label>
                    Einträge (mit ; getrennt)
                    <input aria-label="Einträge der Liste" defaultValue={selected.attrs.options} maxLength={1000} onBlur={(e) => change({ options: e.target.value })} />
                  </label>
                )}
              </div>
            )
          }
        </Menu>
      </Group>

      <Group label="Schützen">
        <Menu trigger={(open, toggle) => <Button title="Bearbeitung einschränken" big icon={<DocumentLock32Regular />} label="Einschränken ▾" active={open || lock !== 'none'} onClick={toggle} />}>
          {(close) => (Object.keys(locks) as Lock[]).map((key) => <MenuItem key={key} label={locks[key]} checked={lock === key} onClick={() => (close(), setLock(editor, key))} />)}
        </Menu>
      </Group>

      <Group label="Vorlagen">
        <Menu trigger={(open, toggle) => <Button title="Dokumentvorlagen" big icon={<DocumentOnePage32Regular />} label="Dokumentvorlage ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <form
                className="menu-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  const title = name.trim()
                  if (!title) return
                  store([...saved.filter((t) => t.name !== title), { name: title, content: editor.getJSON() as JSONContent, page }])
                  setName('')
                  close()
                }}
              >
                <input aria-label="Name der Vorlage" placeholder="Als Vorlage speichern" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
                <button type="submit" disabled={!name.trim()}>
                  OK
                </button>
              </form>
              <div className="menu-separator" />
              {saved.length === 0 && <div className="menu-hint">Noch keine Vorlagen</div>}
              {saved.map((t) => (
                <MenuItem key={t.name} label={`Neu aus „${t.name}“`} onClick={() => (close(), void onCreate(t.content, normalizePage(t.page)))} />
              ))}
              {saved.length > 0 && <div className="menu-separator" />}
              {saved.map((t) => (
                <MenuItem key={`x-${t.name}`} label={`„${t.name}“ löschen`} onClick={() => (close(), store(saved.filter((o) => o.name !== t.name)))} />
              ))}
            </>
          )}
        </Menu>
        {message && <div className="mail-message">{message}</div>}
      </Group>
    </div>
  )
}
