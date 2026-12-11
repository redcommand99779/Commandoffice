import { Node, type Editor } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { SKIP } from './changes'

// Zitate, Beschriftungen, Index und Endnoten samt ihren Verzeichnissen.
// Nummern und Seitenzahlen stehen als Werte im Dokument und werden mit F9 neu berechnet.

export type Source = { id: string; author: string; title: string; year: string; publisher: string }
export const citeStyles = { apa: 'APA', mla: 'MLA', nummer: 'Nummern [1]' } as const
export type CiteStyle = keyof typeof citeStyles
export const listKinds = { figures: 'Abbildungsverzeichnis', tables: 'Tabellenverzeichnis', sources: 'Literaturverzeichnis', index: 'Index', endnotes: 'Endnoten' } as const
export type ListKind = keyof typeof listKinds

type Item = { text: string; page?: number }

export function sources(value: unknown): Source[] {
  if (!Array.isArray(value)) return []
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 200) : '')
  return value.slice(0, 500).map((s) => ({ id: text(s?.id), author: text(s?.author), title: text(s?.title), year: text(s?.year), publisher: text(s?.publisher) })).filter((s) => s.id)
}

export const styleOf = (value: unknown): CiteStyle => (value === 'mla' || value === 'nummer' ? value : 'apa')

function citeLabel(list: Source[], style: CiteStyle, id: string): string {
  const index = list.findIndex((s) => s.id === id)
  if (index < 0) return '(Quelle fehlt)'
  const source = list[index]
  const name = source.author.split(',')[0].trim() || source.title
  if (style === 'nummer') return `[${index + 1}]`
  if (style === 'mla') return `(${name})`
  return `(${[name, source.year].filter(Boolean).join(', ')})`
}

function sourceLine(source: Source, style: CiteStyle, index: number): string {
  const parts = style === 'mla' ? [source.author, source.title, source.publisher, source.year] : [source.author, source.year && `(${source.year})`, source.title, source.publisher]
  return (style === 'nummer' ? `[${index + 1}] ` : '') + parts.filter(Boolean).join('. ') + '.'
}

const roman = (n: number) => {
  const table: [number, string][] = [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  let out = ''
  for (const [value, sign] of table) while (n >= value) (out += sign), (n -= value)
  return out
}

const attr = (name: string, data: string, max: number) => ({
  default: '',
  parseHTML: (el: HTMLElement) => el.getAttribute(data)?.slice(0, max) ?? '',
  renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { [data]: String(attrs[name]) } : {})
})

export const Citation = Node.create({
  name: 'citation',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ source: attr('source', 'data-source', 60), label: attr('label', 'data-label', 200) }),
  parseHTML: () => [{ tag: 'span[data-source]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'citation' }, node.attrs.label || '(Zitat)'],
  renderText: ({ node }) => node.attrs.label
})

/** Unsichtbare Markierung: Dieses Stichwort kommt in den Index */
export const IndexMark = Node.create({
  name: 'indexMark',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ term: attr('term', 'data-index-term', 100) }),
  parseHTML: () => [{ tag: 'span[data-index-term]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'index-mark', title: `Indexeintrag: ${node.attrs.term}` }]
})

export const Endnote = Node.create({
  name: 'endnote',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ text: attr('text', 'data-endnote', 2000), label: attr('label', 'data-label', 12) }),
  parseHTML: () => [{ tag: 'sup[data-endnote]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['sup', { ...HTMLAttributes, class: 'endnote', title: node.attrs.text }, node.attrs.label || 'i']
})

function items(value: unknown): Item[] {
  try {
    const list = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(list)
      ? list.filter((i) => typeof i?.text === 'string').map((i) => ({ text: i.text.slice(0, 2200), page: Number.isFinite(i.page) ? i.page : undefined }))
      : []
  } catch {
    return []
  }
}

export const RefList = Node.create({
  name: 'refList',
  group: 'block',
  atom: true,
  addAttributes: () => ({
    kind: {
      default: 'figures',
      parseHTML: (el: HTMLElement) => (Object.hasOwn(listKinds, el.getAttribute('data-ref-list') ?? '') ? el.getAttribute('data-ref-list') : 'figures'),
      renderHTML: (attrs: Record<string, unknown>) => ({ 'data-ref-list': String(attrs.kind) })
    },
    items: { default: [] as Item[], parseHTML: (el: HTMLElement) => items(el.getAttribute('data-items')), renderHTML: (attrs: Record<string, unknown>) => ({ 'data-items': JSON.stringify(attrs.items) }) }
  }),
  parseHTML: () => [{ tag: 'div[data-ref-list]' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const list = items(node.attrs.items)
    return [
      'div',
      { ...HTMLAttributes, class: 'ref-list' },
      ['p', { class: 'toc-title' }, listKinds[node.attrs.kind as ListKind]],
      ...(list.length === 0
        ? [['p', { class: 'toc-empty' }, 'Noch keine Einträge. Mit F9 aktualisieren.']]
        : list.map((item) =>
            item.page === undefined
              ? ['p', { class: 'ref-line' }, item.text]
              : ['p', { class: 'toc-entry level-1' }, ['span', { class: 'toc-text' }, item.text], ['span', { class: 'toc-leader' }], ['span', { class: 'toc-page' }, String(item.page)]]
          ))
    ] as never
  }
})

const captionPattern = /^(Abbildung|Tabelle) (\d+)/

function find(editor: Editor, test: (node: PMNode) => boolean) {
  const list: { node: PMNode; pos: number }[] = []
  editor.state.doc.descendants((node, pos) => {
    if (test(node)) list.push({ node, pos })
  })
  return list
}

export const insertCaption = (editor: Editor, label: 'Abbildung' | 'Tabelle', text: string) => {
  // Hinter den ausgewählten Gegenstand oder an die Schreibmarke
  const { to } = editor.state.selection
  const $to = editor.state.doc.resolve(to)
  const at = $to.depth > 0 ? $to.after(1) : to
  editor
    .chain()
    .focus()
    .insertContentAt(at, { type: 'paragraph', attrs: { styleName: 'caption' }, content: [{ type: 'text', text: `${label} 1: ${text}` }] })
    .run()
}

export const hasList = (editor: Editor, kind: ListKind) => find(editor, (n) => n.type.name === 'refList' && n.attrs.kind === kind).length > 0

export const insertList = (editor: Editor, kind: ListKind) => editor.chain().focus().insertContent({ type: 'refList', attrs: { kind, items: [] } }).run()

/** Berechnet Nummern, Zitate und alle Verzeichnisse neu */
export function updateRefs(editor: Editor, pitch: number, zoom: number): void {
  const { doc } = editor.state
  const list = sources(doc.attrs.sources)
  const style = styleOf(doc.attrs.citeStyle)
  const tr = editor.state.tr
  const top = editor.view.dom.getBoundingClientRect().top
  const page = (pos: number) => {
    const y = editor.view.coordsAtPos(Math.min(pos + 1, doc.content.size)).top
    return Math.max(1, Math.floor((y - top) / (zoom / 100) / pitch) + 1)
  }

  // Beschriftungen neu durchzählen
  const counts = { Abbildung: 0, Tabelle: 0 }
  const captions: { label: 'Abbildung' | 'Tabelle'; item: Item }[] = []
  const renumber: { from: number; to: number; text: string }[] = []
  for (const { node, pos } of find(editor, (n) => n.type.name === 'paragraph' && n.attrs.styleName === 'caption')) {
    const match = node.textContent.match(captionPattern)
    if (!match) continue
    const label = match[1] as 'Abbildung' | 'Tabelle'
    const number = String(++counts[label])
    const from = pos + 1 + label.length + 1
    if (match[2] !== number) renumber.push({ from, to: from + match[2].length, text: number })
    captions.push({ label, item: { text: node.textContent.replace(captionPattern, `${label} ${number}`), page: page(pos) } })
  }

  for (const { node, pos } of find(editor, (n) => n.type.name === 'citation')) {
    const label = citeLabel(list, style, node.attrs.source)
    if (label !== node.attrs.label) tr.setNodeMarkup(pos, undefined, { ...node.attrs, label })
  }

  const notes = find(editor, (n) => n.type.name === 'endnote')
  notes.forEach(({ node, pos }, i) => {
    const label = roman(i + 1)
    if (label !== node.attrs.label) tr.setNodeMarkup(pos, undefined, { ...node.attrs, label })
  })

  const terms = new Map<string, Set<number>>()
  for (const { node, pos } of find(editor, (n) => n.type.name === 'indexMark' && n.attrs.term)) {
    const pages = terms.get(node.attrs.term) ?? new Set<number>()
    pages.add(page(pos))
    terms.set(node.attrs.term, pages)
  }

  for (const { node, pos } of find(editor, (n) => n.type.name === 'refList')) {
    const kind = node.attrs.kind as ListKind
    const next: Item[] =
      kind === 'figures' || kind === 'tables'
        ? captions.filter((c) => c.label === (kind === 'figures' ? 'Abbildung' : 'Tabelle')).map((c) => c.item)
        : kind === 'sources'
          ? (style === 'nummer' ? list : [...list].sort((a, b) => a.author.localeCompare(b.author, 'de'))).map((s, i) => ({ text: sourceLine(s, style, i) }))
          : kind === 'endnotes'
            ? notes.map(({ node: note }, i) => ({ text: `${roman(i + 1)}  ${note.attrs.text}` }))
            : [...terms].sort(([a], [b]) => a.localeCompare(b, 'de')).map(([term, pages]) => ({ text: `${term}  ${[...pages].join(', ')}` }))
    if (JSON.stringify(next) !== JSON.stringify(node.attrs.items)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, items: next })
  }

  // Textänderungen zuletzt und von hinten, damit die Stellen oben gültig bleiben
  for (const change of renumber.reverse()) tr.insertText(change.text, tr.mapping.map(change.from), tr.mapping.map(change.to))
  if (tr.docChanged) editor.view.dispatch(tr.setMeta(SKIP, true))
}

export function insertEndnote(editor: Editor, text: string) {
  editor.chain().focus().insertContent({ type: 'endnote', attrs: { text, label: 'i' } }).run()
  // Das Verzeichnis der Endnoten gehört ans Ende
  if (!hasList(editor, 'endnotes')) editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'refList', attrs: { kind: 'endnotes', items: [] } })
}
