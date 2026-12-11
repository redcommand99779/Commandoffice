import type { Node as PMNode } from '@tiptap/pm/model'
import type { PageSettings } from './pageSettings'

// Abschnitte: Ein Abschnittsumbruch ist ein Seitenumbruch, ab dem eigene Kopf- und Fußzeilen gelten können.
// Ohne eigenen Text (null) ist die Zeile mit dem vorherigen Abschnitt verknüpft.

export type SectionBreak = { pos: number; header: string | null; footer: string | null }
export type SectionText = { header: string; footer: string }

const own = (value: unknown) => (typeof value === 'string' ? value.slice(0, 200) : null)

export function sectionBreaks(doc: PMNode): SectionBreak[] {
  const list: SectionBreak[] = []
  doc.forEach((node, pos) => {
    if (node.type.name === 'pageBreak' && node.attrs.section) list.push({ pos, header: own(node.attrs.header), footer: own(node.attrs.footer) })
  })
  return list
}

/** Der geltende Text je Abschnitt; Abschnitt 0 ist der Anfang des Dokuments */
export function sectionTexts(page: PageSettings, doc: PMNode): SectionText[] {
  const list: SectionText[] = [{ header: page.header, footer: page.footer }]
  for (const section of sectionBreaks(doc)) {
    const before = list[list.length - 1]
    list.push({ header: section.header ?? before.header, footer: section.footer ?? before.footer })
  }
  return list
}
