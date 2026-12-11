import { Extension } from '@tiptap/react'
import type { EditorState } from '@tiptap/pm/state'

// Absatzformat wie in Word: Zeilenabstand, Abstand davor/danach, Einzug und Formatvorlage.
// Die Werte hängen am Absatz (oder an der Überschrift) und stehen in der Datei.

export type StyleName = 'title' | 'subtitle' | 'nospace' | 'quote' | 'caption' | 'wordart'
export type BorderKind = 'box' | 'top' | 'bottom' | 'left' | 'right'

const borderKinds = ['box', 'top', 'bottom', 'left', 'right']
const hexColor = /^#[0-9a-f]{6}$/i

export const INDENT_PT = 36
export const MAX_INDENT = 8

const blocks = ['paragraph', 'heading']

type BlockFormat = {
  lineHeight?: number | null
  spaceBefore?: number | null
  spaceAfter?: number | null
  indent?: number
  indentRight?: number | null
  /** Erstzeileneinzug in Punkt, negativ = hängend */
  firstLine?: number | null
  tabs?: { at: number; kind: string }[] | null
  styleName?: StyleName | null
  /** Initiale: großer erster Buchstabe */
  dropCap?: boolean
  shading?: string | null
  border?: BorderKind | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphFormat: {
      /** Ändert das Format aller Absätze in der Auswahl */
      setBlockFormat: (format: BlockFormat) => ReturnType
      /** Rückt die Absätze in der Auswahl ein (+1) oder aus (-1) */
      changeIndent: (delta: number) => ReturnType
      /** Sortiert die Absätze in der Auswahl nach ihrem Text */
      sortBlocks: (descending: boolean) => ReturnType
    }
  }
}

const number = (value: string | null) => {
  const parsed = value ? parseFloat(value) : NaN
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Die Absätze, die sich sortieren lassen: Geschwister im selben Container (Dokument, Liste …).
 * Ein leerer Absatz am Ende, den der Editor nach Listen und Tabellen selbst anlegt, zählt nicht mit.
 */
export function sortableRange(state: EditorState) {
  const blocks: { pos: number; empty: boolean }[] = []
  const { from, to } = state.selection
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    blocks.push({ pos, empty: node.content.size === 0 })
    return false
  })
  while (blocks.length > 1 && blocks[blocks.length - 1].empty) blocks.pop()
  if (blocks.length < 2) return null
  const range = state.doc.resolve(blocks[0].pos + 1).blockRange(state.doc.resolve(blocks[blocks.length - 1].pos + 1))
  return range && range.endIndex - range.startIndex >= 2 ? range : null
}

export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',

  addGlobalAttributes() {
    return [
      {
        types: blocks,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => number(el.style.lineHeight),
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {})
          },
          spaceBefore: {
            default: null,
            parseHTML: (el) => number(el.style.marginTop),
            renderHTML: (attrs) => (attrs.spaceBefore != null ? { style: `margin-top: ${attrs.spaceBefore}pt` } : {})
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => number(el.style.marginBottom),
            renderHTML: (attrs) => (attrs.spaceAfter != null ? { style: `margin-bottom: ${attrs.spaceAfter}pt` } : {})
          },
          indent: {
            default: 0,
            // Auch Zwischenwerte: der Einzug lässt sich im Reiter Layout in cm einstellen
            parseHTML: (el) => Math.round(((number(el.style.marginLeft) ?? 0) / INDENT_PT) * 1000) / 1000,
            renderHTML: (attrs) => (attrs.indent ? { style: `margin-left: ${attrs.indent * INDENT_PT}pt` } : {})
          },
          indentRight: {
            default: null,
            parseHTML: (el) => number(el.style.marginRight),
            renderHTML: (attrs) => (attrs.indentRight ? { style: `margin-right: ${attrs.indentRight}pt` } : {})
          },
          firstLine: {
            default: null,
            parseHTML: (el) => number(el.style.textIndent),
            renderHTML: (attrs) => (typeof attrs.firstLine === 'number' && attrs.firstLine ? { style: `text-indent: ${attrs.firstLine}pt` } : {})
          },
          tabs: {
            default: null,
            parseHTML: (el) => {
              const list = (el.getAttribute('data-tabs') ?? '').split(';').filter(Boolean).map((t) => ({ at: Number(t.split(':')[0]), kind: t.split(':')[1] }))
              return list.length ? list : null
            },
            renderHTML: (attrs) => (Array.isArray(attrs.tabs) && attrs.tabs.length ? { 'data-tabs': attrs.tabs.map((t) => `${Number(t.at)}:${String(t.kind)}`).join(';') } : {})
          },
          shading: {
            default: null,
            parseHTML: (el) => {
              const value = el.style.backgroundColor
              const match = value.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
              if (match) return '#' + match.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')
              return hexColor.test(value) ? value : null
            },
            renderHTML: (attrs) => (attrs.shading && hexColor.test(attrs.shading) ? { style: `background-color: ${attrs.shading}` } : {})
          },
          border: {
            default: null,
            parseHTML: (el) => {
              const value = el.getAttribute('data-border')
              return value && borderKinds.includes(value) ? value : null
            },
            renderHTML: (attrs) => (attrs.border ? { 'data-border': attrs.border } : {})
          },
          dropCap: {
            default: false,
            parseHTML: (el) => el.getAttribute('data-dropcap') === 'true',
            renderHTML: (attrs) => (attrs.dropCap ? { 'data-dropcap': 'true' } : {})
          },
          styleName: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-style'),
            renderHTML: (attrs) => (attrs.styleName ? { 'data-style': attrs.styleName } : {})
          }
        }
      }
    ]
  },

  addCommands() {
    return {
      setBlockFormat:
        (format) =>
        ({ tr, state }) => {
          const { from, to } = state.selection
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (blocks.includes(node.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...format })
          })
          return true
        },

      sortBlocks:
        (descending) =>
        ({ tr, state }) => {
          const range = sortableRange(state)
          if (!range) return false
          const nodes = []
          for (let i = range.startIndex; i < range.endIndex; i++) nodes.push(range.parent.child(i))
          const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true })
          const sorted = [...nodes].sort((a, b) => (descending ? -1 : 1) * collator.compare(a.textContent, b.textContent))
          tr.replaceWith(range.start, range.end, sorted)
          return true
        },

      changeIndent:
        (delta) =>
        ({ tr, state }) => {
          const { from, to } = state.selection
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (!blocks.includes(node.type.name)) return
            const indent = Math.min(MAX_INDENT, Math.max(0, (node.attrs.indent ?? 0) + delta))
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent })
          })
          return true
        }
    }
  }
})
