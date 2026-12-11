import type { Editor } from '@tiptap/react'
import { useSyncExternalStore } from 'react'
import { firstBlock, restoreSelection, textRange } from './formatting'

// Eigene Formatvorlagen: Sie gehören dem Benutzer und stehen in jedem Dokument zur Verfügung.
// Beim Anwenden wird die Formatierung in den Text kopiert, das Dokument braucht die Vorlage also nicht.

export type CustomStyle = {
  id: string
  name: string
  marks: { fontFamily?: string; fontSize?: string; color?: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean }
  block: { lineHeight?: number; spaceBefore?: number; spaceAfter?: number; indent?: number; shading?: string; border?: string; textAlign?: string }
}

const KEY = 'commandoffice-custom-styles'
const MAX_STYLES = 24

const listeners = new Set<() => void>()
let cache: CustomStyle[] | null = null

function read(): CustomStyle[] {
  if (cache) return cache
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    cache = Array.isArray(value)
      ? value.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && s.marks && s.block)
      : []
  } catch {
    cache = []
  }
  return cache!
}

function write(styles: CustomStyle[]) {
  cache = styles
  localStorage.setItem(KEY, JSON.stringify(styles))
  listeners.forEach((listener) => listener())
}

export function useCustomStyles(): CustomStyle[] {
  return useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    read
  )
}

export const deleteCustomStyle = (id: string) => write(read().filter((s) => s.id !== id))

/** Merkt sich die Formatierung an der Schreibmarke unter einem Namen. Gleicher Name ersetzt die alte Vorlage. */
export function saveCustomStyle(editor: Editor, rawName: string): boolean {
  const name = rawName.trim().slice(0, 40)
  if (!name) return false
  const text = editor.getAttributes('textStyle')
  const block = firstBlock(editor)

  const style: CustomStyle = {
    id: crypto.randomUUID(),
    name,
    marks: {
      ...(text.fontFamily ? { fontFamily: String(text.fontFamily) } : {}),
      ...(text.fontSize ? { fontSize: String(text.fontSize) } : {}),
      ...(text.color ? { color: String(text.color) } : {}),
      ...(editor.isActive('bold') ? { bold: true } : {}),
      ...(editor.isActive('italic') ? { italic: true } : {}),
      ...(editor.isActive('underline') ? { underline: true } : {}),
      ...(editor.isActive('strike') ? { strike: true } : {})
    },
    block: {
      ...(block.lineHeight ? { lineHeight: block.lineHeight as number } : {}),
      ...(block.spaceBefore != null ? { spaceBefore: block.spaceBefore as number } : {}),
      ...(block.spaceAfter != null ? { spaceAfter: block.spaceAfter as number } : {}),
      ...(block.indent ? { indent: block.indent as number } : {}),
      ...(block.shading ? { shading: block.shading as string } : {}),
      ...(block.border ? { border: block.border as string } : {}),
      ...(block.textAlign ? { textAlign: block.textAlign as string } : {})
    }
  }
  const others = read().filter((s) => s.name.toLowerCase() !== name.toLowerCase())
  write([...others, style].slice(-MAX_STYLES))
  return true
}

/** Wendet eine eigene Formatvorlage auf die Absätze der Auswahl an */
export function applyCustomStyle(editor: Editor, style: CustomStyle) {
  const range = textRange(editor)
  if (!range) return
  const original = editor.state.selection
  const { marks, block } = style
  const chain = editor
    .chain()
    .focus()
    .setTextSelection(range)
    .unsetBold()
    .unsetItalic()
    .unsetUnderline()
    .unsetStrike()
    .unsetFontFamily()
    .unsetFontSize()
    .unsetColor()
  if (marks.fontFamily) chain.setFontFamily(marks.fontFamily)
  if (marks.fontSize) chain.setFontSize(marks.fontSize)
  if (marks.color) chain.setColor(marks.color)
  if (marks.bold) chain.setBold()
  if (marks.italic) chain.setItalic()
  if (marks.underline) chain.setUnderline()
  if (marks.strike) chain.setStrike()
  chain.setBlockFormat({
    lineHeight: block.lineHeight ?? null,
    spaceBefore: block.spaceBefore ?? null,
    spaceAfter: block.spaceAfter ?? null,
    indent: block.indent ?? 0,
    shading: block.shading ?? null,
    border: (block.border as 'box' | undefined) ?? null,
    styleName: null
  })
  if (block.textAlign) chain.setTextAlign(block.textAlign)
  else chain.unsetTextAlign()
  restoreSelection(chain, original).run()
}
