import { Extension } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'

// Aufzählungs- und Nummerierungsarten wie in Word. Die Art hängt an der Liste und steht in der Datei.

export type ListKind = 'bullet' | 'ordered'

export const bulletStyles = [
  { id: 'disc', label: '● Punkt' },
  { id: 'circle', label: '○ Kreis' },
  { id: 'square', label: '■ Quadrat' },
  { id: 'dash', label: '– Strich' },
  { id: 'arrow', label: '➤ Pfeil' }
] as const

export const orderedStyles = [
  { id: 'decimal', label: '1. 2. 3.' },
  { id: 'lower-alpha', label: 'a. b. c.' },
  { id: 'upper-alpha', label: 'A. B. C.' },
  { id: 'lower-roman', label: 'i. ii. iii.' },
  { id: 'upper-roman', label: 'I. II. III.' }
] as const

const known = new Set<string>([...bulletStyles, ...orderedStyles].map((s) => s.id))

/**
 * Die innerste Liste an der Schreibmarke. Bei Strg+A beginnt die Auswahl im Dokument selbst,
 * dann zählt der erste Absatz in der Auswahl.
 */
export function innerList(state: EditorState): { node: PMNode; pos: number } | null {
  let { $from } = state.selection
  if ($from.depth === 0) {
    let first = -1
    state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
      if (first >= 0) return false
      if (node.isTextblock) {
        first = pos + 1
        return false
      }
      return true
    })
    if (first < 0) return null
    $from = state.doc.resolve(first)
  }
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name === 'bulletList' || node.type.name === 'orderedList') return { node, pos: $from.before(depth) }
  }
  return null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    listStyle: {
      /** Ändert die Art der innersten Liste an der Schreibmarke */
      setListStyle: (style: string | null) => ReturnType
    }
  }
}

export const ListStyle = Extension.create({
  name: 'listStyle',

  addGlobalAttributes() {
    return [
      {
        types: ['bulletList', 'orderedList'],
        attributes: {
          listStyle: {
            default: null,
            parseHTML: (el) => {
              const value = el.getAttribute('data-list')
              return value && known.has(value) ? value : null
            },
            renderHTML: (attrs) => (attrs.listStyle ? { 'data-list': attrs.listStyle } : {})
          }
        }
      }
    ]
  },

  addCommands() {
    return {
      setListStyle:
        (style) =>
        ({ tr, state }) => {
          const list = innerList(state)
          if (!list) return false
          tr.setNodeMarkup(list.pos, undefined, { ...list.node.attrs, listStyle: style })
          return true
        }
    }
  }
})
