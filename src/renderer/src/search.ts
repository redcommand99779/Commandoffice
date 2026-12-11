import { Extension, type Editor } from '@tiptap/react'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

type Match = { from: number; to: number }
type SearchState = { term: string; matchCase: boolean; matches: Match[]; index: number }
type Change = { term?: string; matchCase?: boolean; after?: number; step?: number }

const key = new PluginKey<SearchState>('search')

function findMatches(doc: Node, term: string, matchCase: boolean): Match[] {
  if (!term) return []
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi')
  const matches: Match[] = []

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    // Ein Zeichen pro Position, damit auch Treffer über Formatgrenzen hinweg passen
    const text = node.textBetween(0, node.content.size, '', '￼')
    for (const found of text.matchAll(pattern)) {
      const from = pos + 1 + found.index
      matches.push({ from, to: from + found[0].length })
    }
    return false
  })
  return matches
}

export const Search = Extension.create({
  name: 'search',
  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key,
        state: {
          init: () => ({ term: '', matchCase: false, matches: [], index: 0 }),
          apply(tr, previous) {
            const change: Change | undefined = tr.getMeta(key)
            if (!change && !tr.docChanged) return previous

            const term = change?.term ?? previous.term
            const matchCase = change?.matchCase ?? previous.matchCase
            const matches = findMatches(tr.doc, term, matchCase)

            let index = previous.index + (change?.step ?? 0)
            // Ab der Stelle weitersuchen, sonst wieder beim ersten Treffer beginnen
            if (change?.after !== undefined) index = Math.max(0, matches.findIndex((m) => m.from >= change.after!))
            const count = matches.length
            index = count ? ((index % count) + count) % count : 0

            return { term, matchCase, matches, index }
          }
        },
        props: {
          decorations(state) {
            const { matches, index } = key.getState(state)!
            return DecorationSet.create(
              state.doc,
              matches.map((match, i) =>
                Decoration.inline(match.from, match.to, {
                  class: i === index ? 'search-match search-current' : 'search-match'
                })
              )
            )
          }
        }
      })
    ]
  }
})

export const getSearch = (state: EditorState) => key.getState(state)!

function send(editor: Editor, change: Change) {
  editor.view.dispatch(editor.state.tr.setMeta(key, change))
}

export const setSearch = (editor: Editor, term: string, matchCase: boolean) =>
  send(editor, { term, matchCase, after: editor.state.selection.from })

export const moveSearch = (editor: Editor, step: number) => send(editor, { step })

export function replaceCurrent(editor: Editor, replacement: string) {
  const { matches, index } = getSearch(editor.state)
  const match = matches[index]
  if (!match) return
  const tr = editor.state.tr.insertText(replacement, match.from, match.to)
  editor.view.dispatch(tr.setMeta(key, { after: match.from + replacement.length }))
}

export function replaceAll(editor: Editor, replacement: string) {
  const { matches } = getSearch(editor.state)
  if (!matches.length) return
  const tr = editor.state.tr
  // Von hinten nach vorn, damit sich die vorderen Positionen nicht verschieben
  for (const match of [...matches].reverse()) tr.insertText(replacement, match.from, match.to)
  editor.view.dispatch(tr)
}
