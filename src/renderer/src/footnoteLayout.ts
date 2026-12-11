import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { footnotes, type FootnoteInfo } from './footnotes'

// Fußnoten stehen unten auf der Seite, auf der ihre Nummer steht. Dazu wird genau vor die erste Zeile,
// die in den Platz der Fußnoten ragen würde, ein Block mit den Fußnoten und einem Seitenumbruch gesetzt.
// Der Block ist nur Anzeige (und Druck), er gehört nicht zum Text.

type Block = { pos: number; page: number; notes: FootnoteInfo[]; more: boolean }
type Geometry = { pitch: number; vertical: number; height: number }

const key = new PluginKey<DecorationSet>('footnoteLayout')
/** Blöcke, die nie geteilt werden */
const whole = new Set(['table', 'shape', 'lineShape', 'image', 'tableOfContents', 'columnSection', 'horizontalRule', 'codeBlock'])

function noteBox(editor: Editor, notes: FootnoteInfo[]): HTMLElement {
  const box = document.createElement('span')
  box.className = 'page-notes'
  box.contentEditable = 'false'
  for (const note of notes) {
    const item = document.createElement('span')
    item.className = note.text ? 'page-note' : 'page-note empty'
    item.dataset.id = note.id
    item.title = 'Klicken zum Bearbeiten'
    const number = document.createElement('sup')
    number.textContent = String(note.number)
    item.append(number, ' ' + (note.text || 'Noch kein Text. Klicken zum Bearbeiten.'))
    item.addEventListener('mousedown', (event) => event.preventDefault())
    item.addEventListener('click', () => (editor.storage as unknown as { footnote: { onEdit: ((id: string) => void) | null } }).footnote.onEdit?.(note.id))
    box.append(item)
  }
  return box
}

export const FootnoteLayout = Extension.create({
  name: 'footnoteLayout',
  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old) => {
            const blocks = tr.getMeta(key) as Block[] | undefined
            // Beim Tippen wandern die Blöcke mit, bis neu berechnet ist
            if (!blocks) return old.map(tr.mapping, tr.doc)
            return DecorationSet.create(
              tr.doc,
              blocks.map((block) =>
                Decoration.widget(
                  block.pos,
                  () => {
                    const box = noteBox(editor, block.notes)
                    box.dataset.page = String(block.page)
                    if (block.more) box.classList.add('more')
                    return box
                  },
                  {
                    side: -2,
                    ignoreSelection: true,
                    stopEvent: () => true,
                    key: JSON.stringify([block.page, block.more, block.notes.map((n) => [n.number, n.id, n.text])])
                  }
                )
              )
            )
          }
        },
        props: { decorations: (state) => key.getState(state) }
      })
    ]
  }
})

type Part = { page: number; top: number; bottom: number; pos: () => number; breaksAfter?: boolean }

export function layoutFootnotes(editor: Editor, g: Geometry): void {
  const view = editor.view
  const sheet = view.dom.closest<HTMLElement>('.sheet')
  // Ausgeblendet (z. B. andere Ansicht) lässt sich nichts messen
  if (!sheet || !sheet.offsetWidth) return
  const apply = (blocks: Block[]) => view.dispatch(view.state.tr.setMeta(key, blocks).setMeta('addToHistory', false))
  const all = footnotes(editor)
  if (all.length === 0) {
    if (key.getState(view.state)!.find().length) apply([])
    return
  }

  const scrolled: [Element, number][] = []
  for (let el = view.dom.parentElement; el; el = el.parentElement) if (el.scrollTop) scrolled.push([el, el.scrollTop])
  apply([])

  const content = g.height - 2 * g.vertical
  const scale = () => sheet.getBoundingClientRect().width / sheet.offsetWidth || 1
  const y = (value: number) => (value - sheet.getBoundingClientRect().top) / scale()
  const pageAt = (top: number) => Math.floor(top / g.pitch)
  const pageOfRef = (pos: number) => {
    const dom = view.nodeDOM(pos) as HTMLElement | null
    return dom ? pageAt(y(dom.getBoundingClientRect().top)) : 0
  }

  /** Höhe, die diese Fußnoten brauchen */
  const measure = (notes: FootnoteInfo[]) => {
    const probe = noteBox(editor, notes)
    probe.classList.add('probe')
    probe.style.width = view.dom.clientWidth - 2 * parseFloat(getComputedStyle(view.dom).paddingLeft) + 'px'
    view.dom.parentElement!.append(probe)
    const height = probe.offsetHeight
    probe.remove()
    return height
  }

  /** Erste Position der Zeile, die auf dieser Seite in dieser Höhe beginnt */
  const lineStart = (from: number, to: number, page: number, top: number) => {
    let low = from
    let high = to
    while (low < high) {
      const mid = (low + high) >> 1
      const coords = view.coordsAtPos(mid, 1)
      const at = pageAt(y(coords.top))
      if (at > page || (at === page && y(coords.bottom) > top + 3)) high = mid
      else low = mid + 1
    }
    return low
  }

  /** Alle Zeilen und unteilbaren Blöcke in Lesereihenfolge */
  function* parts(): Generator<Part> {
    const list: { pos: number; end: number; isText: boolean; type: string; topLevel: boolean }[] = []
    view.state.doc.descendants((node, pos, parent) => {
      const isText = node.isTextblock && !whole.has(node.type.name)
      if (isText || whole.has(node.type.name) || node.type.name === 'pageBreak') {
        list.push({ pos, end: pos + node.nodeSize - 1, isText, type: node.type.name, topLevel: parent?.type.name === 'doc' })
        return false
      }
      return true
    })
    for (const item of list) {
      const dom = view.nodeDOM(item.pos) as HTMLElement | null
      // Freie Formen liegen über oder unter dem Text und brauchen keinen Platz
      if (!dom?.getClientRects || dom.matches?.('.place-front, .place-behind')) continue
      const before = item.topLevel ? item.pos : item.pos + 1
      let rects: DOMRect[] = []
      if (item.isText) {
        const range = document.createRange()
        range.selectNodeContents(dom)
        rects = Array.from(range.getClientRects()).filter((r) => r.height > 0)
      }
      if (rects.length === 0) rects = Array.from(dom.getClientRects())
      const lines: { page: number; top: number; bottom: number }[] = []
      for (const rect of rects) {
        const top = y(rect.top)
        const bottom = y(rect.bottom)
        const last = lines[lines.length - 1]
        if (last && last.page === pageAt(top) && top < last.bottom - 3) last.bottom = Math.max(last.bottom, bottom)
        else lines.push({ page: pageAt(top), top, bottom })
      }
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        yield {
          ...line,
          breaksAfter: item.type === 'pageBreak',
          pos: () => (i === 0 || !item.isText ? (item.isText ? before : item.pos) : lineStart(item.pos + 1, item.end, line.page, line.top))
        }
      }
    }
  }

  /** Wo der Block hinkommt: pos null = ans Ende, 'carry' = auf dieser Seite ist kein Platz */
  const findCut = (page: number, limit: number): { pos: number | null; more: boolean } | 'carry' => {
    let before = false
    for (const part of parts()) {
      if (part.page < page) continue
      // Vor einem Seitenumbruch des Benutzers: die Fußnoten füllen die Seite, er bricht um
      if (part.page === page && part.breaksAfter) return { pos: part.pos(), more: false }
      if (part.page > page || part.bottom > limit + 0.5) {
        if (part.page === page && !before) return 'carry'
        return { pos: part.pos(), more: true }
      }
      before = true
    }
    return { pos: null, more: false }
  }

  const blocks: Block[] = []
  const placed = new Set<string>()
  for (let page = 0; page < 500 && placed.size < all.length; page++) {
    const refPages = all.map((note) => pageOfRef(note.pos))
    let notes = all.filter((note, i) => !placed.has(note.id) && refPages[i] <= page)
    if (notes.length === 0) continue
    const bottom = page * g.pitch + g.vertical + content
    const limit = bottom - measure(notes) - 4
    const cut = findCut(page, limit)
    if (cut === 'carry') continue
    // Rutscht eine Nummer hinter den Umbruch, geht ihre Fußnote mit auf die nächste Seite
    const pos = cut.pos
    if (pos !== null) notes = notes.filter((note) => note.pos < pos || pageOfRef(note.pos) < page)
    const block: Block = { pos: pos ?? view.state.doc.content.size, page, notes, more: cut.more }
    apply([...blocks, block])
    const box = view.dom.querySelector<HTMLElement>(`.page-notes[data-page="${page}"]`)
    if (!box) continue
    const top = () => y(box.getBoundingClientRect().top)
    if (pageAt(top()) < page) box.classList.add('new-page')
    // Passt der Block nicht mehr auf die Seite, kommen die Fußnoten auf die nächste
    if (pageAt(top()) !== page || top() > bottom - box.offsetHeight + 2) {
      apply(blocks)
      continue
    }
    box.style.height = `${Math.floor(bottom - top()) - 3}px`
    blocks.push(block)
    notes.forEach((note) => placed.add(note.id))
  }

  for (const [el, top] of scrolled) el.scrollTop = top
}
