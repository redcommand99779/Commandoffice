import { Extension, Mark, type Editor, type JSONContent } from '@tiptap/react'
import type { Mark as PMMark, Node as PMNode } from '@tiptap/pm/model'
import { Fragment } from '@tiptap/pm/model'
import { Plugin, TextSelection, type Transaction } from '@tiptap/pm/state'
import { Mapping, ReplaceStep } from '@tiptap/pm/transform'
import { ALLOW } from './controls'

// „Änderungen nachverfolgen“: Eingefügter Text wird markiert, gelöschter bleibt durchgestrichen stehen,
// bis man ihn annimmt oder ablehnt. Verfolgt werden Textänderungen, nicht Formatierung oder Aufbau.

/** Transaktionen mit diesem Kennzeichen werden nicht verfolgt */
export const SKIP = 'noTrack'

const changeMark = (name: 'insertion' | 'deletion', value: 'insert' | 'delete') =>
  Mark.create({
    name,
    inclusive: false,
    parseHTML: () => [{ tag: `span[data-change="${value}"]` }],
    renderHTML: () => ['span', { 'data-change': value }, 0]
  })

export const Insertion = changeMark('insertion', 'insert')
export const Deletion = changeMark('deletion', 'delete')

export const tracking = (editor: Editor) => !!editor.state.doc.attrs.tracking
export const setTracking = (editor: Editor, on: boolean) => editor.view.dispatch(editor.state.tr.setDocAttribute('tracking', on || null))

export const TrackChanges = Extension.create({
  name: 'trackChanges',
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction(transactions, oldState, newState) {
        if (!newState.doc.attrs.tracking || !transactions.some((t) => t.docChanged)) return null
        // Rückgängig, Aktualisieren von Feldern und Formulareingaben sind keine Änderungen am Text
        if (transactions.some((t) => t.getMeta('history$') || t.getMeta(SKIP) || t.getMeta(ALLOW) || t.getMeta('addToHistory') === false)) return null
        const { insertion, deletion } = newState.schema.marks
        const steps = transactions.flatMap((t: Transaction) => t.steps.map((step, i) => ({ step, doc: t.docs[i] })))
        const tr = newState.tr
        const removed: { at: number; content: Fragment; cursorBefore: boolean }[] = []

        steps.forEach(({ step, doc }, index) => {
          if (!(step instanceof ReplaceStep)) return
          const { from, to, slice } = step
          const $from = doc.resolve(from)
          const old = to > from && $from.sameParent(doc.resolve(to)) && $from.parent.inlineContent ? $from.parent.content.cut($from.parentOffset, doc.resolve(to).parentOffset) : null
          // Ein ausgetauschtes Bild oder Feld ist eine Eigenschaft, kein neuer Text
          const only = old?.childCount === 1 && slice.content.childCount === 1 ? old.firstChild! : null
          if (only && !only.isText && only.type === slice.content.firstChild!.type) return

          const later = new Mapping(steps.slice(index + 1).map((s) => s.step.getMap()))
          const start = later.map(from, -1)
          if (slice.size) {
            const end = later.map(from + slice.size, 1)
            tr.addMark(start, end, insertion.create())
            tr.removeMark(start, end, deletion)
          }
          const keep: PMNode[] = []
          old?.forEach((node) => {
            // Eigene Einfügungen verschwinden wirklich
            if (!insertion.isInSet(node.marks)) keep.push(node.mark(deletion.create().addToSet(node.marks)))
          })
          const { selection } = oldState
          if (keep.length) removed.push({ at: start, content: Fragment.from(keep), cursorBefore: !slice.size && !(selection.empty && selection.head === from) })
        })

        for (const change of removed.sort((a, b) => b.at - a.at)) {
          tr.insert(change.at, change.content)
          // Nach der Rücktaste steht die Schreibmarke vor dem gestrichenen Zeichen, sonst ginge es nie weiter
          if (change.cursorBefore) tr.setSelection(TextSelection.create(tr.doc, change.at))
        }
        return tr.docChanged ? tr.setMeta(SKIP, true) : null
      }
    })
  ]
})

export type Change = { from: number; to: number; type: 'insertion' | 'deletion' }

/** Zusammenhängende Änderungen im Dokument, in Reihenfolge */
export function changes(doc: PMNode): Change[] {
  const list: Change[] = []
  doc.descendants((node, pos) => {
    if (!node.isInline) return
    const mark = node.marks.find((m: PMMark) => m.type.name === 'insertion' || m.type.name === 'deletion')
    if (!mark) return
    const type = mark.type.name as Change['type']
    const last = list[list.length - 1]
    if (last && last.type === type && last.to === pos) last.to = pos + node.nodeSize
    else list.push({ from: pos, to: pos + node.nodeSize, type })
  })
  return list
}

export const changeAt = (editor: Editor) => {
  const { from } = editor.state.selection
  return changes(editor.state.doc).find((c) => from >= c.from && from <= c.to) ?? null
}

/** Annehmen oder ablehnen: ohne Angabe alle Änderungen */
export function resolveChanges(editor: Editor, accept: boolean, only?: Change) {
  const list = only ? [only] : changes(editor.state.doc)
  const { insertion, deletion } = editor.schema.marks
  const drop = accept ? 'deletion' : 'insertion'
  const tr = editor.state.tr.setMeta(SKIP, true)
  for (const change of list.filter((c) => c.type !== drop)) tr.removeMark(change.from, change.to, accept ? insertion : deletion)
  for (const change of list.filter((c) => c.type === drop).reverse()) tr.delete(change.from, change.to)
  if (tr.docChanged) editor.view.dispatch(tr)
}

export function gotoChange(editor: Editor, direction: 1 | -1) {
  const list = changes(editor.state.doc)
  if (!list.length) return
  const { from, to } = editor.state.selection
  const next = direction > 0 ? (list.find((c) => c.from >= to) ?? list[0]) : ([...list].reverse().find((c) => c.to <= from) ?? list[list.length - 1])
  editor.chain().focus().setTextSelection({ from: next.from, to: next.to }).scrollIntoView().run()
}

// ---------- Vergleichen ----------

/** Längste gemeinsame Folge: Paare der Stellen, die in beiden Listen gleich sind */
function common<T>(a: T[], b: T[], same: (x: T, y: T) => boolean): [number, number][] {
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) table[i][j] = same(a[i], b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  const pairs: [number, number][] = []
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (same(a[i], b[j])) pairs.push([i++, j++])
    else if (table[i + 1][j] >= table[i][j + 1]) i++
    else j++
  }
  return pairs
}

// Nur Zeichen und Felder in der Zeile tragen Markierungen, keine Blöcke wie Bilder oder Umbrüche
const inline = new Set(['text', 'hardBreak', 'mergeField', 'control', 'citation', 'indexMark', 'endnote', 'footnote', 'bookmark', 'crossRef'])
const withMark = (node: JSONContent, type: string): JSONContent =>
  inline.has(node.type!)
    ? { ...node, marks: [...(node.marks ?? []), { type }] }
    : node.content
      ? { ...node, content: node.content.map((child) => withMark(child, type)) }
      : node

/** Text in Wörter und Zwischenräume zerlegen, damit nur das Geänderte markiert wird */
const tokens = (nodes: JSONContent[]): JSONContent[] =>
  nodes.flatMap((node) => (node.type === 'text' ? (node.text!.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []).map((text) => ({ ...node, text })) : [node]))

const plain = (node: JSONContent): string => node.text ?? (node.content ?? []).map(plain).join('')

function mergeText(before: JSONContent[], after: JSONContent[]): JSONContent[] {
  const a = tokens(before)
  const b = tokens(after)
  // Sehr lange Absätze nicht Wort für Wort vergleichen, das würde zu viel Speicher brauchen
  if (a.length * b.length > 4_000_000) return [...before.map((n) => withMark(n, 'deletion')), ...after.map((n) => withMark(n, 'insertion'))]
  const pairs = common(a, b, (x, y) => x.type === y.type && (x.type === 'text' ? x.text === y.text : JSON.stringify(x) === JSON.stringify(y)))
  const out: JSONContent[] = []
  let i = 0
  let j = 0
  for (const [x, y] of [...pairs, [a.length, b.length]]) {
    while (i < x) out.push(withMark(a[i++], 'deletion'))
    while (j < y) out.push(withMark(b[j++], 'insertion'))
    if (y < b.length) {
      out.push(b[y])
      i++
      j++
    }
  }
  return out
}

const textBlock = (node: JSONContent) => node.type === 'paragraph' || node.type === 'heading'

/** Das geänderte Dokument mit allen Unterschieden zum Original als nachverfolgte Änderungen */
export function compareDocuments(original: JSONContent, revised: JSONContent): JSONContent {
  const a = original.content ?? []
  const b = revised.content ?? []
  const pairs = common(a, b, (x, y) => x.type === y.type && plain(x) === plain(y) && (textBlock(x) || JSON.stringify(x) === JSON.stringify(y)))
  const out: JSONContent[] = []
  let i = 0
  let j = 0
  for (const [x, y] of [...pairs, [a.length, b.length]]) {
    // Geänderte Absätze gegenüberstellen, Überzählige als Ganzes streichen oder einfügen
    while (i < x && j < y) {
      if (textBlock(a[i]) && textBlock(b[j])) out.push({ ...b[j], content: mergeText(a[i].content ?? [], b[j].content ?? []) })
      else out.push(withMark(a[i], 'deletion'), withMark(b[j], 'insertion'))
      i++
      j++
    }
    while (i < x) out.push(withMark(a[i++], 'deletion'))
    while (j < y) out.push(withMark(b[j++], 'insertion'))
    if (y < b.length) {
      out.push(b[y])
      i++
      j++
    }
  }
  return { type: 'doc', attrs: revised.attrs, content: out }
}
