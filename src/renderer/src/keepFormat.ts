// Wie in Word bleibt eine eingestellte Schrift erhalten: beim Klick an die Stelle, an der man schon schreibt,
// und in leeren Zeilen, auch wenn man sie verlässt und später wiederkommt.
import { Extension } from '@tiptap/react'
import { Mark } from '@tiptap/pm/model'
import { Plugin, type EditorState, type Transaction } from '@tiptap/pm/state'

/** Diese Markierungen gehören zum Text, nicht zur Schrift */
const notFormatting = ['link', 'comment', 'insertion', 'deletion', 'code']

function parse(text: string | null): object[] | null {
  try {
    const value = JSON.parse(text ?? 'null')
    return Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function restore(state: EditorState, stored: object[]): readonly Mark[] | null {
  try {
    return stored.map((json) => Mark.fromJSON(state.schema, json))
  } catch {
    return null
  }
}

export const KeepFormat = Extension.create({
  name: 'keepFormat',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          // Die Schrift einer leeren Zeile
          emptyMarks: {
            default: null,
            parseHTML: (element) => parse(element.getAttribute('data-empty-marks')),
            renderHTML: (attributes) => (attributes.emptyMarks ? { 'data-empty-marks': JSON.stringify(attributes.emptyMarks) } : {})
          }
        }
      }
    ]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(transactions, oldState, newState): Transaction | null {
          const { selection } = newState
          if (!selection.empty) return null
          const { $from } = selection
          const block = $from.parent
          const remembered = block.attrs.emptyMarks as object[] | null | undefined
          if (remembered === undefined) return null

          const changed = transactions.some((tr) => tr.docChanged)
          let marks = newState.storedMarks
          // Nur dorthin geklickt, wo die Schreibmarke schon stand: Die Wahl bleibt
          if (!marks && !changed && oldState.storedMarks && oldState.selection.eq(selection)) marks = oldState.storedMarks

          let attribute = remembered
          if (block.content.size > 0) attribute = null
          else {
            // Gerade leer gelöscht: die Schrift des gelöschten Textes übernehmen
            const before = oldState.selection.$from.parent
            if (!marks && changed && before.isTextblock && before.firstChild?.isText) marks = before.firstChild.marks
            if (!marks && remembered) marks = restore(newState, remembered)
            if (marks) attribute = marks.filter((mark) => !notFormatting.includes(mark.type.name)).map((mark) => mark.toJSON())
          }

          let tr: Transaction | null = null
          if (JSON.stringify(attribute) !== JSON.stringify(remembered))
            tr = newState.tr.setNodeMarkup($from.before(), undefined, { ...block.attrs, emptyMarks: attribute }).setMeta('addToHistory', false)
          // Jede Änderung am Dokument verwirft die gemerkte Wahl, deshalb danach neu setzen
          if (marks && (tr || marks !== newState.storedMarks)) tr = (tr ?? newState.tr).setStoredMarks(marks)
          return tr
        }
      })
    ]
  }
})
