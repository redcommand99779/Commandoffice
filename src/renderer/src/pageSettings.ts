import type { SectionText } from './sections'
import { borderStyles, defaultDesign, normalizeDesign, type BorderStyle, type Design } from './design'
export type Align = 'left' | 'center' | 'right'

export const paperSizes = {
  A4: { name: 'A4', mm: [210, 297] },
  A5: { name: 'A5', mm: [148, 210] },
  Letter: { name: 'Letter', mm: [215.9, 279.4] },
  Legal: { name: 'Legal', mm: [215.9, 355.6] },
  DL: { name: 'Umschlag DL', mm: [110, 220] }
} as const

export type PaperSize = keyof typeof paperSizes

// Abstände in Millimetern: v = oben und unten, h = links und rechts
export const marginSets = {
  normal: { name: 'Normal', v: 25, h: 25 },
  narrow: { name: 'Schmal', v: 12.7, h: 12.7 },
  moderate: { name: 'Mittel', v: 25, h: 19 },
  wide: { name: 'Breit', v: 25, h: 50 }
} as const

export type MarginSet = keyof typeof marginSets

export type Paper = 'plain' | 'lined' | 'grid' | 'dots'

export type PageSettings = {
  size: PaperSize
  landscape: boolean
  margins: MarginSet
  header: string
  headerAlign: Align
  footer: string
  footerAlign: Align
  /** Wo die Seitenzahl steht */
  numbers: 'none' | Align
  /** „Seite 2 von 5“ statt „2“ */
  ofTotal: boolean
  /** Die erste Seite hat eigene Zeilen und keine Seitenzahl (Titelblatt) */
  firstDifferent: boolean
  firstHeader: string
  firstFooter: string
  /** Gerade Seiten haben eigene Zeilen */
  oddEven: boolean
  evenHeader: string
  evenFooter: string
  /** Text quer über jede Seite, leer = keiner */
  watermark: string
  /** Farbe des Papiers am Bildschirm, leer = weiß */
  pageColor: string
  /** Zeilennummern am Rand: keine, fortlaufend oder auf jeder Seite neu */
  lineNumbers: 'none' | 'continuous' | 'page'
  /** Automatische Silbentrennung */
  hyphenate: boolean
  /** Farben, Schriften und Formatsatz (Reiter Entwurf) */
  design: Design
  /** Rahmen um jede Seite */
  border: BorderStyle
  borderColor: string
  /** Linien oder Karos auf dem Blatt (Reiter Zeichnen) */
  paper: Paper
}

export const defaultPage: PageSettings = {
  size: 'A4',
  landscape: false,
  margins: 'normal',
  header: '',
  headerAlign: 'center',
  footer: '',
  footerAlign: 'center',
  numbers: 'none',
  ofTotal: false,
  firstDifferent: false,
  firstHeader: '',
  firstFooter: '',
  oddEven: false,
  evenHeader: '',
  evenFooter: '',
  watermark: '',
  pageColor: '',
  lineNumbers: 'none',
  hyphenate: false,
  design: defaultDesign,
  border: 'none',
  borderColor: '#000000',
  paper: 'plain'
}

export const aligns: Align[] = ['left', 'center', 'right']
export const alignNames: Record<Align, string> = { left: 'Links', center: 'Mitte', right: 'Rechts' }

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback

/** Macht aus beliebigen Daten aus einer Datei gültige Einstellungen. */
export function normalizePage(value: unknown): PageSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 200) : '')
  return {
    size: pick(v.size, Object.keys(paperSizes) as PaperSize[], 'A4'),
    landscape: v.landscape === true,
    margins: pick(v.margins, Object.keys(marginSets) as MarginSet[], 'normal'),
    header: text(v.header),
    headerAlign: pick(v.headerAlign, aligns, 'center'),
    footer: text(v.footer),
    footerAlign: pick(v.footerAlign, aligns, 'center'),
    numbers: pick(v.numbers, ['none', ...aligns] as const, 'none'),
    ofTotal: v.ofTotal === true,
    firstDifferent: v.firstDifferent === true,
    firstHeader: text(v.firstHeader),
    firstFooter: text(v.firstFooter),
    oddEven: v.oddEven === true,
    evenHeader: text(v.evenHeader),
    evenFooter: text(v.evenFooter),
    lineNumbers: pick(v.lineNumbers, ['none', 'continuous', 'page'] as const, 'none'),
    hyphenate: v.hyphenate === true,
    watermark: typeof v.watermark === 'string' ? v.watermark.slice(0, 40) : '',
    pageColor: typeof v.pageColor === 'string' && /^#[0-9a-f]{6}$/i.test(v.pageColor) ? v.pageColor : '',
    design: normalizeDesign(v.design),
    paper: pick(v.paper, ['plain', 'lined', 'grid', 'dots'] as const, 'plain'),
    border: pick(v.border, Object.keys(borderStyles) as BorderStyle[], 'none'),
    borderColor: typeof v.borderColor === 'string' && /^#[0-9a-f]{6}$/i.test(v.borderColor) ? v.borderColor : '#000000'
  }
}

/** Hat niemand etwas an der Seite eingestellt? Die Reihenfolge der Werte spielt keine Rolle. */
export const isDefaultPage = (page: PageSettings, standard: Design = defaultDesign) =>
  (Object.keys(defaultPage) as (keyof PageSettings)[]).every((key) => JSON.stringify(page[key]) === JSON.stringify(key === 'design' ? standard : defaultPage[key]))

const MM = 96 / 25.4
const GAP = 24

/** Alle Maße einer Seite in Pixeln bei 96 dpi. Die Ränder werden aufgerundet, damit am Bildschirm nie mehr auf eine Seite passt als beim Drucken. */
export function geometry(page: PageSettings) {
  const [w, h] = paperSizes[page.size].mm
  const [widthMm, heightMm] = page.landscape ? [h, w] : [w, h]
  const set = marginSets[page.margins]
  const width = Math.round(widthMm * MM)
  const height = Math.round(heightMm * MM)
  const vertical = Math.ceil(set.v * MM - 0.001)
  const side = Math.ceil(set.h * MM - 0.001)
  return { width, height, vertical, side, gap: GAP, pitch: height + GAP }
}

type Cells = Record<Align, string[]>
const JOIN = '  ·  '

/** Was auf einer Seite in Kopf- und Fußzeile steht */
export function pageParts(page: PageSettings, section: SectionText, number: number): SectionText & { numbered: boolean } {
  if (page.firstDifferent && number === 1) return { header: page.firstHeader, footer: page.firstFooter, numbered: false }
  if (page.oddEven && number % 2 === 0) return { header: page.evenHeader, footer: page.evenFooter, numbered: true }
  return { ...section, numbered: true }
}

/** Text der Kopfzeile, nach Position links, Mitte und rechts verteilt. */
export function headerCells(page: PageSettings, header: string): Record<Align, string> {
  return { left: '', center: '', right: '', [page.headerAlign]: header }
}

/** Text der Fußzeile einer Seite. Fußzeilentext und Seitenzahl dürfen sich eine Position teilen. */
export function footerCells(page: PageSettings, footer: string, numbered: boolean, number: number, total: number): Record<Align, string> {
  const cells: Cells = { left: [], center: [], right: [] }
  if (footer) cells[page.footerAlign].push(footer)
  if (numbered && page.numbers !== 'none') cells[page.numbers].push(page.ofTotal ? `Seite ${number} von ${total}` : String(number))
  return { left: cells.left.join(JOIN), center: cells.center.join(JOIN), right: cells.right.join(JOIN) }
}

const quote = (text: string) => JSON.stringify(text)
const style = `font: 9pt Calibri, 'Segoe UI', sans-serif; color: #6b7280; white-space: pre;`

/** Alle sechs Felder im Seitenrand; leere werden ausdrücklich abgeschaltet, damit sie nichts erben */
function marginBoxes(page: PageSettings, text: SectionText, numbered: boolean): string {
  const number = page.ofTotal ? [quote('Seite '), 'counter(page)', quote(' von '), 'counter(pages)'] : ['counter(page)']
  return aligns
    .map((align) => {
      const top = text.header && page.headerAlign === align ? quote(text.header) : 'none'
      const bottom: string[] = []
      if (text.footer && page.footerAlign === align) bottom.push(quote(text.footer))
      if (numbered && page.numbers === align) bottom.push(number.join(' '))
      return `@top-${align} { content: ${top}; ${style} } @bottom-${align} { content: ${bottom.length ? bottom.join(` ${quote(JOIN)} `) : 'none'}; ${style} }`
    })
    .join('\n')
}

/** Der Seitenrahmen liegt 10 mm vom Blattrand; der Rest des Rands wird zum Abstand zwischen Rahmen und Text. */
function pageFrame(page: PageSettings, set: { v: number; h: number }): string {
  if (page.border === 'none') return `margin: ${set.v}mm ${set.h}mm;`
  const edge = 10
  const width = page.border === 'thick' || page.border === 'double' ? 5 : 1.5
  const line = page.border === 'double' ? 'double' : page.border === 'dashed' ? 'dashed' : 'solid'
  const gap = (mm: number) => `calc(${mm - edge}mm - ${width}px)`
  return `margin: ${edge}mm; border: ${width}px ${line} ${page.borderColor}; padding: ${gap(set.v)} ${gap(set.h)};`
}

/** CSS für Kopf- und Fußzeile beim Drucken: Der Browser setzt Texte und Seitenzahlen in die Seitenränder. */
export function printCss(page: PageSettings, sections: SectionText[] = [{ header: page.header, footer: page.footer }]): string {
  const set = marginSets[page.margins]
  // „DL“ kennt der Druck nicht als Namen, dort stehen die Maße
  const [w, h] = paperSizes[page.size].mm
  const size = page.size === 'DL' ? (page.landscape ? `${h}mm ${w}mm` : `${w}mm ${h}mm`) : `${page.size} ${page.landscape ? 'landscape' : 'portrait'}`
  const even = { header: page.evenHeader, footer: page.evenFooter }
  const rules = [`@page { size: ${size}; ${pageFrame(page, set)} ${marginBoxes(page, sections[0], true)} }`]
  if (page.oddEven) rules.push(`@page :left { ${marginBoxes(page, even, true)} }`)
  if (page.firstDifferent) rules.push(`@page :first { ${marginBoxes(page, { header: page.firstHeader, footer: page.firstFooter }, false)} }`)
  // Ab jedem Abschnittsumbruch gilt eine eigene Seitenart
  let after = '.tiptap'
  for (let i = 1; i < sections.length; i++) {
    after += `${i === 1 ? ' >' : ' ~'} [data-section]`
    rules.push(`@media print { ${after} ~ * { page: section${i}; } }`)
    rules.push(`@page section${i} { ${marginBoxes(page, sections[i], true)} }`)
    if (page.oddEven) rules.push(`@page section${i}:left { ${marginBoxes(page, even, true)} }`)
  }
  return rules.join('\n')
}
