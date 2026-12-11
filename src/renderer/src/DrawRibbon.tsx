import {
  Add32Regular,
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  Cursor24Regular,
  DocumentBulletList24Regular,
  Eraser24Regular,
  Highlight24Filled,
  LassoRegular,
  Pen24Filled,
  Play32Regular,
  QuestionCircle32Regular,
  RectangleLandscapeRegular,
  Ruler32Regular,
  ShapesRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useState } from 'react'
import { standardPens, type Pen } from './ink'
import { setStrokes, type InkState } from './InkLayer'
import { Menu, MenuItem } from './Menu'
import type { PageSettings, Paper } from './pageSettings'
import { insertShape } from './shapes'
import { Button, Group, Rows } from './ui'

type Props = {
  editor: Editor
  ink: InkState
  onInk: (ink: InkState) => void
  page: PageSettings
  onChange: (page: PageSettings) => void
}

const PENS = 'ink.pens'
const papers: Record<Paper, string> = { plain: 'Kein Hintergrund', lined: 'Liniert', grid: 'Kariert', dots: 'Gepunktet' }

function ownPens(): Pen[] {
  try {
    const list = JSON.parse(localStorage.getItem(PENS) ?? '[]')
    return Array.isArray(list) ? list.filter((p) => /^#[0-9a-f]{6}$/i.test(p?.color) && p.width > 0 && p.width <= 60).slice(0, 6) : []
  } catch {
    return []
  }
}

export default function DrawRibbon({ editor, ink, onInk, page, onChange }: Props) {
  const { canUndo, canRedo, hasInk } = useEditorState({
    editor,
    selector: ({ editor }) => ({ canUndo: editor.can().undo(), canRedo: editor.can().redo(), hasInk: !!editor.state.doc.attrs.ink })
  })
  const [own, setOwn] = useState(ownPens)
  const [color, setColor] = useState('#8b3fc4')
  const [help, setHelp] = useState(false)
  const keep = (list: Pen[]) => (setOwn(list), localStorage.setItem(PENS, JSON.stringify(list)))
  const set = (change: Partial<InkState>) => onInk({ ...ink, ...change })

  const pen = (p: Pen) => (
    <button
      key={p.name}
      type="button"
      className={ink.tool === 'pen' && ink.pen.name === p.name ? 'pen active' : 'pen'}
      title={p.name}
      aria-label={p.name}
      aria-pressed={ink.tool === 'pen' && ink.pen.name === p.name}
      onClick={() => set({ tool: 'pen', pen: p })}
    >
      {p.marker ? <Highlight24Filled style={{ color: p.color }} /> : <Pen24Filled style={{ color: p.color }} />}
      <i style={{ background: p.color, height: Math.min(8, Math.max(2, p.width / 2)) }} />
    </button>
  )

  return (
    <div className="ribbon">
      <Group label="Rückgängig">
        <Rows>
          <Button title="Rückgängig" icon={<ArrowUndo20Regular />} disabled={!canUndo} onClick={() => editor.chain().undo().run()} />
          <Button title="Wiederholen" icon={<ArrowRedo20Regular />} disabled={!canRedo} onClick={() => editor.chain().redo().run()} />
        </Rows>
      </Group>

      <Group label="Zeichentools">
        <Button title="Auswählen und Text bearbeiten" big icon={<Cursor24Regular />} label="Auswahl" active={ink.tool === 'select'} onClick={() => set({ tool: 'select' })} />
        <Button title="Lasso: Striche einkreisen, dann ziehen oder mit Entf löschen" big icon={<LassoRegular />} label="Lasso" active={ink.tool === 'lasso'} onClick={() => set({ tool: 'lasso' })} />
        <Button title="Radierer" big icon={<Eraser24Regular />} label="Radierer" active={ink.tool === 'eraser'} onClick={() => set({ tool: 'eraser' })} />
        {standardPens.map(pen)}
        {own.map(pen)}
        <Menu trigger={(open, toggle) => <Button title="Stift hinzufügen" big icon={<Add32Regular />} label="Hinzufügen ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <label className="menu-form">
                Farbe <input type="color" aria-label="Stiftfarbe" value={color} onChange={(e) => setColor(e.target.value)} />
              </label>
              {[
                ['Dünner Stift', 1.5, false],
                ['Dicker Stift', 6, false],
                ['Textmarker', 16, true]
              ].map(([name, width, marker]) => (
                <MenuItem
                  key={name as string}
                  label={`${name} hinzufügen`}
                  disabled={own.length >= 6}
                  onClick={() => {
                    close()
                    const added = { name: `${name} ${color}`, color, width: width as number, marker: marker as boolean }
                    keep([...own.filter((p) => p.name !== added.name), added])
                    set({ tool: 'pen', pen: added })
                  }}
                />
              ))}
              <MenuItem label="Eigene Stifte entfernen" disabled={!own.length} onClick={() => (close(), keep([]), set({ tool: 'select' }))} />
              <MenuItem label="Alle Zeichnungen löschen" disabled={!hasInk} onClick={() => (close(), setStrokes(editor, []))} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Schablonen">
        <Button title="Lineal: Es entstehen gerade Linien (auch mit gedrückter Umschalttaste)" big icon={<Ruler32Regular />} label="Lineal" active={ink.ruler} onClick={() => set({ ruler: !ink.ruler })} />
      </Group>

      <Group label="Bearbeiten">
        <Menu trigger={(open, toggle) => <Button title="Hintergrund formatieren" big icon={<DocumentBulletList24Regular />} label="Hintergrund ▾" active={open || page.paper !== 'plain'} onClick={toggle} />}>
          {(close) =>
            (Object.keys(papers) as Paper[]).map((key) => <MenuItem key={key} label={papers[key]} checked={page.paper === key} onClick={() => (close(), onChange({ ...page, paper: key }))} />)
          }
        </Menu>
      </Group>

      <Group label="Konvertieren">
        <Button title="Gezeichnete Linien, Rechtecke und Kreise werden sauber" big icon={<ShapesRegular />} label="Freihand in Form" active={ink.shapes} onClick={() => set({ shapes: !ink.shapes, tool: ink.shapes ? ink.tool : 'pen' })} />
      </Group>

      <Group label="Einfügen">
        <Button title="Zeichenbereich einfügen" big icon={<RectangleLandscapeRegular />} label="Zeichenbereich" onClick={() => (set({ tool: 'select' }), insertShape(editor, 'rect'))} />
      </Group>

      <Group label="Wiedergeben">
        <Button title="Die Zeichnungen in ihrer Reihenfolge noch einmal zeichnen" big icon={<Play32Regular />} label="Wiedergabe" disabled={!hasInk} onClick={() => set({ replay: ink.replay + 1, tool: 'select' })} />
      </Group>

      <Group label="Hilfe">
        <Button title="Freihandhilfe" big icon={<QuestionCircle32Regular />} label="Freihandhilfe" active={help} onClick={() => setHelp(!help)} />
        {help && (
          <div className="ink-help">
            Stift wählen und auf der Seite ziehen. Umschalt: gerade Linie. Lasso: einkreisen, dann die Striche ziehen oder Entf. „Auswahl“ bringt dich zurück zum Text.
          </div>
        )}
      </Group>
    </div>
  )
}
