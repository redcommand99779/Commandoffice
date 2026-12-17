import { Extension, Node } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { FormattedImage } from './image'
import { TableKit } from '@tiptap/extension-table'
import { MediaEvents } from './media'
import { ParagraphFormat } from './paragraph'
import { ListStyle } from './lists'
import { TableOfContents } from './toc'
import { Search } from './search'
import { Footnote } from './footnotes'
import { ColumnSection } from './columns'
import { TableFormat } from './tables'
import { Comment } from './comments'
import { insertPageBreak } from './insertables'
import { Hyphenation } from './hyphenation'
import { Bookmark, CrossRef } from './crossrefs'
import { FootnoteLayout } from './footnoteLayout'
import { TabStops } from './tabStops'
import { KeepFormat } from './keepFormat'
import { InkDocument } from './ink'
import { MergeField } from './merge'
import { Control } from './controls'
import { TextEffects } from './textEffects'
import { Deletion, Insertion, TrackChanges } from './changes'
import { Citation, Endnote, IndexMark, RefList } from './refs'
import { LineShape, Shape } from './shapes'

// Wie in Word setzt die Tab-Taste einen Tabulator. In Listen rückt sie die Ebene ein.
const TabKey = Extension.create({
  name: 'tabKey',
  // Niedriger als die Listen, damit diese die Tab-Taste zuerst bekommen
  priority: 50,
  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (!this.editor.isActive('listItem')) this.editor.commands.insertContent('\t')
        return true
      }
    }
  }
})

// Erzwingt, dass der Text auf der nächsten Seite weitergeht (Strg+Enter)
const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      // Spaltenumbruch statt Seitenumbruch
      column: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-column') === 'true',
        renderHTML: (attrs) => (attrs.column ? { 'data-column': 'true' } : {})
      },
      // Abschnittsumbruch: ab hier können eigene Kopf- und Fußzeilen gelten (sections.ts)
      section: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-section') === 'true',
        renderHTML: (attrs) => (attrs.section ? { 'data-section': 'true' } : {})
      },
      header: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-header')?.slice(0, 200) ?? null,
        renderHTML: (attrs) => (typeof attrs.header === 'string' ? { 'data-header': attrs.header } : {})
      },
      footer: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-footer')?.slice(0, 200) ?? null,
        renderHTML: (attrs) => (typeof attrs.footer === 'string' ? { 'data-footer': attrs.footer } : {})
      }
    }
  },
  parseHTML: () => [{ tag: 'div[data-page-break]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, 'data-page-break': '' }],
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => insertPageBreak(this.editor) }
  }
})

export const extensions = [
  InkDocument,
  MergeField,
  Control,
  Citation,
  Endnote,
  IndexMark,
  RefList,
  Insertion,
  Deletion,
  TrackChanges,
  StarterKit.configure({
    // Der Dokumentknoten kommt aus ink.ts, er trägt die Zeichnungen
    document: false,
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false }
  }),
  TextStyleKit,
  TextEffects,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Highlight.configure({ multicolor: true }),
  Subscript,
  Superscript,
  ParagraphFormat,
  ListStyle,
  FormattedImage,
  TableFormat,
  TableKit.configure({ table: { resizable: true } }),
  PageBreak,
  TableOfContents,
  Footnote,
  ColumnSection,
  Comment,
  Hyphenation,
  Bookmark,
  CrossRef,
  FootnoteLayout,
  TabStops,
  Shape,
  LineShape,
  MediaEvents,
  Search,
  KeepFormat,
  TabKey
]
