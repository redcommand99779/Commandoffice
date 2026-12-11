import { Node, type Editor } from '@tiptap/react'
import { NodeSelection, Plugin } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

// Fußnoten: Im Text steht eine hochgestellte Nummer, der Fußnotentext hängt als Attribut daran.
// Die Nummern ergeben sich aus der Reihenfolge im Text. Die Texte stehen unten auf der jeweiligen Seite.

export const maxFootnoteLength = 1000

type Storage = { onEdit: ((id: string) => void) | null }

const newId = () => Math.random().toString(36).slice(2, 10)

export const Footnote = Node.create<Record<string, never>, Storage>({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addStorage() {
    return { onEdit: null }
  },

  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-id') || newId(),
        renderHTML: (attrs) => ({ 'data-id': attrs.id })
      },
      text: {
        default: '',
        parseHTML: (el) => (el.getAttribute('data-text') ?? '').slice(0, maxFootnoteLength),
        renderHTML: (attrs) => ({ 'data-text': attrs.text })
      }
    }
  },

  parseHTML: () => [{ tag: 'sup[data-footnote]' }],

  renderHTML({ HTMLAttributes }) {
    return ['sup', { ...HTMLAttributes, 'data-footnote': '', class: 'footnote-ref' }]
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Alt-f': () => {
        const id = insertFootnote(this.editor)
        if (id) this.storage.onEdit?.(id)
        return true
      }
    }
  },

  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin({
        props: {
          // Ein Klick auf die Nummer öffnet den Text zum Bearbeiten
          handleDOMEvents: {
            click: (_view, event) => {
              const ref = (event.target as HTMLElement).closest?.('.footnote-ref') as HTMLElement | null
              if (ref?.dataset.id) storage.onEdit?.(ref.dataset.id)
              return false
            }
          },
          // Die Nummern ergeben sich aus der Reihenfolge; die Texte stehen unten auf der Seite (footnoteLayout.ts)
          decorations: (state) => {
            const numbers: Decoration[] = []
            state.doc.descendants((node, pos) => {
              if (node.type.name === 'footnote') numbers.push(Decoration.node(pos, pos + node.nodeSize, { 'data-n': String(numbers.length + 1) }))
            })
            return DecorationSet.create(state.doc, numbers)
          }
        }
      })
    ]
  }
})

export type FootnoteInfo = { id: string; text: string; pos: number; number: number }

export function footnotes(editor: Editor): FootnoteInfo[] {
  const list: FootnoteInfo[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'footnote') list.push({ id: node.attrs.id, text: node.attrs.text, pos, number: list.length + 1 })
  })
  return list
}

export const findFootnote = (editor: Editor, id: string) => footnotes(editor).find((note) => note.id === id)

/** Fügt eine Fußnote an der Schreibmarke ein und liefert ihre Kennung */
export function insertFootnote(editor: Editor): string | null {
  const id = newId()
  // Ohne focus(): Das Textfeld der Leiste soll den Fokus bekommen, und focus() greift erst verzögert
  const ok = editor.chain().insertContent({ type: 'footnote', attrs: { id, text: '' } }).run()
  return ok ? id : null
}

export function setFootnoteText(editor: Editor, id: string, text: string) {
  const note = findFootnote(editor, id)
  if (!note) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(note.pos, undefined, { id, text: text.slice(0, maxFootnoteLength) }))
}

export function deleteFootnote(editor: Editor, id: string) {
  const note = findFootnote(editor, id)
  if (!note) return
  editor.view.dispatch(editor.state.tr.delete(note.pos, note.pos + 1))
}

/** Springt zur nächsten (oder vorigen) Fußnote und wählt sie aus */
export function gotoFootnote(editor: Editor, direction: 1 | -1): string | null {
  const list = footnotes(editor)
  if (list.length === 0) return null
  const { from, to } = editor.state.selection
  const target =
    direction === 1
      ? (list.find((note) => note.pos >= to) ?? list[0])
      : ([...list].reverse().find((note) => note.pos + 1 <= from) ?? list[list.length - 1])
  const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, target.pos)).scrollIntoView()
  editor.view.dispatch(tr)
  editor.view.focus()
  return target.id
}
