// Alles, was man in den Einstellungen umstellen kann. Es bleibt auf diesem PC gespeichert.
import { useSyncExternalStore } from 'react'
import { setLanguage } from './translate'
import type { MarginSet, PaperSize } from './pageSettings'

export type ThemeChoice = 'light' | 'dark' | 'system'

export type Settings = {
  language: 'de' | 'en'
  theme: ThemeChoice
  colorFrom: string
  colorTo: string
  /** Farbe hinter dem Blatt und auf der Startseite; leer = passend zum Farbschema */
  background: string
  font: string
  /** Größe der Oberfläche in Prozent */
  scale: number
  corners: 'round' | 'square'
  labels: boolean
  hiddenTabs: string[]
  start: 'page' | 'document'
  zoom: number
  ruler: boolean
  marks: boolean
  spellcheck: boolean
  spellLanguage: string
  paperSize: PaperSize
  margins: MarginSet
}

export const colorPresets = [
  { name: 'Neonpink', from: '#ff2ec9', to: '#72aef5' },
  { name: 'Ozean', from: '#0ea5e9', to: '#34d399' },
  { name: 'Sonnenuntergang', from: '#f97316', to: '#f472b6' },
  { name: 'Wald', from: '#22a55b', to: '#a3d65c' },
  { name: 'Violett', from: '#7c3aed', to: '#c084fc' },
  { name: 'Kirsche', from: '#e11d48', to: '#fb923c' },
  { name: 'Graphit', from: '#64748b', to: '#cbd5e1' }
]

export const ribbonTabs = ['Datei', 'Start', 'Einfügen', 'Zeichnen', 'Entwurf', 'Layout', 'Referenzen', 'Sendungen', 'Überprüfen', 'Ansicht', 'Entwicklertools', 'Hilfe']

export const spellLanguages: Record<string, string> = { 'de-DE': 'Deutsch', 'en-US': 'Englisch (USA)', 'en-GB': 'Englisch (GB)', fr: 'Französisch', 'es-ES': 'Spanisch', 'it-IT': 'Italienisch' }

export const uiFonts = ['Segoe UI', 'Arial', 'Verdana', 'Calibri', 'Georgia', 'Consolas', 'Comic Sans MS']

export const defaultSettings: Settings = {
  language: 'de',
  theme: 'light',
  colorFrom: colorPresets[0].from,
  colorTo: colorPresets[0].to,
  background: '',
  font: 'Segoe UI',
  scale: 100,
  corners: 'round',
  labels: true,
  hiddenTabs: [],
  start: 'page',
  zoom: 100,
  ruler: false,
  marks: false,
  spellcheck: true,
  spellLanguage: 'de-DE',
  paperSize: 'A4',
  margins: 'normal'
}

const KEY = 'settings'
const color = /^#[0-9a-f]{6}$/i

function load(): Settings {
  let saved: Partial<Settings> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {}
  // Was früher einzeln gespeichert wurde, bleibt erhalten
  const old: Partial<Settings> = {
    ...(localStorage.getItem('commandoffice-theme') === 'dark' && { theme: 'dark' as const }),
    ...(localStorage.getItem('spellcheck') === 'off' && { spellcheck: false }),
    ...(localStorage.getItem('spell.language') && { spellLanguage: localStorage.getItem('spell.language')! })
  }
  const all = { ...defaultSettings, ...old, ...saved }
  // Unbrauchbare Werte fallen auf den Standard zurück
  if (!color.test(all.colorFrom)) all.colorFrom = defaultSettings.colorFrom
  if (!color.test(all.colorTo)) all.colorTo = defaultSettings.colorTo
  if (all.background && !color.test(all.background)) all.background = ''
  if (!uiFonts.includes(all.font)) all.font = defaultSettings.font
  if (!Array.isArray(all.hiddenTabs)) all.hiddenTabs = []
  all.scale = Math.min(150, Math.max(70, Number(all.scale) || 100))
  return all
}

let current = load()
const listeners = new Set<() => void>()
const system = window.matchMedia('(prefers-color-scheme: dark)')

export const getSettings = () => current

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  localStorage.setItem(KEY, JSON.stringify(current))
  apply()
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useSettings = () => useSyncExternalStore(subscribe, getSettings)

export const isDark = (settings: Settings) => settings.theme === 'dark' || (settings.theme === 'system' && system.matches)

/** Wie hell eine Farbe wirkt, von 0 (schwarz) bis 1 (weiß) */
function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Überträgt das Aussehen auf die ganze Oberfläche */
function apply() {
  const root = document.documentElement
  const s = current
  root.dataset.theme = isDark(s) ? 'dark' : 'light'
  root.dataset.corners = s.corners
  root.dataset.labels = s.labels ? 'on' : 'off'
  // Nur bei anderen Farben werden die hellen Töne neu gemischt, sonst bleibt alles wie gewohnt
  root.dataset.colors = s.colorFrom === defaultSettings.colorFrom && s.colorTo === defaultSettings.colorTo ? 'standard' : 'custom'
  root.dataset.font = s.font === defaultSettings.font ? 'standard' : 'custom'
  root.style.setProperty('--pink', s.colorFrom)
  root.style.setProperty('--blue', s.colorTo)
  // Auf dunklen Farbverläufen steht die Schrift weiß
  const darkColors = (brightness(s.colorFrom) + brightness(s.colorTo)) / 2 < 0.25
  root.dataset.ongrad = darkColors ? 'light' : 'dark'
  root.style.setProperty('--on-grad', darkColors ? '#ffffff' : '#1d1236')
  if (s.background) root.style.setProperty('--backdrop', s.background)
  else root.style.removeProperty('--backdrop')
  root.style.setProperty('--ui-font', `'${s.font}', 'Segoe UI', sans-serif`)
  setLanguage(s.language)
  void window.api.setUiZoom(s.scale / 100)
  void window.api.setUiLanguage(s.language)
  void window.api.setSpellLanguage(s.spellLanguage)
}

system.addEventListener('change', () => (apply(), listeners.forEach((listener) => listener())))
apply()

// Das Fenster „Einstellungen“ lässt sich von überall öffnen
let open = false
const openListeners = new Set<() => void>()

export function showSettings(show = true) {
  open = show
  openListeners.forEach((listener) => listener())
}

export const useSettingsOpen = () =>
  useSyncExternalStore(
    (listener) => (openListeners.add(listener), () => void openListeners.delete(listener)),
    () => open
  )
