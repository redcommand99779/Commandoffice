import { ArrowRotateClockwiseRegular, ColorFillRegular, DeleteRegular, LineStyleRegular, PositionToFrontRegular, ShapesRegular, TextAlignDistributedVerticalRegular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import type { ReactNode } from 'react'
import { NumberField } from './LayoutRibbon'
import { Menu, MenuItem } from './Menu'
import { isFree, currentShape, deleteShape, lineKinds, placements, setShape, shapeColors, shapeKinds, shapeValues, strokeWidths, textPositions } from './shapes'
import { Button, Group, Rows } from './ui'

const PX_PER_CM = 96 / 2.54
const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100
const px = (value: number) => Math.round(value * PX_PER_CM)

export default function ShapeRibbon({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const shape = currentShape(editor)
      return shape ? { ...shapeValues(shape.node.attrs, shape.line), line: shape.line } : null
    }
  })
  if (!state) return null
  const kinds: Record<string, string> = state.line ? lineKinds : shapeKinds

  const menu = (title: string, label: string, icon: ReactNode, items: (close: () => void) => ReactNode, big = true, disabled = false) => (
    <Menu trigger={(open, toggle) => <Button title={title} big={big} icon={icon} label={label} active={open} disabled={disabled} onClick={toggle} />}>{items}</Menu>
  )
  const palette = (name: string, key: 'fill' | 'stroke', close: () => void) => (
    <>
      <div className="palette">
        {shapeColors.map((color) => (
          <button
            key={color}
            type="button"
            className="swatch-button"
            style={{ background: color }}
            title={color}
            aria-label={`${name} ${color}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (close(), setShape(editor, { [key]: color }))}
          />
        ))}
      </div>
      <MenuItem label={key === 'fill' ? 'Keine Füllung' : 'Kein Rahmen'} checked={state[key] === ''} onClick={() => (close(), setShape(editor, { [key]: '' }))} />
    </>
  )

  return (
    <div className="ribbon shape-ribbon">
      <Group label="Form">
        {menu('Form ändern', 'Form ändern ▾', <ShapesRegular />, (close) =>
          Object.entries(kinds).map(([key, name]) => <MenuItem key={key} label={name} checked={state.kind === key} onClick={() => (close(), setShape(editor, { kind: key }))} />)
        )}
      </Group>
      <Group label="Formenarten">
        {menu('Fülleffekt', 'Fülleffekt ▾', <ColorFillRegular />, (close) => palette('Füllung', 'fill', close), true, state.line)}
        {menu('Formkontur', 'Kontur ▾', <LineStyleRegular />, (close) => (
          <>
            {palette('Kontur', 'stroke', close)}
            <div className="menu-separator" />
            {strokeWidths.map((width) => (
              <MenuItem key={width} label={`${String(width).replace('.', ',')} Pt.`} checked={state.strokeWidth === width} onClick={() => (close(), setShape(editor, { strokeWidth: width }))} />
            ))}
          </>
        ))}
      </Group>
      <Group label="Anordnen">
        <Rows>
          {menu('Position', 'Position ▾', <PositionToFrontRegular />, (close) =>
            Object.entries(placements).map(([key, name]) => <MenuItem key={key} label={name} checked={state.placement === key} onClick={() => (close(), setShape(editor, isFree(key) && isFree(state.placement) ? { placement: key } : { placement: key, x: 0, y: 0 }))} />)
          , false)}
          {menu('Text ausrichten', 'Text ▾', <TextAlignDistributedVerticalRegular />, (close) =>
            Object.entries(textPositions).map(([key, name]) => <MenuItem key={key} label={name} checked={state.valign === key} onClick={() => (close(), setShape(editor, { valign: key }))} />)
          , false, state.line)}
          <Button title="Um 15° drehen" icon={<ArrowRotateClockwiseRegular />} label="Drehen" onClick={() => setShape(editor, { rotate: (state.rotate + 15) % 360 })} />
        </Rows>
        <Button title="Form löschen" big icon={<DeleteRegular />} label="Löschen" onClick={() => deleteShape(editor)} />
      </Group>
      <Group label="Größe">
        <Rows>
          <NumberField label="Höhe" name="Formhöhe in Zentimetern" value={cm(state.height)} min={0.2} max={30} step={0.25} onCommit={(v) => setShape(editor, { height: px(v) })} />
          <NumberField label="Breite" name="Formbreite in Zentimetern" value={cm(state.width)} min={0.7} max={30} step={0.25} onCommit={(v) => setShape(editor, { width: px(v) })} />
        </Rows>
      </Group>
    </div>
  )
}
