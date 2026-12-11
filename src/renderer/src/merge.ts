import { Node, type Editor, type JSONContent } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

// Seriendruck: Die Empfängerliste hängt am Dokument, die Felder stehen im Text.

export type MergeData = { columns: string[]; rows: string[][] }

export const standardColumns = ['Anrede', 'Vorname', 'Nachname', 'Straße', 'PLZ', 'Ort', 'E-Mail']
export const ADDRESS = '#adresse'
export const GREETING = '#gruss'
const MAX_ROWS = 2000
const MAX_COLUMNS = 30

export function mergeData(value: unknown): MergeData | null {
  const v = value as MergeData | null
  if (!v || !Array.isArray(v.columns) || !Array.isArray(v.rows)) return null
  const columns = v.columns.slice(0, MAX_COLUMNS).map((c) => String(c).slice(0, 60))
  if (!columns.length) return null
  const rows = v.rows.slice(0, MAX_ROWS).map((row) => columns.map((_, i) => String((Array.isArray(row) && row[i]) || '').slice(0, 300)))
  return { columns, rows }
}

/** Liest eine Liste mit Semikolon, Komma oder Tabulator; die erste Zeile nennt die Spalten */
export function parseCsv(text: string): MergeData | null {
  const clean = text.replace(/^\uFEFF/, '')
  const first = clean.slice(0, clean.indexOf('\n') + 1 || undefined)
  const separator = [';', '\t', ','].reduce((best, s) => (first.split(s).length > first.split(best).length ? s : best), ';')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (clean[i + 1] === '"') (cell += '"'), i++
      else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === separator) row.push(cell), (cell = '')
    else if (c === '\n') row.push(cell), rows.push(row), (row = []), (cell = '')
    else if (c !== '\r') cell += c
  }
  if (cell !== '' || row.length) row.push(cell), rows.push(row)
  const [columns, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''))
  return columns ? mergeData({ columns: columns.map((c) => c.trim()), rows: body }) : null
}

const lookup = (data: MergeData, row: string[]) => (name: string) => row[data.columns.findIndex((c) => c.toLowerCase() === name.toLowerCase())]?.trim() ?? ''

/** Der Text eines Feldes für einen Empfänger; Zeilen sind mit \n getrennt */
export function fieldValue(data: MergeData, index: number, field: string): string {
  const row = data.rows[index]
  if (!row) return ''
  const get = lookup(data, row)
  if (field === ADDRESS) {
    return [[get('Anrede'), get('Vorname'), get('Nachname')], [get('Straße')], [get('PLZ'), get('Ort')]]
      .map((line) => line.filter(Boolean).join(' '))
      .filter(Boolean)
      .join('\n')
  }
  if (field === GREETING) {
    const name = get('Nachname')
    if (name && get('Anrede') === 'Frau') return `Sehr geehrte Frau ${name},`
    if (name && get('Anrede') === 'Herr') return `Sehr geehrter Herr ${name},`
    return 'Sehr geehrte Damen und Herren,'
  }
  return get(field)
}

export const fieldLabel = (field: string) => (field === ADDRESS ? 'Adressblock' : field === GREETING ? 'Grußzeile' : field)

const key = new PluginKey<number | null>('mergeField')

/** Welcher Empfänger gerade im Text zu sehen ist, null = die Feldnamen */
export const previewRecord = (editor: Editor) => key.getState(editor.state) ?? null
export const showRecord = (editor: Editor, index: number | null) => editor.view.dispatch(editor.state.tr.setMeta(key, { index }))

export const MergeField = Node.create({
  name: 'mergeField',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({
    field: { default: '', parseHTML: (el) => el.getAttribute('data-merge-field')?.slice(0, 60) ?? '', renderHTML: (attrs) => ({ 'data-merge-field': attrs.field }) }
  }),
  parseHTML: () => [{ tag: 'span[data-merge-field]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', HTMLAttributes, `«${fieldLabel(node.attrs.field)}»`],
  renderText: ({ node }) => `«${fieldLabel(node.attrs.field)}»`,

  addNodeView: () => ({ node, decorations }) => {
    const dom = document.createElement('span')
    dom.className = 'merge-field'
    const draw = (current: typeof node, list: typeof decorations) => {
      const shown = list.find((d) => typeof d.spec.text === 'string')?.spec.text as string | undefined
      dom.textContent = shown ?? `«${fieldLabel(current.attrs.field)}»`
    }
    draw(node, decorations)
    return {
      dom,
      update: (next, list) => {
        if (next.type !== node.type) return false
        draw(next, list)
        return true
      }
    }
  },

  addProseMirrorPlugins: () => [
    new Plugin<number | null>({
      key,
      state: {
        init: () => null,
        apply: (tr, old) => (tr.getMeta(key) ? (tr.getMeta(key).index as number | null) : old)
      },
      props: {
        decorations: (state) => {
          const index = key.getState(state)
          const data = mergeData(state.doc.attrs.merge)
          if (index == null || !data) return null
          const list: Decoration[] = []
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'mergeField') return
            const text = fieldValue(data, index, node.attrs.field)
            list.push(Decoration.node(pos, pos + node.nodeSize, {}, { text }))
          })
          return DecorationSet.create(state.doc, list)
        }
      }
    })
  ]
})

/** Ein Dokument mit einem Brief je Empfänger, durch Seitenumbrüche getrennt */
export function mergedDocument(doc: JSONContent, data: MergeData): JSONContent {
  const fill = (node: JSONContent, row: number): JSONContent[] => {
    if (node.type === 'mergeField') {
      const lines = fieldValue(data, row, node.attrs?.field ?? '').split('\n')
      return lines.flatMap((line, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...(line ? [{ type: 'text', text: line, marks: node.marks }] : [])])
    }
    return [node.content ? { ...node, content: node.content.flatMap((child) => fill(child, row)) } : node]
  }
  const content = data.rows.flatMap((_, row) => [...(row ? [{ type: 'pageBreak' }] : []), ...(doc.content ?? []).flatMap((child) => fill(child, row))])
  return { type: 'doc', attrs: { ...doc.attrs, merge: null }, content }
}
