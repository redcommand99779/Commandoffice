import type { Editor } from '@tiptap/react'
import type { Mark } from '@tiptap/pm/model'
import type { Selection } from '@tiptap/pm/state'
import { innerList, type ListKind } from './lists'
import { sortableRange, type StyleName } from './paragraph'

// Formatierungen, die das Menüband und die Befehlssuche gemeinsam benutzen

export const fonts = ['Calibri', 'Arial', 'Times New Roman', 'Georgia', 'Verdana', 'Segoe UI', 'Courier New']
export const sizes = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '36', '48', '72']

// Müssen zu den Größen in styles.css passen
export const defaultSizes = { 0: '11', 1: '20', 2: '16', 3: '14' } as const
export const styleSizes: Record<StyleName, string> = { title: '28', subtitle: '14', nospace: '11', quote: '11', caption: '9', wordart: '34' }

/** Schriftgröße in Punkt an der Auswahl und die Nummer der Überschriftsebene */
export function fontInfo(editor: Editor) {
  const style = editor.getAttributes('textStyle')
  const level = ([1, 2, 3] as const).find((l) => editor.isActive('heading', { level: l })) ?? 0
  const styleName = firstBlock(editor).styleName as StyleName | null | undefined
  const effectiveStyle = level === 0 ? (styleName ?? null) : null

  // Eingefügter Text kann Schriftlisten oder Pixelgrößen mitbringen
  const font = String(style.fontFamily ?? 'Calibri').split(',')[0].replace(/["']/g, '').trim()
  const rawSize = String(style.fontSize ?? '')
  const size = !rawSize
    ? effectiveStyle
      ? styleSizes[effectiveStyle]
      : defaultSizes[level]
    : String(rawSize.endsWith('px') ? parseFloat(rawSize) * 0.75 : parseFloat(rawSize))
  return { level, styleName: effectiveStyle, font, size }
}

/** Die Attribute des ersten Absatzes in der Auswahl. Bei Strg+A reicht die Auswahl über mehrere Absätze. */
export function firstBlock(editor: Editor): Record<string, unknown> {
  let block: Record<string, unknown> = {}
  const { from, to } = editor.state.selection
  editor.state.doc.nodesBetween(from, to, (node) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      block = node.attrs
      return false
    }
    return true
  })
  return block
}

export type StyleCard = { id: string; name: string; level: 0 | 1 | 2 | 3; styleName: StyleName | null }

export const styleCards: StyleCard[] = [
  { id: 'standard', name: 'Standard', level: 0, styleName: null },
  { id: 'nospace', name: 'Kein Leerraum', level: 0, styleName: 'nospace' },
  { id: 'title', name: 'Titel', level: 0, styleName: 'title' },
  { id: 'subtitle', name: 'Untertitel', level: 0, styleName: 'subtitle' },
  { id: 'h1', name: 'Überschrift 1', level: 1, styleName: null },
  { id: 'h2', name: 'Überschrift 2', level: 2, styleName: null },
  { id: 'h3', name: 'Überschrift 3', level: 3, styleName: null },
  { id: 'quote', name: 'Zitat', level: 0, styleName: 'quote' }
]

export type CaseMode = 'sentence' | 'lower' | 'upper' | 'title'

export const caseModes: { mode: CaseMode; label: string }[] = [
  { mode: 'sentence', label: 'Satzanfang großschreiben' },
  { mode: 'lower', label: 'kleinbuchstaben' },
  { mode: 'upper', label: 'GROSSBUCHSTABEN' },
  { mode: 'title', label: 'Jeden Wortanfang großschreiben' }
]

/** Ändert die Groß-/Kleinschreibung der Auswahl. Formatierungen bleiben erhalten. */
export function changeCase(editor: Editor, mode: CaseMode) {
  const { from, to } = editor.state.selection
  if (from === to) return

  const edits: { start: number; end: number; text: string; marks: readonly Mark[] }[] = []
  let sentenceStart = true
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return
    const start = Math.max(from, pos)
    const end = Math.min(to, pos + node.nodeSize)
    const text = node.text!.slice(start - pos, end - pos)
    let converted = text
    if (mode === 'lower') converted = text.toLowerCase()
    else if (mode === 'upper') converted = text.toUpperCase()
    else if (mode === 'title') converted = text.replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
    else {
      converted = text
        .toLowerCase()
        .replace(/([.!?]\s+)(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
      if (sentenceStart) converted = converted.replace(/^(\s*)(\p{L})/u, (_, space, letter) => space + letter.toUpperCase())
    }
    sentenceStart = /[.!?]\s*$/.test(text)
    edits.push({ start, end, text: converted, marks: node.marks })
  })

  // Von hinten nach vorn ersetzen, damit sich die Positionen nicht verschieben
  const tr = editor.state.tr
  for (const edit of edits.reverse()) tr.replaceWith(edit.start, edit.end, editor.schema.text(edit.text, edit.marks))
  editor.view.dispatch(tr)
  editor.commands.focus()
}

/** Eine Stufe größer (1) oder kleiner (-1) in der Schriftgrößenliste */
export function stepSize(editor: Editor, direction: 1 | -1) {
  const current = parseFloat(fontInfo(editor).size)
  const next = direction > 0 ? sizes.find((s) => Number(s) > current) : [...sizes].reverse().find((s) => Number(s) < current)
  if (next) editor.chain().focus().setFontSize(`${next}pt`).run()
}

export function clearFormatting(editor: Editor) {
  editor
    .chain()
    .focus()
    .unsetAllMarks()
    .setParagraph()
    .unsetTextAlign()
    .setBlockFormat({ lineHeight: null, spaceBefore: null, spaceAfter: null, indent: 0, styleName: null })
    // Auch das, was für das nächste Zeichen eingestellt ist
    .command(({ tr }) => (tr.setStoredMarks([]), true))
    .run()
}

/** Einzug: In Listen wechselt er die Ebene, sonst rückt der Absatz ein */
export function indent(editor: Editor, delta: 1 | -1) {
  const chain = editor.chain().focus()
  if (editor.isActive('listItem')) {
    if (delta > 0) chain.sinkListItem('listItem').run()
    else chain.liftListItem('listItem').run()
  } else chain.changeIndent(delta).run()
}

/** Von der Mitte des ersten bis zum Ende des letzten Absatzes in der Auswahl. Bei Strg+A beginnt die Auswahl im Dokument selbst. */
export function textRange(editor: Editor, skipTrailingEmpty = false): { from: number; to: number } | null {
  const { from, to } = editor.state.selection
  let start = -1
  let end = -1
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    if (skipTrailingEmpty && start >= 0 && node.content.size === 0 && pos + node.nodeSize >= to) return false
    if (start < 0) start = pos + 1
    end = pos + node.nodeSize - 1
    return false
  })
  return start < 0 ? null : { from: start, to: end }
}

/** Stellt eine Auswahl wieder her. Bei Strg+A ist das keine Textauswahl, sondern das ganze Dokument. */
export function restoreSelection<T extends { command: (fn: (props: { tr: any }) => boolean) => T }>(chain: T, original: Selection): T {
  return chain.command(({ tr }) => (tr.setSelection(original.map(tr.doc, tr.mapping)), true))
}

export function applyStyle(editor: Editor, card: StyleCard) {
  const chain = editor.chain().focus()
  if (card.level > 0) {
    // Eigene Schriftgrößen im ganzen Absatz entfernen, damit die Vorlage sichtbar wirkt
    const original = editor.state.selection
    const range = textRange(editor)
    chain.setHeading({ level: card.level as 1 | 2 | 3 }).setBlockFormat({ styleName: null })
    if (range) chain.setTextSelection(range).unsetFontSize()
    restoreSelection(chain, original).run()
  } else {
    chain.setParagraph().setBlockFormat({ styleName: card.styleName }).run()
  }
}

/** Setzt die Art der Liste und legt die Liste an, falls die Schreibmarke noch in keiner steht */
export function applyListStyle(editor: Editor, kind: ListKind, style: string | null) {
  const chain = editor.chain().focus()
  const name = kind === 'bullet' ? 'bulletList' : 'orderedList'
  // Bei Strg+A gehört der leere Absatz, den der Editor nach Listen selbst anlegt, nicht in die Liste
  if (editor.state.selection.$from.depth === 0) {
    const range = textRange(editor, true)
    if (range) chain.setTextSelection(range)
  }
  if (!editor.isActive(name)) {
    if (kind === 'bullet') chain.toggleBulletList()
    else chain.toggleOrderedList()
  }
  chain.setListStyle(style).run()
}

/** Die Art der innersten Liste an der Schreibmarke */
export function listInfo(editor: Editor): { kind: ListKind | null; style: string | null } {
  const list = innerList(editor.state)
  if (!list) return { kind: null, style: null }
  return list.node.type.name === 'bulletList'
    ? { kind: 'bullet', style: list.node.attrs.listStyle ?? 'disc' }
    : { kind: 'ordered', style: list.node.attrs.listStyle ?? 'decimal' }
}

/** Können die Absätze in der Auswahl sortiert werden? Dafür braucht es mindestens zwei. */
export const canSort = (editor: Editor): boolean => sortableRange(editor.state) !== null
