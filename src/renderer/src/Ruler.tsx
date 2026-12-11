import { useEditorState, type Editor } from '@tiptap/react'
import { useRef, useState, type RefObject } from 'react'
import { geometry, type PageSettings } from './pageSettings'
import { INDENT_PT } from './paragraph'
import { tabKinds, tabStops, type TabKind, type TabStop } from './tabStops'

const CM = 96 / 2.54
const PX_PER_PT = 96 / 72
const SNAP = CM / 4
const signs: Record<TabKind, string> = { left: 'L', center: '⊥', right: '⅃' }

type Props = { editor: Editor; page: PageSettings; zoom: number; rowRef: RefObject<HTMLDivElement | null> }
type Drag = { what: 'first' | 'left' | 'right' | 'tab'; index: number; at: number; off: boolean }

/** Absatz mit der Schreibmarke: Einzüge in Pixeln und Tabstopps */
function values(editor: Editor) {
  const { $from } = editor.state.selection
  let depth = $from.depth
  while (depth > 0 && !$from.node(depth).isTextblock) depth--
  const attrs = depth > 0 ? $from.node(depth).attrs : {}
  return {
    left: (attrs.indent ?? 0) * INDENT_PT * PX_PER_PT,
    right: (attrs.indentRight ?? 0) * PX_PER_PT,
    first: (attrs.firstLine ?? 0) * PX_PER_PT,
    tabs: tabStops(attrs.tabs)
  }
}

/** Lineal über dem Blatt: Ränder getönt, im Textbereich Zentimeter, Einzüge und Tabstopps zum Ziehen. */
export default function Ruler({ editor, page, zoom, rowRef }: Props) {
  const g = geometry(page)
  const textWidth = g.width - 2 * g.side
  const marks = Array.from({ length: Math.floor(textWidth / CM + 0.1) }, (_, i) => i + 1)
  const current = useEditorState({ editor, selector: ({ editor }) => values(editor) })
  const [kind, setKind] = useState<TabKind>('left')
  const [drag, setDrag] = useState<Drag | null>(null)
  const area = useRef<HTMLDivElement>(null)

  const apply = (format: Record<string, unknown>) => editor.chain().focus().setBlockFormat(format).run()
  const setTabs = (tabs: TabStop[]) => apply({ tabs: tabs.length ? tabStops(tabs) : null })

  /** Stelle unter der Maus, in Pixeln ab dem linken Seitenrand, auf Viertelzentimeter gerundet */
  const pointer = (event: { clientX: number; clientY: number }) => {
    const box = area.current!.getBoundingClientRect()
    const at = Math.round(((event.clientX - box.left) / (box.width / textWidth)) / SNAP) * SNAP
    return { at: Math.min(textWidth, Math.max(-g.side, at)), off: event.clientY > box.bottom + 20 || event.clientY < box.top - 20 }
  }

  const begin = (what: Drag['what'], index: number, start: number) => (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    let state: Drag = { what, index, at: start, off: false }
    setDrag(state)
    const move = (e: MouseEvent) => setDrag((state = { ...state, ...pointer(e) }))
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      setDrag(null)
      if (state.at === start && !state.off) return
      const pt = (px: number) => Math.round((px / PX_PER_PT) * 10) / 10
      if (what === 'tab') {
        // Vom Lineal weggezogen: Der Stopp wird entfernt
        const others = current.tabs.filter((_, i) => i !== index)
        setTabs(state.off || state.at <= 0 ? others : [...others, { at: state.at, kind: current.tabs[index].kind }])
      } else if (what === 'first') apply({ firstLine: pt(state.at - current.left) || null })
      else if (what === 'left') apply({ indent: Math.round((Math.max(0, state.at) / PX_PER_PT / INDENT_PT) * 1000) / 1000 })
      else apply({ indentRight: pt(Math.max(0, textWidth - state.at)) || null })
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const shown = (what: Drag['what'], value: number, index = 0) => (drag?.what === what && drag.index === index ? drag.at : value)
  const handle = (what: 'first' | 'left' | 'right', title: string, value: number) => (
    <button type="button" className={`ruler-indent ${what}`} title={title} aria-label={title} style={{ left: g.side + shown(what, value) }} onMouseDown={begin(what, 0, value)} />
  )

  return (
    <div className="ruler-row" ref={rowRef} aria-label="Lineal">
      <div className="ruler-inner">
        <div className="ruler" style={{ width: g.width, zoom: zoom / 100 }}>
          <button
            type="button"
            className="ruler-kind"
            title={`Tabstopp-Art: ${tabKinds[kind]} (klicken zum Wechseln)`}
            aria-label="Tabstopp-Art"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setKind(kind === 'left' ? 'center' : kind === 'center' ? 'right' : 'left')}
          >
            {signs[kind]}
          </button>
          <div className="ruler-margin" style={{ left: 0, width: g.side }} />
          <div
            ref={area}
            className="ruler-text"
            style={{ left: g.side, width: textWidth }}
            title="Klicken setzt einen Tabstopp"
            onMouseDown={(e) => {
              e.preventDefault()
              const { at } = pointer(e)
              if (at > 0) setTabs([...current.tabs.filter((t) => t.at !== Math.round(at)), { at, kind }])
            }}
          >
            {marks.map((cm) => (
              <span key={cm} style={{ left: cm * CM }}>
                {cm}
              </span>
            ))}
          </div>
          <div className="ruler-margin" style={{ right: 0, width: g.side }} />
          {current.tabs.map((tab, i) => (
            <button
              type="button"
              key={tab.at}
              className="ruler-tab"
              aria-label={`Tabstopp ${tabKinds[tab.kind]} bei ${(tab.at / CM).toFixed(2).replace('.', ',')} cm`}
              title="Ziehen verschiebt, nach unten wegziehen entfernt"
              style={{ left: g.side + shown('tab', tab.at, i), opacity: drag?.what === 'tab' && drag.index === i && drag.off ? 0.2 : 1 }}
              onMouseDown={begin('tab', i, tab.at)}
            >
              {signs[tab.kind]}
            </button>
          ))}
          {handle('first', 'Erstzeileneinzug', current.left + current.first)}
          {handle('left', 'Einzug links', current.left)}
          {handle('right', 'Einzug rechts', textWidth - current.right)}
        </div>
      </div>
    </div>
  )
}
