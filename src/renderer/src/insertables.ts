import type { Editor } from '@tiptap/react'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'

// Dinge, die sich einfügen lassen: Datum, Symbole, Trennlinie, leere Seite. Menüband und Befehlssuche teilen sie.

export const symbols = [
  '€', '£', '¥', '$', '©', '®', '™', '°', '±', '×', '÷', '≤', '≥', '≠', '≈', '∞',
  '→', '←', '↑', '↓', '↔', '⇒', '✓', '✗', '§', '¶', '†', '‡', '•', '…', '–', '—',
  '„', '“', '”', '‚', '‘', '’', '«', '»', '½', '¼', '¾', '‰', 'µ', 'α', 'β', 'γ',
  'δ', 'π', 'Σ', 'Ω', '²', '³', '√', '∑', '★', '☆', '♥', '☺', '☎', '✉', '☀', '♪'
]

export type DateFormat = { id: string; format: (date: Date) => string }

const de = (options: Intl.DateTimeFormatOptions) => (date: Date) => new Intl.DateTimeFormat('de-DE', options).format(date)

export const dateFormats: DateFormat[] = [
  { id: 'kurz', format: de({ day: '2-digit', month: '2-digit', year: 'numeric' }) },
  { id: 'lang', format: de({ day: 'numeric', month: 'long', year: 'numeric' }) },
  { id: 'wochentag', format: de({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) },
  { id: 'uhrzeit', format: de({ hour: '2-digit', minute: '2-digit' }) },
  { id: 'datum-uhrzeit', format: de({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
]

export const insertText = (editor: Editor, text: string) => editor.chain().focus().insertContent(text).run()

export const insertDate = (editor: Editor, format: DateFormat, now = new Date()) => insertText(editor, format.format(now))

export const insertRule = (editor: Editor) => editor.chain().focus().setHorizontalRule().run()

/**
 * Seiten-, Spalten- oder Abschnittsumbruch. Danach steht die Schreibmarke hinter dem Umbruch;
 * bliebe er ausgewählt, würde das nächste Zeichen ihn ersetzen.
 */
export const insertPageBreak = (editor: Editor, column = false, section = false) =>
  editor
    .chain()
    .focus()
    .insertContent({ type: 'pageBreak', attrs: { column, section } })
    .command(({ tr, state }) => {
      const { selection } = tr
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'pageBreak') return true
      const after = selection.to
      if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, state.schema.nodes.paragraph.create())
      tr.setSelection(TextSelection.create(tr.doc, after + 1))
      return true
    })
    .run()

/** Eine leere Seite: Seitenumbruch, ein leerer Absatz, Seitenumbruch */
export const insertBlankPage = (editor: Editor) =>
  editor
    .chain()
    .focus()
    .insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }, { type: 'pageBreak' }])
    .run()
