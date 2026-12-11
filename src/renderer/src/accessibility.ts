import type { Editor } from '@tiptap/react'

export type Issue = { text: string; pos: number }

/** Findet, was Menschen mit Vorleseprogramm oder schlechtem Sehen behindert */
export function accessibilityIssues(editor: Editor): Issue[] {
  const issues: Issue[] = []
  let level = 0
  let headings = 0
  let length = 0
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'image' && !String(node.attrs.alt ?? '').trim()) issues.push({ text: 'Bild ohne Alternativtext', pos })
    if (node.type.name === 'heading') {
      headings++
      if (!node.textContent.trim()) issues.push({ text: 'Leere Überschrift', pos })
      if (node.attrs.level > level + 1) issues.push({ text: `Überschrift ${node.attrs.level} überspringt eine Ebene`, pos })
      level = node.attrs.level
    }
    if (node.type.name === 'table' && node.firstChild?.firstChild?.type.name !== 'tableHeader') issues.push({ text: 'Tabelle ohne Kopfzeile', pos })
    if (node.isText) {
      length += node.text!.length
      if (node.marks.some((m) => m.type.name === 'link') && /^(hier|klick hier|link|mehr)$/i.test(node.text!.trim())) issues.push({ text: `Linktext „${node.text!.trim()}“ sagt nichts aus`, pos })
    }
  })
  if (!headings && length > 1500) issues.push({ text: 'Langer Text ohne Überschriften', pos: 0 })
  return issues
}
