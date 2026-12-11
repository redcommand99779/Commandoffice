import { Node, type Editor } from '@tiptap/react'
import { SKIP } from './changes'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state'

// Textmarken und Querverweise wie in Word. Eine Textmarke ist ein unsichtbarer Punkt im Text (mit
// markiertem Text: Anfang und Ende). Ein Querverweis zeigt den Text, die Seite oder die Nummer seines
// Ziels und wird mit "Felder aktualisieren" (F9) neu berechnet.

export const maxNameLength = 40
const missing = 'Fehler: Verweisziel fehlt'

export const refKinds = { text: 'Text', page: 'Seitenzahl', number: 'Nummer' } as const
export type RefKind = keyof typeof refKinds
export type TargetType = 'heading' | 'bookmark' | 'footnote'

export const Bookmark = Node.create({
  name: 'bookmark',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addAttributes() {
    return {
      name: {
        default: '',
        parseHTML: (el) => (el.getAttribute('data-bookmark') ?? '').slice(0, maxNameLength),
        renderHTML: (attrs) => ({ 'data-bookmark': attrs.name })
      },
      end: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-end') === 'true',
        renderHTML: (attrs) => (attrs.end ? { 'data-end': 'true' } : {})
      }
    }
  },
  parseHTML: () => [{ tag: 'span[data-bookmark]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'bookmark', title: `Textmarke: ${node.attrs.name}` }]
})

export const CrossRef = Node.create({
  name: 'crossRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      target: { default: '', parseHTML: (el) => el.getAttribute('data-target') ?? '', renderHTML: (attrs) => ({ 'data-target': attrs.target }) },
      kind: {
        default: 'text',
        parseHTML: (el) => (Object.hasOwn(refKinds, el.getAttribute('data-kind') ?? '') ? el.getAttribute('data-kind') : 'text'),
        renderHTML: (attrs) => ({ 'data-kind': attrs.kind })
      },
      label: { default: '', parseHTML: (el) => (el.textContent ?? '').slice(0, 300), renderHTML: () => ({}) }
    }
  },
  parseHTML: () => [{ tag: 'span[data-crossref]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, 'data-crossref': '', class: 'cross-ref', title: 'Querverweis (Strg+Klick springt zum Ziel)' }, node.attrs.label],
  renderText: ({ node }) => node.attrs.label,
  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            click: (_view, event) => {
              const ref = (event.target as HTMLElement).closest?.('.cross-ref') as HTMLElement | null
              if (!ref || !(event as MouseEvent).ctrlKey) return false
              return gotoTarget(editor, ref.dataset.target ?? '')
            }
          }
        }
      })
    ]
  }
})

export type BookmarkInfo = { name: string; pos: number; hidden: boolean }

/** Alle Textmarken in der Reihenfolge im Text; mit "_" beginnende legt das Programm selbst an */
export function bookmarks(editor: Editor): BookmarkInfo[] {
  const list: BookmarkInfo[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'bookmark' && !node.attrs.end) list.push({ name: node.attrs.name, pos, hidden: node.attrs.name.startsWith('_') })
  })
  return list
}

function removeMarks(editor: Editor, name: string): void {
  const positions: number[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'bookmark' && node.attrs.name === name) positions.push(pos)
  })
  if (!positions.length) return
  const tr = editor.state.tr
  for (const pos of positions.reverse()) tr.delete(pos, pos + 1)
  editor.view.dispatch(tr.setMeta(SKIP, true))
}

export const deleteBookmark = removeMarks

/** Setzt eine Textmarke an die Schreibmarke oder um den markierten Text. Gleiche Namen werden verschoben. */
export function addBookmark(editor: Editor, input: string): boolean {
  const name = input.trim().slice(0, maxNameLength)
  if (!name || name.startsWith('_')) return false
  removeMarks(editor, name)
  const { from, to, empty, $from } = editor.state.selection
  if (!$from.parent.isTextblock) return false
  const { bookmark } = editor.schema.nodes
  const tr = editor.state.tr
  if (!empty) tr.insert(to, bookmark.create({ name, end: true }))
  tr.insert(from, bookmark.create({ name }))
  editor.view.dispatch(tr.setMeta(SKIP, true))
  return true
}

type Resolved = { pos: number; text: string; number: number | null }

/** Wo das Ziel steht und was dort zu lesen ist */
function resolve(doc: PMNode, target: string): Resolved | null {
  let start = -1
  let end = -1
  let footnote: Resolved | null = null
  let count = 0
  doc.descendants((node, pos) => {
    if (node.type.name === 'bookmark' && node.attrs.name === target) {
      if (node.attrs.end) end = pos
      else start = pos
    }
    if (node.type.name === 'footnote') {
      count++
      if (target === `fn:${node.attrs.id}`) footnote = { pos, text: node.attrs.text, number: count }
    }
  })
  if (footnote) return footnote
  if (start < 0) return null
  const $start = doc.resolve(start)
  const text = end > start ? doc.textBetween(start + 1, end, ' ') : $start.parent.textContent
  return { pos: start, text: text.trim(), number: null }
}

export function gotoTarget(editor: Editor, target: string): boolean {
  const found = resolve(editor.state.doc, target)
  if (!found) return false
  const selection = target.startsWith('fn:') ? NodeSelection.create(editor.state.doc, found.pos) : TextSelection.near(editor.state.doc.resolve(found.pos + 1))
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView())
  editor.view.focus()
  return true
}

function pageOf(editor: Editor, pos: number, pitch: number, zoom: number): number {
  const dom = editor.view.nodeDOM(editor.state.doc.resolve(pos).before()) as HTMLElement | null
  const own = editor.view.coordsAtPos(pos)
  const top = editor.view.dom.getBoundingClientRect().top
  const y = own?.top ?? dom?.getBoundingClientRect().top ?? top
  return Math.max(1, Math.floor((y - top) / (zoom / 100) / pitch) + 1)
}

function labelFor(editor: Editor, target: string, kind: RefKind, pitch: number, zoom: number): string {
  const found = resolve(editor.state.doc, target)
  if (!found) return missing
  if (kind === 'page') return String(pageOf(editor, found.pos, pitch, zoom))
  if (kind === 'number') return found.number === null ? found.text : String(found.number)
  return found.text || missing
}

/** Berechnet alle Querverweise neu */
export function updateCrossRefs(editor: Editor, pitch: number, zoom: number): void {
  const refs: { pos: number; node: PMNode }[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'crossRef') refs.push({ pos, node })
  })
  const tr = editor.state.tr
  for (const { pos, node } of refs) {
    const label = labelFor(editor, node.attrs.target, node.attrs.kind, pitch, zoom)
    if (label !== node.attrs.label) tr.setNodeMarkup(pos, undefined, { ...node.attrs, label })
  }
  if (tr.docChanged) editor.view.dispatch(tr)
}

export type Target = { id: string; name: string; pos: number }

export function targets(editor: Editor, type: TargetType): Target[] {
  if (type === 'bookmark') return bookmarks(editor).filter((b) => !b.hidden).map((b) => ({ id: b.name, name: b.name, pos: b.pos }))
  const list: Target[] = []
  let count = 0
  editor.state.doc.descendants((node, pos) => {
    if (type === 'heading' && node.type.name === 'heading' && node.textContent.trim()) list.push({ id: String(pos), name: node.textContent.trim().slice(0, 80), pos })
    if (type === 'footnote' && node.type.name === 'footnote') list.push({ id: `fn:${node.attrs.id}`, name: `${++count}: ${node.attrs.text.slice(0, 60)}`, pos })
  })
  return list
}

/** Fügt an der Schreibmarke einen Querverweis ein. Überschriften bekommen dafür eine versteckte Textmarke. */
export function insertCrossRef(editor: Editor, type: TargetType, target: Target, kind: RefKind, pitch: number, zoom: number): void {
  let id = target.id
  const tr = editor.state.tr
  const { from, to } = editor.state.selection
  if (type === 'heading') {
    const heading = editor.state.doc.nodeAt(target.pos)!
    const first = heading.firstChild
    if (first?.type.name === 'bookmark' && first.attrs.name.startsWith('_')) id = first.attrs.name
    else {
      id = `_Ref${Math.random().toString(36).slice(2, 10)}`
      tr.insert(target.pos + 1, editor.schema.nodes.bookmark.create({ name: id }))
    }
  }
  const found = resolve(tr.doc, id)
  const label = kind === 'number' && found?.number !== null ? String(found?.number ?? '') : (found?.text ?? missing)
  tr.replaceWith(tr.mapping.map(from), tr.mapping.map(to), editor.schema.nodes.crossRef.create({ target: id, kind, label: label || missing }))
  editor.view.dispatch(tr)
  editor.view.focus()
  updateCrossRefs(editor, pitch, zoom)
}
