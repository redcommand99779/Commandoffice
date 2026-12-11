import { DocumentTextRegular, GlobeRegular, ImmersiveReaderRegular, InfoRegular, TextBulletListTreeRegular } from '@fluentui/react-icons'
import type { Editor } from '@tiptap/react'
import { useState } from 'react'
import { Button, Group } from './ui'

/** Ansichten ohne Seitenumbruch; „page“ ist das Drucklayout */
export type ViewKind = 'page' | 'web' | 'draft' | 'outline' | 'reader'

type Info = { title: string; author: string; subject: string; keywords: string }
const fields: [keyof Info, string][] = [
  ['title', 'Titel'],
  ['author', 'Autor'],
  ['subject', 'Thema'],
  ['keywords', 'Stichwörter']
]
const readInfo = (value: unknown): Info => {
  const v = (value ?? {}) as Partial<Info>
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 200) : '')
  return { title: text(v.title), author: text(v.author), subject: text(v.subject), keywords: text(v.keywords) }
}

type Props = { editor: Editor; view: ViewKind; onView: (view: ViewKind) => void; onReader: () => void }

export default function ViewExtras({ editor, view, onView, onReader }: Props) {
  const [info, setInfo] = useState<Info | null>(null)
  const toggle = (kind: ViewKind) => onView(view === kind ? 'page' : kind)

  return (
    <>
      <Group label="Weitere Ansichten">
        <Button title="Weblayout: Text in voller Breite ohne Seiten" big icon={<GlobeRegular />} label="Weblayout" active={view === 'web'} onClick={() => toggle('web')} />
        <Button title="Gliederung: nur die Überschriften" big icon={<TextBulletListTreeRegular />} label="Gliederung" active={view === 'outline'} onClick={() => toggle('outline')} />
        <Button title="Entwurf: fortlaufender Text ohne Seiten" big icon={<DocumentTextRegular />} label="Entwurf" active={view === 'draft'} onClick={() => toggle('draft')} />
        <Button title="Plastischer Reader: groß und ruhig lesen" big icon={<ImmersiveReaderRegular />} label="Plastischer Reader" active={view === 'reader'} onClick={onReader} />
      </Group>

      <Group label="Dokument">
        <Button title="Dokumenteigenschaften" big icon={<InfoRegular />} label="Eigenschaften" onClick={() => setInfo(readInfo(editor.state.doc.attrs.info))} />
      </Group>

      {info && (
        <form
          className="mail-dialog"
          role="dialog"
          aria-label="Eigenschaften"
          onSubmit={(e) => {
            e.preventDefault()
            editor.view.dispatch(editor.state.tr.setDocAttribute('info', Object.values(info).some(Boolean) ? info : null))
            setInfo(null)
          }}
        >
          <h3>Eigenschaften</h3>
          {fields.map(([key, name]) => (
            <label key={key}>
              {name}
              <input value={info[key]} maxLength={200} onChange={(e) => setInfo({ ...info, [key]: e.target.value })} />
            </label>
          ))}
          <div className="dialog-actions">
            <span />
            <button type="button" onClick={() => setInfo(null)}>
              Abbrechen
            </button>
            <button type="submit" className="primary">
              Übernehmen
            </button>
          </div>
        </form>
      )}
    </>
  )
}
