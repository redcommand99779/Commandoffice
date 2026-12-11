import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import type { PartName } from './Sheet'
import { aligns, alignNames, type Align, type PageSettings } from './pageSettings'
import { sectionBreaks, sectionTexts } from './sections'

type Props = {
  editor: Editor
  /** Abschnitt, in dessen Rand geklickt wurde */
  section: number
  page: PageSettings
  focus: PartName
  onChange: (page: PageSettings) => void
  onClose: () => void
}

function AlignSelect(props: { label: string; value: Align; onChange: (value: Align) => void }) {
  return (
    <select aria-label={props.label} value={props.value} onChange={(e) => props.onChange(e.target.value as Align)}>
      {aligns.map((align) => (
        <option key={align} value={align}>
          {alignNames[align]}
        </option>
      ))}
    </select>
  )
}

export default function PagePanel({ editor, section, page, focus, onChange, onClose }: Props) {
  const header = useRef<HTMLInputElement>(null)
  const footer = useRef<HTMLInputElement>(null)
  const set = (change: Partial<PageSettings>) => onChange({ ...page, ...change })
  const [chosen, setChosen] = useState(section)
  useEffect(() => setChosen(section), [section])
  const doc = useEditorState({ editor, selector: ({ editor }) => editor.state.doc })
  const breaks = sectionBreaks(doc)
  const current = Math.min(chosen, breaks.length)
  const text = sectionTexts(page, doc)[current]
  const linked = current > 0 && breaks[current - 1].header === null && breaks[current - 1].footer === null

  /** Abschnitt 0 steht in den Seiteneinstellungen, die weiteren an ihrem Umbruch */
  const setBreak = (change: { header?: string | null; footer?: string | null }) => {
    const { pos } = breaks[current - 1]
    const node = editor.state.doc.nodeAt(pos)!
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...change }))
  }
  const setText = (part: PartName, value: string) => (current === 0 ? set({ [part]: value }) : setBreak({ [part]: value }))

  useEffect(() => (focus === 'header' ? header : footer).current?.focus(), [focus])

  return (
    <div
      className="panel"
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Enter') onClose()
      }}
    >
      {breaks.length > 0 && (
        <>
          <select aria-label="Abschnitt" value={current} onChange={(e) => setChosen(Number(e.target.value))}>
            {Array.from({ length: breaks.length + 1 }, (_, i) => (
              <option key={i} value={i}>
                Abschnitt {i + 1}
              </option>
            ))}
          </select>
          {current > 0 && (
            <label>
              <input type="checkbox" checked={linked} onChange={(e) => setBreak(e.target.checked ? { header: null, footer: null } : text)} />
              Wie vorheriger
            </label>
          )}
        </>
      )}
      <input
        ref={header}
        id="page-header"
        placeholder="Kopfzeile"
        maxLength={200}
        value={text.header}
        onChange={(e) => setText('header', e.target.value)}
      />
      <AlignSelect label="Position der Kopfzeile" value={page.headerAlign} onChange={(headerAlign) => set({ headerAlign })} />

      <input
        ref={footer}
        id="page-footer"
        placeholder="Fußzeile"
        maxLength={200}
        value={text.footer}
        onChange={(e) => setText('footer', e.target.value)}
      />
      <AlignSelect label="Position der Fußzeile" value={page.footerAlign} onChange={(footerAlign) => set({ footerAlign })} />

      <label>
        Seitenzahl
        <select
          aria-label="Seitenzahl"
          value={page.numbers}
          onChange={(e) => set({ numbers: e.target.value as PageSettings['numbers'] })}
        >
          <option value="none">Keine</option>
          {aligns.map((align) => (
            <option key={align} value={align}>
              {alignNames[align]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input type="checkbox" checked={page.ofTotal} onChange={(e) => set({ ofTotal: e.target.checked })} />
        „Seite 1 von 3“
      </label>

      <label>
        <input type="checkbox" checked={page.firstDifferent} onChange={(e) => set({ firstDifferent: e.target.checked })} />
        Erste Seite anders
      </label>
      {page.firstDifferent && (
        <>
          <input aria-label="Kopfzeile der ersten Seite" placeholder="Kopfzeile Seite 1" maxLength={200} value={page.firstHeader} onChange={(e) => set({ firstHeader: e.target.value })} />
          <input aria-label="Fußzeile der ersten Seite" placeholder="Fußzeile Seite 1" maxLength={200} value={page.firstFooter} onChange={(e) => set({ firstFooter: e.target.value })} />
        </>
      )}
      <label>
        <input type="checkbox" checked={page.oddEven} onChange={(e) => set({ oddEven: e.target.checked })} />
        Gerade Seiten anders
      </label>
      {page.oddEven && (
        <>
          <input aria-label="Kopfzeile gerader Seiten" placeholder="Kopfzeile gerade Seiten" maxLength={200} value={page.evenHeader} onChange={(e) => set({ evenHeader: e.target.value })} />
          <input aria-label="Fußzeile gerader Seiten" placeholder="Fußzeile gerade Seiten" maxLength={200} value={page.evenFooter} onChange={(e) => set({ evenFooter: e.target.value })} />
        </>
      )}

      <button className="close" onClick={onClose}>
        Fertig
      </button>
    </div>
  )
}
