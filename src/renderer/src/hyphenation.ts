import { Extension, type Editor } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { hyphenateSync } from 'hyphen/de'

// Silbentrennung: Die weichen Trennzeichen stehen nur in der Anzeige. Text, Suche, Wortzählung und
// gespeicherte Datei bleiben unverändert.

const SOFT = '­'
const key = new PluginKey<DecorationSet>('hyphenation')
const cache = new WeakMap<PMNode, number[]>()

/** Stellen im Text, an denen getrennt werden darf (Abstand vom Anfang) */
function breaks(node: PMNode): number[] {
  let found = cache.get(node)
  if (found) return found
  found = []
  const text = node.text!
  const marked = hyphenateSync(text, { hyphenChar: SOFT })
  for (let i = 0, original = 0; i < marked.length; i++) {
    if (marked[i] === SOFT && text[original] !== SOFT) found.push(original)
    else original++
  }
  cache.set(node, found)
  return found
}

function decorate(doc: PMNode): DecorationSet {
  const list: Decoration[] = []
  doc.descendants((node, pos, parent) => {
    // Überschriften werden wie in Word nicht getrennt
    if (!node.isText || parent?.type.name !== 'paragraph') return
    for (const offset of breaks(node)) {
      list.push(
        Decoration.widget(pos + offset, () => document.createTextNode(SOFT), { side: -1, key: 'shy', marks: node.marks, ignoreSelection: true })
      )
    }
  })
  return DecorationSet.create(doc, list)
}

export const Hyphenation = Extension.create<object, { enabled: boolean }>({
  name: 'hyphenation',
  addStorage: () => ({ enabled: false }),
  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old, _before, state) => {
            if (!tr.docChanged && !tr.getMeta(key)) return old
            return storage.enabled ? decorate(state.doc) : DecorationSet.empty
          }
        },
        props: { decorations: (state) => key.getState(state) }
      })
    ]
  }
})

export function setHyphenation(editor: Editor, enabled: boolean): void {
  const storage = (editor.storage as unknown as Record<string, { enabled: boolean }>).hyphenation
  if (storage.enabled === enabled) return
  storage.enabled = enabled
  editor.view.dispatch(editor.state.tr.setMeta(key, true).setMeta('addToHistory', false))
}
