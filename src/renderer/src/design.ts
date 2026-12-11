import type { CSSProperties } from 'react'

// Reiter „Entwurf“: Farben, Schriftarten, Formatsätze, Absatzabstand und Seitenrahmen.
// Alles gilt für das ganze Dokument und steht in den Seiteneinstellungen.

/** heading: Überschriften, accent: Linien und Balken, soft: Flächen */
export const colorSets = {
  standard: { name: 'Standard', heading: '#1e3a8a', accent: '#2563eb', soft: '#e8eefc' },
  pink: { name: 'Neonpink', heading: '#c01b8e', accent: '#ff2ec9', soft: '#ffe6f7' },
  ozean: { name: 'Ozean', heading: '#0b5566', accent: '#0891b2', soft: '#e0f4f8' },
  wald: { name: 'Wald', heading: '#1f5130', accent: '#2f8f4e', soft: '#e5f4ea' },
  sonne: { name: 'Sonne', heading: '#9a4a07', accent: '#ea8a0b', soft: '#fdf0dc' },
  beere: { name: 'Beere', heading: '#5b2183', accent: '#8b3fc4', soft: '#f1e6fa' },
  rot: { name: 'Rot', heading: '#8f1d1d', accent: '#d33333', soft: '#fbe7e7' },
  grau: { name: 'Graustufen', heading: '#262626', accent: '#737373', soft: '#eeeeee' }
} as const

export const fontSets = {
  standard: { name: 'Calibri', heading: "Calibri, 'Segoe UI', sans-serif", body: "Calibri, 'Segoe UI', sans-serif" },
  klassisch: { name: 'Cambria · Calibri', heading: 'Cambria, Georgia, serif', body: "Calibri, 'Segoe UI', sans-serif" },
  buch: { name: 'Georgia · Georgia', heading: 'Georgia, serif', body: 'Georgia, serif' },
  modern: { name: 'Segoe UI', heading: "'Segoe UI', sans-serif", body: "'Segoe UI', sans-serif" },
  zeitung: { name: 'Times New Roman', heading: "'Times New Roman', serif", body: "'Times New Roman', serif" },
  klar: { name: 'Arial', heading: 'Arial, sans-serif', body: 'Arial, sans-serif' },
  weich: { name: 'Trebuchet · Candara', heading: "'Trebuchet MS', sans-serif", body: 'Candara, Calibri, sans-serif' }
} as const

export const styleSets = {
  standard: 'Standard',
  zentriert: 'Zentriert',
  linien: 'Linien',
  versal: 'Versalien',
  balken: 'Balken',
  seitenstrich: 'Seitenstrich',
  schlicht: 'Schlicht',
  nummeriert: 'Nummeriert'
} as const

export const spacings = {
  standard: { name: 'Standard', after: 8, line: 1.3 },
  ohne: { name: 'Kein Absatzabstand', after: 0, line: 1.15 },
  kompakt: { name: 'Kompakt', after: 4, line: 1.15 },
  eng: { name: 'Eng', after: 6, line: 1.2 },
  offen: { name: 'Offen', after: 10, line: 1.4 },
  locker: { name: 'Locker', after: 8, line: 1.6 },
  doppelt: { name: 'Doppelt', after: 8, line: 2 }
} as const

export const effectSets = { ohne: 'Ohne', schatten: 'Weicher Schatten', hart: 'Harter Schatten', leuchten: 'Leuchten' } as const

export const borderStyles = { none: 'Kein Rahmen', solid: 'Linie', thick: 'Dicke Linie', double: 'Doppellinie', dashed: 'Gestrichelt', shadow: 'Schatten' } as const

export type ColorSet = keyof typeof colorSets
export type FontSet = keyof typeof fontSets
export type StyleSet = keyof typeof styleSets
export type Spacing = keyof typeof spacings
export type EffectSet = keyof typeof effectSets
export type BorderStyle = keyof typeof borderStyles

export type Design = {
  colors: ColorSet
  fonts: FontSet
  styleSet: StyleSet
  spacing: Spacing
  effects: EffectSet
}

export const defaultDesign: Design = { colors: 'standard', fonts: 'standard', styleSet: 'standard', spacing: 'standard', effects: 'ohne' }

/** Fertige Zusammenstellungen, in Word „Designs“ */
export const themes: { name: string; design: Design }[] = [
  { name: 'Office', design: defaultDesign },
  { name: 'Commandoffice', design: { colors: 'pink', fonts: 'modern', styleSet: 'seitenstrich', spacing: 'standard', effects: 'leuchten' } },
  { name: 'Bericht', design: { colors: 'ozean', fonts: 'klassisch', styleSet: 'linien', spacing: 'offen', effects: 'ohne' } },
  { name: 'Natur', design: { colors: 'wald', fonts: 'weich', styleSet: 'standard', spacing: 'standard', effects: 'schatten' } },
  { name: 'Buch', design: { colors: 'grau', fonts: 'buch', styleSet: 'zentriert', spacing: 'locker', effects: 'ohne' } },
  { name: 'Plakat', design: { colors: 'sonne', fonts: 'klar', styleSet: 'balken', spacing: 'standard', effects: 'hart' } },
  { name: 'Fachtext', design: { colors: 'grau', fonts: 'zeitung', styleSet: 'nummeriert', spacing: 'eng', effects: 'ohne' } }
]

const pick = <T extends object>(value: unknown, set: T, fallback: keyof T) => (typeof value === 'string' && Object.hasOwn(set, value) ? (value as keyof T) : fallback)

export function normalizeDesign(value: unknown): Design {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return {
    colors: pick(v.colors, colorSets, 'standard'),
    fonts: pick(v.fonts, fontSets, 'standard'),
    styleSet: pick(v.styleSet, styleSets, 'standard'),
    spacing: pick(v.spacing, spacings, 'standard'),
    effects: pick(v.effects, effectSets, 'ohne')
  }
}

/** Die Werte als CSS-Variablen für das Blatt */
export function designVars(design: Design): CSSProperties {
  const color = colorSets[design.colors]
  const font = fontSets[design.fonts]
  const spacing = spacings[design.spacing]
  return {
    '--h-color': color.heading,
    '--accent': color.accent,
    '--soft': color.soft,
    '--h-font': font.heading,
    '--body-font': font.body,
    '--p-after': `${spacing.after}pt`,
    '--p-line': spacing.line
  } as CSSProperties
}

const STANDARD = 'design.standard'

/** „Als Standard festlegen“: So beginnen neue Dokumente */
export function standardDesign(): Design {
  try {
    return normalizeDesign(JSON.parse(localStorage.getItem(STANDARD) ?? '{}'))
  } catch {
    return defaultDesign
  }
}

export const setStandardDesign = (design: Design) => localStorage.setItem(STANDARD, JSON.stringify(design))
