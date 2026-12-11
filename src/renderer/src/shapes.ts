import { mergeAttributes, Node, type Editor } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state'

// Formen und Textfelder. Formen mit Text ('shape') und Linien ('lineShape'). Gezeichnet wird mit CSS
// und eingebettetem SVG, damit Drucken und HTML-Export dasselbe zeigen.

export const shapeKinds = {
  textbox: 'Textfeld',
  rect: 'Rechteck',
  rounded: 'Abgerundetes Rechteck',
  ellipse: 'Ellipse',
  triangle: 'Dreieck',
  diamond: 'Raute',
  hexagon: 'Sechseck',
  arrowRight: 'Pfeil nach rechts',
  star: 'Stern',
  bubble: 'Sprechblase'
} as const
export const lineKinds = { line: 'Linie', arrow: 'Pfeil', doubleArrow: 'Doppelpfeil' } as const
export const placements = { left: 'Links', center: 'Zentriert', right: 'Rechts', floatLeft: 'Links, Text rechts daneben', floatRight: 'Rechts, Text links daneben', front: 'Vor dem Text (frei)', behind: 'Hinter dem Text (frei)' } as const
/** Frei auf der Seite: Der Text nimmt keine Rücksicht auf die Form */
export const isFree = (placement: unknown) => placement === 'front' || placement === 'behind'
export const textPositions = { top: 'Oben', middle: 'Mitte', bottom: 'Unten' } as const
export const shapeColors = ['#ffffff', '#1d1236', '#8a8196', '#ff2ec9', '#72aef5', '#3cb371', '#e5484d', '#e69500', '#ffe0f7', '#e3eeff', '#e8f7e8', '#fff7d6']
export const strokeWidths = [0.75, 1.5, 2.25, 3, 4.5, 6]

export type ShapeKind = keyof typeof shapeKinds
export type LineKind = keyof typeof lineKinds
export type Placement = keyof typeof placements

export const MIN_SIZE = 24
export const MAX_SIZE = 1200

const polygons: Partial<Record<ShapeKind, [number, number][]>> = {
  triangle: [[50, 0], [100, 100], [0, 100]],
  diamond: [[50, 0], [100, 50], [50, 100], [0, 50]],
  hexagon: [[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]],
  arrowRight: [[0, 25], [62, 25], [62, 0], [100, 50], [62, 100], [62, 75], [0, 75]],
  star: [[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]],
  bubble: [[0, 0], [100, 0], [100, 75], [45, 75], [20, 100], [25, 75], [0, 75]]
}

/** Anteile von Höhe bzw. Breite: oben, rechts, unten, links. In spitzen Formen bleibt der Text innen. */
const paddings: Partial<Record<ShapeKind, [number, number, number, number]>> = {
  ellipse: [0.14, 0.14, 0.14, 0.14],
  triangle: [0.45, 0.24, 0, 0.24],
  diamond: [0.24, 0.24, 0.24, 0.24],
  star: [0.3, 0.3, 0.22, 0.3],
  hexagon: [0, 0.22, 0, 0.22],
  arrowRight: [0.25, 0.3, 0.25, 0],
  bubble: [0, 0, 0.27, 0]
}

type Attrs = Record<string, any>

const color = (value: unknown, fallback: string) => (value === '' || (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) ? value : fallback) as string
const number = (value: unknown, min: number, max: number, fallback: number) => (typeof value === 'number' && value >= min && value <= max ? value : fallback)
const one = <T extends object>(set: T, value: unknown, fallback: keyof T) => (typeof value === 'string' && Object.hasOwn(set, value) ? (value as keyof T) : fallback)

/** Werte aus einer Datei werden vor dem Zeichnen auf erlaubte Werte begrenzt */
export function shapeValues(attrs: Attrs, line: boolean) {
  return {
    kind: line ? one(lineKinds, attrs.kind, 'line') : one(shapeKinds, attrs.kind, 'rect'),
    width: number(attrs.width, MIN_SIZE, MAX_SIZE, 200),
    height: number(attrs.height, line ? 8 : MIN_SIZE, MAX_SIZE, 120),
    fill: color(attrs.fill, '#e3eeff'),
    stroke: color(attrs.stroke, '#72aef5'),
    strokeWidth: number(attrs.strokeWidth, 0, 24, 1.5),
    placement: one(placements, attrs.placement, 'left'),
    valign: one(textPositions, attrs.valign, 'top'),
    rotate: number(attrs.rotate, 0, 359, 0),
    // Versatz zur Stelle im Text, an der die Form verankert ist (nur frei)
    x: number(attrs.x, -MAX_SIZE, MAX_SIZE, 0),
    y: number(attrs.y, -MAX_SIZE, MAX_SIZE, 0),
    // Reihenfolge unter den Formen vor dem Text
    z: number(attrs.z, 0, 90, 0)
  }
}

const svg = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${body}</svg>`)}")`

export function shapeStyle(attrs: Attrs, line: boolean): string {
  const v = shapeValues(attrs, line)
  const style = [`width: ${v.width}px`, `${line ? 'height' : 'min-height'}: ${v.height}px`]
  if (v.rotate) style.push(`transform: rotate(${v.rotate}deg)`)
  if (isFree(v.placement)) style.push(`margin-left: ${v.x}px`, `margin-top: ${v.y}px`)
  if (v.placement === 'front' && v.z) style.push(`z-index: ${3 + v.z}`)
  // Abstand zum Text in Pixeln: Prozentwerte im CSS bezögen sich auf die Seitenbreite
  if (!line) {
    const [top, right, bottom, left] = paddings[v.kind as ShapeKind] ?? [0, 0, 0, 0]
    const space = (share: number, size: number, least: number) => Math.max(least, Math.round(share * size))
    style.push(`padding: ${space(top, v.height, 6)}px ${space(right, v.width, 10)}px ${space(bottom, v.height, 6)}px ${space(left, v.width, 10)}px`)
  }
  const stroke = v.stroke || 'none'
  const width = v.stroke ? v.strokeWidth : 0
  const px = Math.round(width * (96 / 72) * 100) / 100

  if (line) {
    const mid = v.height / 2
    const head = 6 + px * 2
    const heads = v.kind === 'line' ? '' : `<path d='M${v.width} ${mid}l${-head} ${-head / 2}v${head}z' fill='${stroke}'/>` + (v.kind === 'doubleArrow' ? `<path d='M0 ${mid}l${head} ${-head / 2}v${head}z' fill='${stroke}'/>` : '')
    const from = v.kind === 'doubleArrow' ? head / 2 : 0
    const to = v.kind === 'line' ? v.width : v.width - head / 2
    style.push(`background-image: ${svg(v.width, v.height, `<path d='M${from} ${mid}H${to}' stroke='${stroke}' stroke-width='${px}'/>${heads}`)}`)
    return style.join('; ')
  }

  const points = polygons[v.kind as ShapeKind]
  if (points) {
    const list = points.map(([x, y]) => `${(x / 100) * v.width},${(y / 100) * v.height}`).join(' ')
    style.push(`background-image: ${svg(v.width, v.height, `<polygon points='${list}' fill='${v.fill || 'none'}' stroke='${stroke}' stroke-width='${px}' stroke-linejoin='round'/>`)}`)
  } else {
    if (v.fill) style.push(`background-color: ${v.fill}`)
    if (width) style.push(`border: ${px}px solid ${v.stroke}`)
  }
  return style.join('; ')
}

const className = (attrs: Attrs, line: boolean) => {
  const v = shapeValues(attrs, line)
  return `${line ? 'line-shape' : 'shape'} kind-${v.kind} place-${v.placement} text-${v.valign}`
}

const names = ['kind', 'width', 'height', 'fill', 'stroke', 'strokeWidth', 'placement', 'valign', 'rotate', 'x', 'y', 'z'] as const
const numeric = new Set(['width', 'height', 'strokeWidth', 'rotate', 'x', 'y', 'z'])

/** Die Werte stehen als data-Attribute im HTML, damit Kopieren und Einfügen sie behält */
const attributes = (line: boolean) =>
  Object.fromEntries(
    names.map((name) => [
      name,
      {
        default: shapeValues({}, line)[name],
        parseHTML: (el: HTMLElement) => {
          const text = el.getAttribute(`data-${name.toLowerCase()}`)
          if (text === null) return shapeValues({}, line)[name]
          return shapeValues({ [name]: numeric.has(name) ? Number(text) : text }, line)[name]
        },
        renderHTML: (attrs: Attrs) => ({ [`data-${name.toLowerCase()}`]: String(attrs[name]) })
      }
    ])
  )

/** Ansicht im Editor: dieselbe Form wie im Export, dazu ein Griff zum Ziehen der Größe */
function view(line: boolean) {
  return ({ node, getPos, editor }: { node: PMNode; getPos: () => number | undefined; editor: Editor }) => {
    let current = node
    const dom = document.createElement('div')
    const content = line ? null : document.createElement('div')
    if (content) {
      content.className = 'shape-text'
      dom.append(content)
    }
    const handle = document.createElement('span')
    handle.className = 'shape-handle'
    handle.contentEditable = 'false'
    handle.title = 'Größe ziehen'
    dom.append(handle)

    const mover = document.createElement('span')
    mover.className = 'shape-move'
    mover.contentEditable = 'false'
    mover.title = 'Frei verschieben'
    dom.append(mover)

    const draw = (attrs: Attrs) => {
      const selected = dom.classList.contains('ProseMirror-selectednode')
      dom.className = className(attrs, line) + (selected ? ' ProseMirror-selectednode' : '')
      dom.setAttribute('style', shapeStyle(attrs, line))
    }
    draw(node.attrs)
    handle.addEventListener('mousedown', (start) => {
      start.preventDefault()
      start.stopPropagation()
      const scale = dom.getBoundingClientRect().width / dom.offsetWidth || 1
      const from = shapeValues(current.attrs, line)
      let size = { width: from.width, height: from.height }
      const move = (event: MouseEvent) => {
        const clamp = (value: number, min: number) => Math.min(MAX_SIZE, Math.max(min, Math.round(value)))
        size = {
          width: clamp(from.width + (event.clientX - start.clientX) / scale, MIN_SIZE),
          height: line ? from.height : clamp(from.height + (event.clientY - start.clientY) / scale, MIN_SIZE)
        }
        draw({ ...current.attrs, ...size })
      }
      const up = () => {
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        const pos = getPos()
        if (pos !== undefined) editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...size }))
      }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
    })

    // Verschieben macht die Form frei: Sie liegt dann vor dem Text, an derselben Stelle wie vorher
    mover.addEventListener('mousedown', (start) => {
      start.preventDefault()
      start.stopPropagation()
      const scale = dom.getBoundingClientRect().width / dom.offsetWidth || 1
      const values = shapeValues(current.attrs, line)
      let placement = values.placement
      let base = { x: values.x, y: values.y }
      if (!isFree(placement)) {
        const before = dom.getBoundingClientRect()
        placement = 'front'
        draw({ ...current.attrs, placement, x: 0, y: 0 })
        const after = dom.getBoundingClientRect()
        base = { x: Math.round((before.left - after.left) / scale), y: Math.round((before.top - after.top) / scale) }
        draw(current.attrs)
      }
      let moved: Attrs | null = null
      const move = (event: MouseEvent) => {
        const clamp = (value: number) => Math.min(MAX_SIZE, Math.max(-MAX_SIZE, Math.round(value)))
        moved = { placement, x: clamp(base.x + (event.clientX - start.clientX) / scale), y: clamp(base.y + (event.clientY - start.clientY) / scale) }
        draw({ ...current.attrs, ...moved })
      }
      const up = () => {
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        const pos = getPos()
        if (pos === undefined) return
        const tr = editor.state.tr
        if (moved) tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...moved })
        editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)))
        editor.view.focus()
      }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
    })

    return {
      dom,
      contentDOM: content ?? undefined,
      update(next: PMNode) {
        if (next.type !== current.type) return false
        current = next
        draw(next.attrs)
        return true
      },
      ignoreMutation: (mutation: { type: string; target: globalThis.Node }) => mutation.type !== 'selection' && !content?.contains(mutation.target)
    }
  }
}

/** Liegt der Punkt auf Buchstaben in diesem Element? Der Text der Form selbst zählt nicht mit. */
function onText(element: Element, shape: Element, { clientX: x, clientY: y }: MouseEvent): boolean {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    if (shape.contains(walker.currentNode)) continue
    range.selectNodeContents(walker.currentNode)
    if (Array.from(range.getClientRects()).some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return true
  }
  return false
}

/** Eine Form hinter dem Text liegt unter den Absätzen; neben dem Text ist sie trotzdem anklickbar */
function shapeBehind(event: MouseEvent): HTMLElement | null {
  const target = event.target as Element
  const found = document.elementsFromPoint(event.clientX, event.clientY).find((el) => el.matches('.tiptap .place-behind'))
  if (!found || found.contains(target) || onText(target, found, event)) return null
  return found as HTMLElement
}

export const Shape = Node.create({
  name: 'shape',
  group: 'block',
  content: 'paragraph+',
  isolating: true,
  defining: true,
  draggable: true,
  addAttributes: () => attributes(false),
  parseHTML: () => [{ tag: 'div[data-shape]', contentElement: '.shape-text' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-shape': '', class: className(node.attrs, false), style: shapeStyle(node.attrs, false) }),
    ['div', { class: 'shape-text' }, 0]
  ],
  addNodeView: () => view(false) as never,
  // Anklicken der Fläche neben dem Text wählt die Form selbst aus
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleDOMEvents: {
          // erst beim Klick, damit die Textauswahl des Editors nicht dazwischenkommt
          click: (editorView, event) => {
            const target = event.target as HTMLElement
            // Ausgewählt liegt eine Form von hinten obenauf, damit ihre Griffe erreichbar sind.
            // Ein Klick auf den Text darunter gehört trotzdem dem Text.
            const lifted = target.closest?.<HTMLElement>('.place-behind.ProseMirror-selectednode')
            if (lifted) {
              lifted.style.zIndex = '-1'
              const under = document.elementFromPoint(event.clientX, event.clientY)
              const at = under && !lifted.contains(under) && onText(under, lifted, event) ? editorView.posAtCoords({ left: event.clientX, top: event.clientY }) : null
              lifted.style.removeProperty('z-index')
              if (at) {
                editorView.dispatch(editorView.state.tr.setSelection(TextSelection.near(editorView.state.doc.resolve(at.pos))))
                editorView.focus()
                return true
              }
            }
            const dom = target.classList?.contains('shape') ? target : shapeBehind(event)
            if (!dom) return false
            const pos = editorView.posAtDOM(dom.parentNode!, Array.prototype.indexOf.call(dom.parentNode!.childNodes, dom))
            editorView.dispatch(editorView.state.tr.setSelection(NodeSelection.create(editorView.state.doc, pos)))
            editorView.focus()
            return true
          }
        }
      }
    })
  ]
})

export const LineShape = Node.create({
  name: 'lineShape',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => attributes(true),
  parseHTML: () => [{ tag: 'div[data-line-shape]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-line-shape': '', class: className(node.attrs, true), style: shapeStyle(node.attrs, true) })],
  addNodeView: () => view(true) as never
})

export type CurrentShape = { pos: number; node: PMNode; line: boolean }

/** Die ausgewählte Form oder die, in der die Schreibmarke steht */
export function currentShape(editor: Editor): CurrentShape | null {
  const { selection } = editor.state
  if (selection instanceof NodeSelection && (selection.node.type.name === 'shape' || selection.node.type.name === 'lineShape'))
    return { pos: selection.from, node: selection.node, line: selection.node.type.name === 'lineShape' }
  const { $from } = selection
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === 'shape') return { pos: $from.before(depth), node: $from.node(depth), line: false }
  }
  return null
}

export function setShape(editor: Editor, patch: Attrs): void {
  const shape = currentShape(editor)
  if (!shape) return
  const wasSelected = editor.state.selection instanceof NodeSelection
  const tr = editor.state.tr.setNodeMarkup(shape.pos, undefined, { ...shape.node.attrs, ...patch })
  if (wasSelected) tr.setSelection(NodeSelection.create(tr.doc, shape.pos))
  editor.view.dispatch(tr)
}

export function deleteShape(editor: Editor): void {
  const shape = currentShape(editor)
  if (!shape) return
  const tr = editor.state.tr.delete(shape.pos, shape.pos + shape.node.nodeSize)
  // Zurück in den Text davor, nicht die nächste Form auswählen
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(shape.pos, tr.doc.content.size)), -1))
  editor.view.dispatch(tr)
  editor.view.focus()
}

/** Fügt eine Form nach dem Absatz mit der Schreibmarke ein. Ein leerer Absatz wird dabei ersetzt. */
export function insertShape(editor: Editor, kind: ShapeKind | LineKind): void {
  const line = Object.hasOwn(lineKinds, kind)
  const { schema, selection } = editor.state
  const attrs: Attrs = { kind }
  if (line) Object.assign(attrs, { width: 240, height: 24, stroke: '#1d1236' })
  else if (kind === 'textbox') Object.assign(attrs, { width: 260, height: 80, fill: '#ffffff', stroke: '#1d1236', strokeWidth: 0.75 })
  else Object.assign(attrs, { width: 180, height: 120, valign: 'middle' })
  const node = line ? schema.nodes.lineShape.create(attrs) : schema.nodes.shape.create(attrs, schema.nodes.paragraph.create())

  const tr = editor.state.tr
  const inside = currentShape(editor)
  const { $to } = selection
  let from: number
  let to: number
  if (inside) from = to = inside.pos + inside.node.nodeSize
  else if (!$to.parent.isTextblock) from = to = selection.to
  else if ($to.parent.content.size === 0 && $to.parent.type.name === 'paragraph') [from, to] = [$to.before(), $to.after()]
  else from = to = $to.after()
  tr.replaceWith(from, to, node)
  const after = from + node.nodeSize
  // Danach muss man weiterschreiben können
  if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, schema.nodes.paragraph.create())
  tr.setSelection(line ? NodeSelection.create(tr.doc, from) : TextSelection.create(tr.doc, from + 2))
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
}
