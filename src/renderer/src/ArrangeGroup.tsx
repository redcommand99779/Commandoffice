import {
  AlignLeftRegular,
  ArrowRotateClockwiseRegular,
  PositionBackwardRegular,
  PositionForwardRegular,
  PositionToFrontRegular,
  SelectObjectRegular,
  TextWrapRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { NodeSelection } from '@tiptap/pm/state'
import type { ReactNode } from 'react'
import { layouts, selectedImage, updateImage, type ImageLayout } from './image'
import { Menu, MenuItem } from './Menu'
import { currentShape, isFree, lineKinds, shapeKinds, shapeValues, setShape, type Placement } from './shapes'
import { Button, Group, Rows } from './ui'

const wraps: Record<Placement, string> = {
  left: 'Oben und unten',
  center: 'Oben und unten (zentriert)',
  right: 'Oben und unten (rechts)',
  floatLeft: 'Quadrat, Text rechts',
  floatRight: 'Quadrat, Text links',
  front: 'Vor den Text',
  behind: 'Hinter den Text'
}
const positions: [string, Placement, ImageLayout][] = [
  ['Links', 'left', 'inline'],
  ['Zentriert', 'center', 'center'],
  ['Rechts', 'right', 'right'],
  ['Links, Text fließt herum', 'floatLeft', 'float-left'],
  ['Rechts, Text fließt herum', 'floatRight', 'float-right']
]

/** Formen und Bilder im Dokument, für den Auswahlbereich */
function objects(editor: Editor) {
  const list: { pos: number; name: string }[] = []
  const count: Record<string, number> = {}
  editor.state.doc.descendants((node, pos) => {
    const name =
      node.type.name === 'shape'
        ? shapeKinds[shapeValues(node.attrs, false).kind as keyof typeof shapeKinds]
        : node.type.name === 'lineShape'
          ? lineKinds[shapeValues(node.attrs, true).kind as keyof typeof lineKinds]
          : node.type.name === 'image'
            ? 'Bild'
            : null
    if (name) list.push({ pos, name: `${name} ${(count[name] = (count[name] ?? 0) + 1)}` })
  })
  return list
}

/** Reihenfolge freier Formen: eine Form vor oder hinter alle anderen legen */
function restack(editor: Editor, forward: boolean) {
  const shape = currentShape(editor)
  if (!shape) return
  const others: { pos: number; z: number }[] = []
  editor.state.doc.descendants((node, pos) => {
    if ((node.type.name === 'shape' || node.type.name === 'lineShape') && pos !== shape.pos && node.attrs.placement === 'front')
      others.push({ pos, z: shapeValues(node.attrs, node.type.name === 'lineShape').z })
  })
  const selected = editor.state.selection instanceof NodeSelection
  const tr = editor.state.tr
  const z = forward ? Math.min(90, Math.max(0, ...others.map((o) => o.z)) + 1) : 0
  if (!forward) for (const other of others) tr.setNodeAttribute(other.pos, 'z', Math.min(90, other.z + 1))
  tr.setNodeAttribute(shape.pos, 'z', z).setNodeAttribute(shape.pos, 'placement', 'front')
  if (selected) tr.setSelection(NodeSelection.create(tr.doc, shape.pos))
  editor.view.dispatch(tr)
}

/** Eine freie Form an den linken oder rechten Rand oder in die Mitte schieben */
function alignFree(editor: Editor, where: 'left' | 'center' | 'right') {
  const shape = currentShape(editor)
  if (!shape) return
  const dom = editor.view.nodeDOM(shape.pos)
  if (!(dom instanceof HTMLElement)) return
  const box = dom.getBoundingClientRect()
  const column = editor.view.dom.getBoundingClientRect()
  const style = getComputedStyle(editor.view.dom)
  const scale = box.width / dom.offsetWidth || 1
  const left = column.left + parseFloat(style.paddingLeft) * scale
  const right = column.right - parseFloat(style.paddingRight) * scale
  const target = where === 'left' ? left : where === 'right' ? right - box.width : (left + right - box.width) / 2
  setShape(editor, { x: Math.round(shapeValues(shape.node.attrs, shape.line).x + (target - box.left) / scale) })
}

export default function ArrangeGroup({ editor }: { editor: Editor }) {
  const { placement, layout, rotate } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const shape = currentShape(editor)
      return {
        placement: shape ? (shapeValues(shape.node.attrs, shape.line).placement as Placement) : null,
        rotate: shape ? shapeValues(shape.node.attrs, shape.line).rotate : 0,
        layout: selectedImage(editor.state)?.attrs.layout ?? null
      }
    }
  })
  const none = !placement && !layout
  const trigger = (title: string, label: string, icon: ReactNode, disabled: boolean) => (open: boolean, toggle: () => void) => (
    <Button title={title} big icon={icon} label={`${label} ▾`} active={open} disabled={disabled} onClick={toggle} />
  )

  return (
    <Group label="Anordnen">
      <Menu trigger={trigger('Position der Form oder des Bildes', 'Position', <SelectObjectRegular />, none)}>
        {(close) =>
          positions.map(([name, shapePlace, imagePlace]) => (
            <MenuItem
              key={name}
              label={name}
              checked={placement === shapePlace || layout === imagePlace}
              onClick={() => (close(), placement ? setShape(editor, { placement: shapePlace }) : updateImage(editor, { layout: imagePlace }))}
            />
          ))
        }
      </Menu>
      <Menu trigger={trigger('Textumbruch', 'Textumbruch', <TextWrapRegular />, none)}>
        {(close) =>
          placement
            ? (Object.keys(wraps) as Placement[]).map((key) => <MenuItem key={key} label={wraps[key]} checked={placement === key} onClick={() => (close(), setShape(editor, { placement: key }))} />)
            : (Object.keys(layouts) as ImageLayout[]).map((key) => <MenuItem key={key} label={layouts[key]} checked={layout === key} onClick={() => (close(), updateImage(editor, { layout: key }))} />)
        }
      </Menu>
      <Rows>
        <Button title="Ebene nach vorne" icon={<PositionForwardRegular />} label="Nach vorne" disabled={!placement} onClick={() => restack(editor, true)} />
        <Button title="Ebene nach hinten" icon={<PositionBackwardRegular />} label="Nach hinten" disabled={!placement} onClick={() => restack(editor, false)} />
        <Button
          title="Hinter den Text legen"
          icon={<PositionToFrontRegular />}
          label="Hinter Text"
          disabled={!placement}
          active={placement === 'behind'}
          onClick={() => setShape(editor, { placement: placement === 'behind' ? 'front' : 'behind' })}
        />
      </Rows>
      <Menu trigger={(open, toggle) => <Button title="Auswahlbereich: Formen und Bilder des Dokuments" big icon={<SelectObjectRegular />} label="Auswahlbereich ▾" active={open} onClick={toggle} />}>
        {(close) => {
          const list = objects(editor)
          return list.length === 0 ? (
            <div className="menu-hint">Keine Formen oder Bilder</div>
          ) : (
            list.map((o) => <MenuItem key={o.pos} label={o.name} onClick={() => (close(), editor.chain().focus().setNodeSelection(o.pos).scrollIntoView().run())} />)
          )
        }}
      </Menu>
      <Menu trigger={trigger('Ausrichten', 'Ausrichten', <AlignLeftRegular />, !placement)}>
        {(close) =>
          (
            [
              ['left', 'Links ausrichten'],
              ['center', 'Zentrieren'],
              ['right', 'Rechts ausrichten']
            ] as const
          ).map(([where, name]) => <MenuItem key={where} label={name} onClick={() => (close(), isFree(placement) ? alignFree(editor, where) : setShape(editor, { placement: where }))} />)
        }
      </Menu>
      <Menu trigger={trigger('Form drehen', 'Drehen', <ArrowRotateClockwiseRegular />, !placement)}>
        {(close) => (
          <>
            <MenuItem label="90° nach rechts" onClick={() => (close(), setShape(editor, { rotate: (rotate + 90) % 360 }))} />
            <MenuItem label="90° nach links" onClick={() => (close(), setShape(editor, { rotate: (rotate + 270) % 360 }))} />
            <MenuItem label="15° nach rechts" onClick={() => (close(), setShape(editor, { rotate: (rotate + 15) % 360 }))} />
            <MenuItem label="Gerade stellen" disabled={!rotate} onClick={() => (close(), setShape(editor, { rotate: 0 }))} />
          </>
        )}
      </Menu>
    </Group>
  )
}
