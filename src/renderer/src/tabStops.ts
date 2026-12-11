import { Extension, type Editor } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { INDENT_PT } from './paragraph'

// Tabstopps wie in Word: Die Werte hängen am Absatz und gelten ab dem linken Seitenrand.
// Die Breite jedes Tabulators wird gemessen und nur für die Anzeige (und den Druck) gesetzt.

export const tabKinds = { left: 'Links', center: 'Zentriert', right: 'Rechts' } as const
export type TabKind = keyof typeof tabKinds
export type TabStop = { at: number; kind: TabKind }

const MAX_STOPS = 20

/** Macht aus beliebigen Daten eine gültige, sortierte Liste. Die Positionen sind Pixel bei 96 dpi. */
export function tabStops(value: unknown): TabStop[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((t): t is TabStop => !!t && typeof t.at === 'number' && t.at > 0 && t.at < 2000 && Object.hasOwn(tabKinds, t.kind))
    .slice(0, MAX_STOPS)
    .map((t) => ({ at: Math.round(t.at), kind: t.kind }))
    .sort((a, b) => a.at - b.at)
}

type Width = { pos: number; width: number }
const key = new PluginKey<DecorationSet>('tabStops')

export const TabStops = Extension.create({
  name: 'tabStops',
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      key,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, old) => {
          const widths = tr.getMeta(key) as Width[] | undefined
          if (!widths) return old.map(tr.mapping, tr.doc)
          return DecorationSet.create(
            tr.doc,
            widths.map((w) => Decoration.inline(w.pos, w.pos + 1, { style: `display: inline-block; width: ${w.width}px` }))
          )
        }
      },
      props: { decorations: (state) => key.getState(state) }
    })
  ]
})

export function layoutTabs(editor: Editor): void {
  const view = editor.view
  const sheet = view.dom.closest<HTMLElement>('.sheet')
  if (!sheet || !sheet.offsetWidth) return

  const blocks: { node: PMNode; pos: number; stops: TabStop[]; tabs: number[] }[] = []
  view.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const stops = tabStops(node.attrs.tabs)
    if (stops.length === 0) return false
    const tabs: number[] = []
    node.descendants((child, offset) => {
      if (!child.isText) return
      for (let i = child.text!.indexOf('\t'); i >= 0; i = child.text!.indexOf('\t', i + 1)) tabs.push(pos + 1 + offset + i)
    })
    if (tabs.length) blocks.push({ node, pos, stops, tabs })
    return false
  })

  const widths: Width[] = []
  const apply = () => view.dispatch(view.state.tr.setMeta(key, widths).setMeta('addToHistory', false))
  if (blocks.length === 0) {
    if (key.getState(view.state)!.find().length) apply()
    return
  }
  apply()
  const scale = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1

  // Alle ersten Tabulatoren zugleich, dann alle zweiten: Jeder hängt von den vorherigen ab
  const most = Math.max(...blocks.map((b) => b.tabs.length))
  for (let n = 0; n < most; n++) {
    const found: Width[] = []
    for (const block of blocks) {
      const pos = block.tabs[n]
      if (pos === undefined) continue
      const dom = view.nodeDOM(block.pos) as HTMLElement
      const coords = view.coordsAtPos(pos, 1)
      const middle = (coords.top + coords.bottom) / 2
      const rects = Array.from(dom.getClientRects())
      const part = rects.find((r) => middle >= r.top && middle <= r.bottom && coords.left >= r.left - 1 && coords.left <= r.right + 1) ?? rects[0]
      const x = (coords.left - part.left) / scale
      const indent = (block.node.attrs.indent ?? 0) * INDENT_PT * (96 / 72)
      const stop = block.stops.find((s) => s.at - indent > x + 1)
      if (!stop) continue
      let width = stop.at - indent - x
      if (stop.kind !== 'left') {
        // Der Text bis zum nächsten Tabulator wird am Stopp ausgerichtet
        const end = block.tabs[n + 1] ?? block.pos + block.node.nodeSize - 1
        const range = document.createRange()
        const from = view.domAtPos(pos + 1, 1)
        const to = view.domAtPos(end, -1)
        range.setStart(from.node, from.offset)
        range.setEnd(to.node, to.offset)
        const text = Array.from(range.getClientRects()).reduce((sum, r) => sum + r.width, 0) / scale
        width -= stop.kind === 'right' ? text : text / 2
      }
      found.push({ pos, width: Math.max(2, Math.round(width * 10) / 10) })
    }
    if (found.length) {
      widths.push(...found)
      apply()
    }
  }
}
