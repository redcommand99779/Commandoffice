import { Node, type Editor } from '@tiptap/react'
import { Plugin } from '@tiptap/pm/state'

// Inhaltsverzeichnis: Ein Block, der die Überschriften mit ihren Seitenzahlen auflistet.
// Die Einträge stehen als Daten im Dokument und werden mit „Aktualisieren“ neu berechnet.

export type TocEntry = { level: number; text: string; page: number }

const parseEntries = (value: string | null): TocEntry[] => {
  try {
    const list = JSON.parse(value ?? '[]')
    return Array.isArray(list)
      ? list
          .filter((e) => e && typeof e.text === 'string' && [1, 2, 3].includes(e.level) && Number.isFinite(e.page))
          .map((e) => ({ level: e.level, text: e.text.slice(0, 300), page: Math.max(1, Math.floor(e.page)) }))
      : []
  } catch {
    return []
  }
}

export const TableOfContents = Node.create({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      entries: {
        default: [] as TocEntry[],
        parseHTML: (el) => parseEntries(el.getAttribute('data-entries')),
        renderHTML: (attrs) => ({ 'data-entries': JSON.stringify(attrs.entries) })
      },
      levels: {
        default: 3,
        parseHTML: (el) => Math.min(3, Math.max(1, Number(el.getAttribute('data-levels')) || 3)),
        renderHTML: (attrs) => ({ 'data-levels': String(attrs.levels) })
      }
    }
  },

  parseHTML: () => [{ tag: 'div[data-toc]' }],

  renderHTML({ node, HTMLAttributes }) {
    const entries = node.attrs.entries as TocEntry[]
    return [
      'div',
      { ...HTMLAttributes, 'data-toc': '', class: 'toc' },
      ['p', { class: 'toc-title' }, 'Inhaltsverzeichnis'],
      ...(entries.length === 0
        ? [['p', { class: 'toc-empty' }, 'Keine Überschriften gefunden. Formatiere Text als Überschrift 1 bis 3 und aktualisiere das Verzeichnis.']]
        : entries.map((entry, index) => [
            'p',
            { class: `toc-entry level-${entry.level}`, 'data-index': String(index) },
            ['span', { class: 'toc-text' }, entry.text],
            ['span', { class: 'toc-leader' }],
            ['span', { class: 'toc-page' }, String(entry.page)]
          ]))
    ] as never
  },

  // Strg+Klick auf einen Eintrag springt zur Überschrift
  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            click: (_view, event) => {
              const entry = (event.target as HTMLElement).closest?.('.toc-entry') as HTMLElement | null
              if (!entry || !(event as MouseEvent).ctrlKey) return false
              const block = entry.closest('[data-toc]')
              const max = Number(block?.getAttribute('data-levels')) || 3
              const index = Number(entry.dataset.index)
              const heading = headings(editor, max)[index]
              if (!heading) return false
              editor.chain().focus().setTextSelection(heading.pos + 1).run()
              const dom = editor.view.nodeDOM(heading.pos)
              if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'start' })
              return true
            }
          }
        }
      })
    ]
  }
})

type Heading = { level: number; text: string; pos: number }

function headings(editor: Editor, maxLevel: number): Heading[] {
  const list: Heading[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading' && node.attrs.level <= maxLevel && node.textContent.trim()) {
      list.push({ level: node.attrs.level, text: node.textContent.trim(), pos })
    }
  })
  return list
}

function tocPositions(editor: Editor): number[] {
  const positions: number[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'tableOfContents') positions.push(pos)
  })
  return positions
}

export const hasToc = (editor: Editor) => tocPositions(editor).length > 0

/** Berechnet alle Verzeichnisse neu. Liefert true, wenn sich etwas geändert hat. */
function refreshOnce(editor: Editor, pitch: number, zoom: number): boolean {
  const positions = tocPositions(editor)
  if (positions.length === 0) return false
  const top = editor.view.dom.getBoundingClientRect().top
  const tr = editor.state.tr
  let changed = false

  for (const pos of positions) {
    const node = editor.state.doc.nodeAt(pos)!
    const entries: TocEntry[] = headings(editor, node.attrs.levels).map((heading) => {
      const dom = editor.view.nodeDOM(heading.pos)
      const y = dom instanceof HTMLElement ? dom.getBoundingClientRect().top : top
      return { level: heading.level, text: heading.text, page: Math.max(1, Math.floor((y - top) / (zoom / 100) / pitch) + 1) }
    })
    if (JSON.stringify(entries) !== JSON.stringify(node.attrs.entries)) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, entries })
      changed = true
    }
  }
  if (changed) editor.view.dispatch(tr)
  return changed
}

/**
 * Aktualisiert die Verzeichnisse. Ein längeres Verzeichnis schiebt den Text nach hinten,
 * darum wird nach jedem Durchgang neu gemessen, bis die Seitenzahlen stimmen.
 */
export async function updateToc(editor: Editor, pitch: number, zoom: number): Promise<void> {
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  for (let pass = 0; pass < 4; pass++) {
    if (!refreshOnce(editor, pitch, zoom)) return
    await frame()
  }
}

export function insertToc(editor: Editor, levels: 1 | 2 | 3) {
  editor.chain().focus().insertContent({ type: 'tableOfContents', attrs: { levels, entries: [] } }).run()
}

export function removeToc(editor: Editor) {
  const positions = tocPositions(editor)
  if (positions.length === 0) return
  const tr = editor.state.tr
  for (const pos of [...positions].reverse()) tr.delete(pos, pos + editor.state.doc.nodeAt(pos)!.nodeSize)
  editor.view.dispatch(tr)
}
