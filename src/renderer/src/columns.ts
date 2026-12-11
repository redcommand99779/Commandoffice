import { Node, type Editor } from '@tiptap/react'
import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import { TextSelection, type EditorState } from '@tiptap/pm/state'

// Textspalten: Ein Abschnitt, in dem der Text in zwei oder drei Spalten fließt, wie ein fortlaufender
// Abschnittswechsel in Word. Davor und danach bleibt der Text einspaltig.

export type ColumnCount = 1 | 2 | 3

export const ColumnSection = Node.create({
  name: 'columnSection',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: false,

  addAttributes() {
    return {
      count: {
        default: 2,
        parseHTML: (el) => Math.min(3, Math.max(2, Number(el.getAttribute('data-columns')) || 2)),
        renderHTML: (attrs) => ({ 'data-columns': String(attrs.count) })
      },
      rule: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-rule') === 'true',
        renderHTML: (attrs) => (attrs.rule ? { 'data-rule': 'true' } : {})
      }
    }
  },

  parseHTML: () => [{ tag: 'div[data-columns]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, class: 'column-section' }, 0]
})

type Found = { pos: number; node: PMNode }

/** Der Spaltenabschnitt, in dem die Auswahl liegt */
export function sectionAt(state: EditorState): Found | null {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === 'columnSection') return { pos: $from.before(depth), node }
  }
  // Ein ausgewählter Abschnitt selbst
  const node = (state.selection as { node?: PMNode }).node
  if (node?.type.name === 'columnSection') return { pos: state.selection.from, node }
  return null
}

export const columnsAt = (state: EditorState): ColumnCount => (sectionAt(state)?.node.attrs.count ?? 1) as ColumnCount

/** Von … bis über die obersten Blöcke, die die Auswahl berührt. Ohne Auswahl: das ganze Dokument. */
function topRange(state: EditorState): { from: number; to: number } {
  const { doc, selection } = state
  let from = 0
  let to = doc.content.size
  if (!selection.empty && selection.$from.depth > 0) {
    from = selection.$from.before(1)
    to = selection.$to.depth > 0 ? selection.$to.after(1) : doc.content.size
  }
  // Der leere Absatz am Ende gehört nicht in die Spalten
  const last = doc.lastChild
  if (last && to === doc.content.size && doc.childCount > 1 && last.type.name === 'paragraph' && last.content.size === 0) to -= last.nodeSize
  return { from, to }
}

/** Stellt die Spaltenzahl für die Auswahl ein: Ein Abschnitt wird umgestellt oder aufgelöst, sonst entsteht einer. */
export function setColumns(editor: Editor, count: ColumnCount): void {
  const { state } = editor
  const type = state.schema.nodes.columnSection
  const tr = state.tr
  const found = sectionAt(state)

  if (found) {
    if (count === 1) tr.replaceWith(found.pos, found.pos + found.node.nodeSize, found.node.content)
    else tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, count })
  } else if (count > 1) {
    const { from, to } = topRange(state)
    const children: PMNode[] = []
    state.doc.nodesBetween(from, to, (node, pos, parent) => {
      if (parent !== state.doc) return false
      if (pos < from || pos + node.nodeSize > to) return false
      // Schon vorhandene Abschnitte gehen im neuen auf
      if (node.type === type) node.forEach((child) => children.push(child))
      else children.push(node)
      return false
    })
    if (children.length === 0) return
    tr.replaceWith(from, to, type.create({ count, rule: false }, Fragment.from(children)))
    // Die Schreibmarke bleibt im neuen Abschnitt
    const inside = Math.min(tr.doc.content.size, from + 2)
    tr.setSelection(TextSelection.near(tr.doc.resolve(inside)))
  } else return

  editor.view.dispatch(tr)
  editor.view.focus()
}

export function setColumnRule(editor: Editor, rule: boolean): void {
  const found = sectionAt(editor.state)
  if (!found) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, rule }))
}
