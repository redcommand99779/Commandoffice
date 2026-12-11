import Image from '@tiptap/extension-image'
import type { Editor } from '@tiptap/react'
import { NodeSelection, type EditorState } from '@tiptap/pm/state'
import { isUnedited, loadImage, noEdits, parseEdits, renderEdits, shrink, type Edits } from './imageEdit'

// Bildformat: Anordnung, Rahmen, Effekte und Farbkorrekturen hängen als Attribute am Bild. Zuschneiden,
// Drehen und Freistellen rechnen ein neues Bild aus; das Original bleibt als Attribut erhalten.

export const layouts = {
  inline: 'Links, im Text',
  center: 'Zentriert',
  right: 'Rechts',
  'float-left': 'Links, Text fließt rechts herum',
  'float-right': 'Rechts, Text fließt links herum'
} as const
export type ImageLayout = keyof typeof layouts

export const borderWidths = { '': 'Kein Rahmen', thin: 'Dünner Rahmen', medium: 'Mittlerer Rahmen', thick: 'Dicker Rahmen' } as const
export type BorderWidth = keyof typeof borderWidths

export const borderColors = { black: '#1d1236', gray: '#8a8196', pink: '#ff2ec9', blue: '#72aef5', green: '#3cb371', red: '#e5484d', white: '#ffffff' } as const
export type BorderColor = keyof typeof borderColors

export const borderStyles = { solid: 'Durchgezogene Linie', dashed: 'Gestrichelte Linie', dotted: 'Gepunktete Linie', double: 'Doppelte Linie' } as const
export type BorderStyle = keyof typeof borderStyles

export const glows = { '': 'Kein Glühen', pink: 'Glühen Pink', blue: 'Glühen Hellblau', yellow: 'Glühen Gelb' } as const
export type Glow = keyof typeof glows

export const tones = { '': 'Keine Färbung', sepia: 'Sepia', bw: 'Schwarzweiß', washout: 'Ausgewaschen', pink: 'Pink', blue: 'Hellblau' } as const
export type Tone = keyof typeof tones

export const artEffects = { '': 'Kein Effekt', posterize: 'Posterisieren', emboss: 'Prägung', sketch: 'Bleistiftskizze', invert: 'Negativ' } as const
export type ArtEffect = keyof typeof artEffects

export const sharpness = { soften: 'Weichzeichnen', '': 'Normal', sharpen: 'Scharfstellen' } as const
export type Sharpness = keyof typeof sharpness

/** Farbkorrekturen, die das Bild nicht verändern, sondern nur anders anzeigen */
export type Look = { brightness: number; contrast: number; saturation: number; tone: Tone; art: ArtEffect; sharp: Sharpness; transparency: number }
export const plainLook: Look = { brightness: 0, contrast: 0, saturation: 100, tone: '', art: '', sharp: '', transparency: 0 }

const clamp = (value: unknown, min: number, max: number, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)

function parseLook(value: unknown): Look | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Partial<Look>
  const pick = <T extends string>(key: unknown, allowed: object) => (typeof key === 'string' && Object.hasOwn(allowed, key) ? (key as T) : ('' as T))
  return {
    brightness: clamp(v.brightness, -80, 80, 0),
    contrast: clamp(v.contrast, -80, 80, 0),
    saturation: clamp(v.saturation, 0, 300, 100),
    tone: pick<Tone>(v.tone, tones),
    art: pick<ArtEffect>(v.art, artEffects),
    sharp: pick<Sharpness>(v.sharp, sharpness),
    transparency: clamp(v.transparency, 0, 95, 0)
  }
}

const toneFilters: Record<Tone, string> = {
  '': '',
  sepia: 'sepia(1)',
  bw: 'grayscale(1) contrast(6)',
  washout: 'brightness(1.5) contrast(0.4)',
  pink: 'grayscale(1) sepia(1) saturate(4) hue-rotate(275deg)',
  blue: 'grayscale(1) sepia(1) saturate(3) hue-rotate(175deg)'
}
// url(#co-…) verweist auf die Filter in ImageFilters.tsx
const artFilters: Record<ArtEffect, string> = { '': '', posterize: 'url(#co-posterize)', emboss: 'url(#co-emboss)', sketch: 'url(#co-sketch)', invert: 'invert(1)' }

export function lookStyle(look: Look, gray: boolean): string {
  const filter = [
    look.brightness && `brightness(${1 + look.brightness / 100})`,
    look.contrast && `contrast(${1 + look.contrast / 100})`,
    look.saturation !== 100 && `saturate(${look.saturation / 100})`,
    gray && 'grayscale(1)',
    toneFilters[look.tone],
    artFilters[look.art],
    look.sharp === 'sharpen' && 'url(#co-sharpen)',
    look.sharp === 'soften' && 'blur(1.5px)'
  ].filter(Boolean)
  return [filter.length ? `filter: ${filter.join(' ')}` : '', look.transparency ? `opacity: ${1 - look.transparency / 100}` : ''].filter(Boolean).join('; ')
}

const readJson = (el: HTMLElement, name: string): unknown => {
  try {
    return JSON.parse(el.getAttribute(name) ?? 'null')
  } catch {
    return null
  }
}

export const FormattedImage = Image.extend({
  // Größe und Aussehen werden beim Aufbau der Ansicht übernommen. Ändert sich etwas, baut ProseMirror sie neu auf.
  addNodeView() {
    const factory = this.parent?.()
    if (!factory) return null
    return (props) => {
      const view = factory(props)
      const original = view.update?.bind(view)
      const initial = props.node.attrs
      view.update = (node, decorations, innerDecorations) => {
        if (node.type === props.node.type && Object.keys(initial).some((key) => node.attrs[key] !== initial[key])) return false
        return original ? original(node, decorations, innerDecorations) : true
      }
      return view
    }
  },

  addAttributes() {
    const flag = (name: string) => ({
      default: false,
      parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) === 'true',
      renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { [`data-${name}`]: 'true' } : {})
    })
    return {
      ...this.parent?.(),
      layout: {
        default: 'inline',
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-layout') as ImageLayout) in layouts ? el.getAttribute('data-layout') : 'inline',
        renderHTML: (attrs: Record<string, unknown>) => (attrs.layout && attrs.layout !== 'inline' ? { 'data-layout': attrs.layout } : {})
      },
      border: {
        default: '',
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-border') as BorderWidth) in borderWidths ? el.getAttribute('data-border') : '',
        renderHTML: (attrs: Record<string, unknown>) => (attrs.border ? { 'data-border': attrs.border } : {})
      },
      borderColor: {
        default: 'black',
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-border-color') as BorderColor) in borderColors ? el.getAttribute('data-border-color') : 'black',
        renderHTML: (attrs: Record<string, unknown>) => (attrs.borderColor && attrs.borderColor !== 'black' ? { 'data-border-color': attrs.borderColor } : {})
      },
      rounded: flag('rounded'),
      shadow: flag('shadow'),
      // Das Filter-Aussehen setzt "look"; ohne Korrekturen genügt die Regel im Stylesheet
      gray: flag('gray'),
      borderStyle: {
        default: 'solid',
        parseHTML: (el: HTMLElement) => (Object.hasOwn(borderStyles, el.getAttribute('data-border-style') ?? '') ? el.getAttribute('data-border-style') : 'solid'),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.borderStyle && attrs.borderStyle !== 'solid' ? { 'data-border-style': attrs.borderStyle } : {})
      },
      glow: {
        default: '',
        parseHTML: (el: HTMLElement) => (Object.hasOwn(glows, el.getAttribute('data-glow') ?? '') ? el.getAttribute('data-glow') : ''),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.glow ? { 'data-glow': attrs.glow } : {})
      },
      oval: flag('oval'),
      soft: flag('soft'),
      reflection: flag('reflection'),
      look: {
        default: null,
        parseHTML: (el: HTMLElement) => parseLook(readJson(el, 'data-look')),
        renderHTML: (attrs: Record<string, unknown>) => {
          const look = attrs.look as Look | null
          if (!look) return {}
          const style = lookStyle(look, attrs.gray === true)
          return { 'data-look': JSON.stringify(look), ...(style ? { style } : {}) }
        }
      },
      edits: {
        default: null,
        parseHTML: (el: HTMLElement) => parseEdits(readJson(el, 'data-edits')),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.edits ? { 'data-edits': JSON.stringify(attrs.edits) } : {})
      },
      original: {
        default: null,
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-original')?.startsWith('data:image/') ? el.getAttribute('data-original') : null),
        renderHTML: (attrs: Record<string, unknown>) => (attrs.original ? { 'data-original': attrs.original } : {})
      }
    }
  }
}).configure({
  allowBase64: true,
  resize: {
    enabled: true,
    directions: ['bottom-right'],
    minWidth: 40,
    minHeight: 40,
    alwaysPreserveAspectRatio: true
  }
})

export type ImageAttrs = {
  src: string | null
  alt: string | null
  width: number | null
  height: number | null
  layout: ImageLayout
  border: BorderWidth
  borderColor: BorderColor
  rounded: boolean
  shadow: boolean
  gray: boolean
  borderStyle: BorderStyle
  glow: Glow
  oval: boolean
  soft: boolean
  reflection: boolean
  look: Look | null
  edits: Edits | null
  original: string | null
}

/** Das ausgewählte Bild, sonst null */
export function selectedImage(state: EditorState): { pos: number; attrs: ImageAttrs } | null {
  const selection = state.selection
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return null
  return { pos: selection.from, attrs: selection.node.attrs as ImageAttrs }
}

export function updateImage(editor: Editor, patch: Partial<ImageAttrs>): void {
  const found = selectedImage(editor.state)
  if (!found) return
  editor.view.dispatch(editor.state.tr.setNodeMarkup(found.pos, undefined, { ...found.attrs, ...patch }))
}

/** Natürliche Größe des ausgewählten Bildes in Pixeln */
export function naturalSize(editor: Editor): { width: number; height: number } | null {
  const found = selectedImage(editor.state)
  if (!found) return null
  const dom = editor.view.nodeDOM(found.pos)
  const img = dom instanceof HTMLElement ? dom.querySelector('img') : null
  return img && img.naturalWidth > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null
}

const PX_PER_CM = 96 / 2.54
export const toCm = (px: number) => Math.round((px / PX_PER_CM) * 10) / 10
export const toPx = (cm: number) => Math.round(cm * PX_PER_CM)

/** Aktuelle Größe in Pixeln: die eingestellte, sonst die natürliche */
export function currentSize(editor: Editor): { width: number; height: number } | null {
  const found = selectedImage(editor.state)
  const natural = naturalSize(editor)
  if (!found || !natural) return null
  const { width, height } = found.attrs
  if (width && height) return { width, height }
  if (width) return { width, height: Math.round((width * natural.height) / natural.width) }
  return natural
}

/** Stellt Breite oder Höhe ein. Das andere Maß folgt dem Seitenverhältnis, das Bild wird nie verzerrt. */
export function resizeImage(editor: Editor, size: { width?: number; height?: number }): void {
  const natural = naturalSize(editor)
  const now = currentSize(editor)
  if (!natural || !now) return
  const ratio = natural.width / natural.height
  let { width, height } = { ...now, ...size }
  if (size.width !== undefined) height = Math.round(width / ratio)
  else if (size.height !== undefined) width = Math.round(height * ratio)
  updateImage(editor, { width: Math.max(20, width), height: Math.max(20, height) })
}

export function resetImageSize(editor: Editor): void {
  updateImage(editor, { width: null, height: null })
}

export async function replaceImage(editor: Editor): Promise<void> {
  try {
    const src = await window.api.pickImage()
    if (src) updateImage(editor, { src, original: null, edits: null, width: null, height: null })
  } catch {
    await window.api.showError('Die Bilddatei konnte nicht gelesen werden.')
  }
}

export function deleteImage(editor: Editor): void {
  const found = selectedImage(editor.state)
  if (found) editor.chain().focus().deleteSelection().run()
}

export function setLook(editor: Editor, patch: Partial<Look>): void {
  const found = selectedImage(editor.state)
  if (!found) return
  const look = { ...plainLook, ...found.attrs.look, ...patch }
  const plain = (Object.keys(plainLook) as (keyof Look)[]).every((key) => look[key] === plainLook[key])
  updateImage(editor, { look: plain ? null : look })
}

/** Vorlagen für das Aussehen des Bildes: Rahmen und Effekte in einem Schritt */
const noFrame = { border: '', borderColor: 'black', borderStyle: 'solid', rounded: false, shadow: false, oval: false, soft: false, reflection: false, glow: '' } as const
export const pictureStyles = {
  none: { label: 'Ohne Vorlage', attrs: noFrame },
  white: { label: 'Weißer Rahmen', attrs: { ...noFrame, border: 'thick', borderColor: 'white', shadow: true } },
  black: { label: 'Schwarzer Rahmen', attrs: { ...noFrame, border: 'medium' } },
  shadow: { label: 'Schlagschatten', attrs: { ...noFrame, shadow: true } },
  rounded: { label: 'Abgerundet', attrs: { ...noFrame, rounded: true, shadow: true } },
  soft: { label: 'Weiche Kanten', attrs: { ...noFrame, soft: true } },
  reflection: { label: 'Spiegelung', attrs: { ...noFrame, rounded: true, reflection: true } },
  oval: { label: 'Oval mit Glühen', attrs: { ...noFrame, oval: true, glow: 'pink' } }
} as const
export type PictureStyle = keyof typeof pictureStyles

/** Zuschneiden, Drehen, Spiegeln, Freistellen: rechnet vom Original aus neu und passt die Größe an */
export async function editImage(editor: Editor, change: (edits: Edits) => Edits): Promise<void> {
  const found = selectedImage(editor.state)
  const size = currentSize(editor)
  const natural = naturalSize(editor)
  if (!found || !size || !natural) return
  const { src, original, width } = found.attrs
  const base = original ?? src
  if (!base) return
  const edits = change(found.attrs.edits ?? noEdits)
  try {
    const next = isUnedited(edits) ? base : await renderEdits(base, edits)
    const rendered = await loadImage(next)
    // Inzwischen etwas anderes ausgewählt? Dann nichts ändern.
    if (selectedImage(editor.state)?.attrs.src !== src) return
    // Der Maßstab bleibt: wer die Hälfte wegschneidet, bekommt ein halb so großes Bild
    const scale = size.width / natural.width
    updateImage(editor, {
      src: next,
      original: isUnedited(edits) ? null : base,
      edits: isUnedited(edits) ? null : edits,
      width: width ? Math.round(rendered.naturalWidth * scale) : null,
      height: width ? Math.round(rendered.naturalHeight * scale) : null
    })
  } catch {
    await window.api.showError('Dieses Bild lässt sich nicht bearbeiten.')
  }
}

/** Alle Korrekturen, Effekte und Zuschnitte zurücknehmen */
export function resetImage(editor: Editor): void {
  const found = selectedImage(editor.state)
  if (!found) return
  updateImage(editor, { ...noFrame, gray: false, look: null, edits: null, original: null, src: found.attrs.original ?? found.attrs.src, width: null, height: null })
}

/** Rechnet das Bild auf die doppelte Anzeigebreite herunter und wirft das Original weg */
export async function compressImage(editor: Editor): Promise<void> {
  const found = selectedImage(editor.state)
  const size = currentSize(editor)
  if (!found?.attrs.src || !size) return
  const { src } = found.attrs
  try {
    const next = await shrink(src, size.width * 2)
    if (selectedImage(editor.state)?.attrs.src !== src) return
    updateImage(editor, { src: next, original: null, edits: null, width: size.width, height: size.height })
  } catch {
    await window.api.showError('Dieses Bild lässt sich nicht komprimieren.')
  }
}

/** Alle Bilder des Dokuments, für den Auswahlbereich */
export function listImages(state: EditorState): { pos: number; name: string }[] {
  const images: { pos: number; name: string }[] = []
  state.doc.descendants((node, pos) => {
    if (node.type.name === 'image') images.push({ pos, name: node.attrs.alt ? String(node.attrs.alt).slice(0, 40) : `Bild ${images.length + 1}` })
    return !node.isTextblock || node.childCount > 0
  })
  return images
}
