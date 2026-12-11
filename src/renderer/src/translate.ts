// Englische Oberfläche: Die Texte werden auf Deutsch geschrieben und hier beim Anzeigen ersetzt.
// Der Inhalt des Dokuments und eigene Eingaben bleiben, wie sie sind.
import { patterns, words } from './translations'

export type Language = 'de' | 'en'

const ATTRIBUTES = ['title', 'aria-label', 'placeholder']
/** Hier steht Text des Benutzers */
const KEEP = '.tiptap, .page-margins, .print-watermark, .watermark, .nav-item, .comment-card textarea, .comment-quote, .comment-meta strong, .recent button, [data-keep]'

export function english(text: string): string {
  const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!
  const [, before, core, after] = match
  if (!core) return text
  // Aufklapp-Pfeil und Häkchen gehören nicht zum Wort
  const parts = core.match(/^(✓\s*)?([\s\S]*?)(\s*▾)?$/)!
  const [, tick = '', word, arrow = ''] = parts
  let result = Object.hasOwn(words, word) ? words[word] : undefined
  if (result === undefined) {
    for (const [pattern, replacement] of patterns) {
      if (!pattern.test(word)) continue
      result = word.replace(pattern, replacement)
      break
    }
  }
  return result === undefined ? text : before + tick + result + arrow + after
}

// Zu jedem geänderten Knoten: der deutsche Text und was daraus gemacht wurde
const texts = new WeakMap<Node, { german: string; shown: string }>()
const attributes = new WeakMap<Element, Record<string, { german: string; shown: string }>>()
let language: Language = 'de'
let observer: MutationObserver | null = null

function text(node: Node) {
  const parent = node.parentElement
  if (!parent || parent.closest(KEEP)) return
  const now = node.nodeValue ?? ''
  const known = texts.get(node)
  // Hat React den Text neu gesetzt, gilt er als neues Original
  const german = known && now === known.shown ? known.german : now
  const shown = language === 'en' ? english(german) : german
  if (shown !== german || known) texts.set(node, { german, shown })
  if (shown !== now) node.nodeValue = shown
}

function attribute(element: Element, name: string) {
  const now = element.getAttribute(name)
  // Das Element selbst darf Benutzertext enthalten, sein Hinweistext wird trotzdem übersetzt
  if (now === null || element.parentElement?.closest(KEEP)) return
  const all = attributes.get(element) ?? {}
  const known = all[name]
  const german = known && now === known.shown ? known.german : now
  const shown = language === 'en' ? english(german) : german
  if (shown !== german || known) attributes.set(element, { ...all, [name]: { german, shown } })
  if (shown !== now) element.setAttribute(name, shown)
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return text(root)
  if (!(root instanceof Element)) return
  for (const name of ATTRIBUTES) attribute(root, name)
  if (root.matches(KEEP)) return
  root.childNodes.forEach(walk)
}

export function setLanguage(next: Language) {
  if (next === language) return
  language = next
  document.documentElement.lang = next
  observer?.disconnect()
  walk(document.body)
  if (next !== 'en') return
  observer ??= new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'characterData') text(change.target)
      else if (change.type === 'attributes') attribute(change.target as Element, change.attributeName!)
      else change.addedNodes.forEach(walk)
    }
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES })
}
