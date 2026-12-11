import {
  AccessibilityCheckmarkRegular,
  CheckmarkRegular,
  DismissRegular,
  DocumentSplitHintRegular,
  EditRegular,
  EyeOffRegular,
  GlobeRegular,
  LockClosedRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import { useState } from 'react'
import { accessibilityIssues, type Issue } from './accessibility'
import { changeAt, changes, compareDocuments, gotoChange, resolveChanges, setTracking, tracking } from './changes'
import { lockOf, setLock, type Lock } from './controls'
import { Menu, MenuItem } from './Menu'
import type { PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

export const markups = { all: 'Alle Markups', none: 'Ohne Markup', original: 'Original' } as const
export type Markup = keyof typeof markups

const languages = { 'de-DE': 'Deutsch', 'en-US': 'Englisch (USA)', 'en-GB': 'Englisch (GB)', fr: 'Französisch', 'es-ES': 'Spanisch', 'it-IT': 'Italienisch' } as const
const locks: Record<Lock, string> = { none: 'Keine Einschränkung', forms: 'Nur Formulare ausfüllen', readonly: 'Schreibgeschützt' }

export type ReviewExtrasProps = {
  editor: Editor
  page: PageSettings
  markup: Markup
  onMarkup: (markup: Markup) => void
  hideInk: boolean
  onHideInk: (hide: boolean) => void
  onCreate: (content: object, page: PageSettings) => Promise<boolean>
}

export default function ReviewExtras({ editor, page, markup, onMarkup, hideInk, onHideInk, onCreate }: ReviewExtrasProps) {
  const { on, total, here, lock } = useEditorState({
    editor,
    selector: ({ editor }) => ({ on: tracking(editor), total: changes(editor.state.doc).length, here: !!changeAt(editor), lock: lockOf(editor.state.doc.attrs.locked) })
  })
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [language, setLanguage] = useState(() => localStorage.getItem('spell.language') ?? 'de-DE')

  const choose = (code: string) => {
    setLanguage(code)
    localStorage.setItem('spell.language', code)
    void window.api.setSpellLanguage(code)
  }
  const compare = async () => {
    const path = await window.api.pickFile()
    if (!path) return
    try {
      const original = await window.api.readFile(path)
      await onCreate(compareDocuments(original.content as JSONContent, editor.getJSON() as JSONContent), page)
    } catch {
      await window.api.showError('Die Datei konnte nicht verglichen werden.')
    }
  }

  return (
    <>
      <Group label="Barrierefreiheit">
        <Button title="Barrierefreiheit überprüfen" big icon={<AccessibilityCheckmarkRegular />} label="Überprüfen" onClick={() => setIssues(accessibilityIssues(editor))} />
      </Group>

      <Group label="Sprache">
        <Menu trigger={(open, toggle) => <Button title="Sprache der Rechtschreibprüfung" big icon={<GlobeRegular />} label="Sprache ▾" active={open} onClick={toggle} />}>
          {(close) => Object.entries(languages).map(([code, name]) => <MenuItem key={code} label={name} checked={language === code} onClick={() => (close(), choose(code))} />)}
        </Menu>
      </Group>

      <Group label="Nachverfolgung">
        <Button title="Änderungen nachverfolgen" big icon={<EditRegular />} label="Nachverfolgen" active={on} disabled={lock !== 'none'} onClick={() => setTracking(editor, !on)} />
        <label className="field narrow">
          Anzeige
          <select aria-label="Markup anzeigen" value={markup} onChange={(e) => onMarkup(e.target.value as Markup)}>
            {Object.entries(markups).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </Group>

      <Group label="Änderungen">
        {([true, false] as const).map((accept) => (
          <Menu
            key={String(accept)}
            trigger={(open, toggle) => (
              <Button
                title={accept ? 'Änderungen annehmen' : 'Änderungen ablehnen'}
                big
                icon={accept ? <CheckmarkRegular /> : <DismissRegular />}
                label={accept ? 'Annehmen ▾' : 'Ablehnen ▾'}
                active={open}
                disabled={!total || lock !== 'none'}
                onClick={toggle}
              />
            )}
          >
            {(close) => (
              <>
                <MenuItem label="Diese Änderung" disabled={!here} onClick={() => (close(), resolveChanges(editor, accept, changeAt(editor)!), gotoChange(editor, 1))} />
                <MenuItem label={`Alle Änderungen (${total})`} onClick={() => (close(), resolveChanges(editor, accept))} />
              </>
            )}
          </Menu>
        ))}
        <Rows>
          <Button title="Vorherige Änderung" label="Vorherige" disabled={!total} onClick={() => gotoChange(editor, -1)} />
          <Button title="Nächste Änderung" label="Nächste" disabled={!total} onClick={() => gotoChange(editor, 1)} />
        </Rows>
      </Group>

      <Group label="Vergleichen">
        <Button title="Mit einer früheren Fassung vergleichen (Datei wählen)" big icon={<DocumentSplitHintRegular />} label="Vergleichen" onClick={() => void compare()} />
      </Group>

      <Group label="Schützen">
        <Menu trigger={(open, toggle) => <Button title="Bearbeitung einschränken" big icon={<LockClosedRegular />} label="Einschränken ▾" active={open || lock !== 'none'} onClick={toggle} />}>
          {(close) => (Object.keys(locks) as Lock[]).map((key) => <MenuItem key={key} label={locks[key]} checked={lock === key} onClick={() => (close(), setLock(editor, key))} />)}
        </Menu>
      </Group>

      <Group label="Freihand">
        <Button title="Freihandzeichnungen ausblenden" big icon={<EyeOffRegular />} label="Ausblenden" active={hideInk} onClick={() => onHideInk(!hideInk)} />
      </Group>

      {issues && (
        <div className="mail-dialog" role="dialog" aria-label="Barrierefreiheit">
          <h3>Barrierefreiheit</h3>
          {issues.length === 0 ? (
            <p>Keine Probleme gefunden.</p>
          ) : (
            <div className="recipient-table issue-list">
              {issues.map((issue, i) => (
                <button key={i} type="button" onClick={() => editor.chain().focus().setTextSelection(issue.pos + 1).scrollIntoView().run()}>
                  {issue.text}
                </button>
              ))}
            </div>
          )}
          <div className="dialog-actions">
            <span />
            <button type="button" onClick={() => setIssues(null)}>
              Schließen
            </button>
          </div>
        </div>
      )}
    </>
  )
}
