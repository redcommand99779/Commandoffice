// Pixel-Bearbeitung für Zuschneiden, Drehen, Spiegeln und Freistellen. Gerechnet wird immer vom
// Original aus, damit sich alles ändern und zurücknehmen lässt.

export type Edits = {
  /** Abgeschnittener Anteil links, oben, rechts, unten (0 bis 1), bezogen auf das gedrehte Bild */
  crop: [number, number, number, number]
  rotate: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
  /** Toleranz beim Entfernen des Hintergrunds, 0 = aus */
  cutout: number
}

export const noEdits: Edits = { crop: [0, 0, 0, 0], rotate: 0, flipH: false, flipV: false, cutout: 0 }

export const isUnedited = (e: Edits) => e.crop.every((v) => v === 0) && e.rotate === 0 && !e.flipH && !e.flipV && !e.cutout

export function parseEdits(value: unknown): Edits | null {
  if (!value || typeof value !== 'object') return null
  const e = value as Partial<Edits>
  const crop = Array.isArray(e.crop) && e.crop.length === 4 && e.crop.every((v) => typeof v === 'number' && v >= 0 && v < 1) ? (e.crop as Edits['crop']) : noEdits.crop
  return {
    crop,
    rotate: e.rotate === 90 || e.rotate === 180 || e.rotate === 270 ? e.rotate : 0,
    flipH: e.flipH === true,
    flipV: e.flipV === true,
    cutout: typeof e.cutout === 'number' ? Math.min(200, Math.max(0, e.cutout)) : 0
  }
}

/** Dreht das, was man sieht, um 90 Grad; der Ausschnitt dreht sich mit */
export function turn(e: Edits, clockwise: boolean): Edits {
  const [l, t, r, b] = e.crop
  return { ...e, rotate: ((e.rotate + (clockwise ? 90 : 270)) % 360) as Edits['rotate'], crop: clockwise ? [b, l, t, r] : [t, r, b, l] }
}

/** Spiegelt das, was man sieht. Gespiegelt wird vor dem Drehen, deshalb kehrt sich die Drehung um. */
export function flip(e: Edits, horizontal: boolean): Edits {
  const [l, t, r, b] = e.crop
  return {
    ...e,
    rotate: ((360 - e.rotate) % 360) as Edits['rotate'],
    flipH: horizontal ? !e.flipH : e.flipH,
    flipV: horizontal ? e.flipV : !e.flipV,
    crop: horizontal ? [r, t, l, b] : [l, b, r, t]
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Bild nicht lesbar'))
    image.src = src
  })
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!]
}

/** Macht den Hintergrund durchsichtig: alles, was vom Rand aus zusammenhängend die Farbe der Ecken hat */
function removeBackground(context: CanvasRenderingContext2D, width: number, height: number, tolerance: number): void {
  const data = context.getImageData(0, 0, width, height)
  const px = data.data
  const corners = [0, width - 1, (height - 1) * width, height * width - 1]
  const reference = [0, 1, 2].map((c) => corners.reduce((sum, i) => sum + px[i * 4 + c], 0) / 4)
  const seen = new Uint8Array(width * height)
  const stack: number[] = []
  const visit = (i: number) => {
    if (seen[i]) return
    seen[i] = 1
    const o = i * 4
    if (Math.hypot(px[o] - reference[0], px[o + 1] - reference[1], px[o + 2] - reference[2]) <= tolerance) {
      px[o + 3] = 0
      stack.push(i)
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    visit(y * width)
    visit(y * width + width - 1)
  }
  while (stack.length) {
    const i = stack.pop()!
    const x = i % width
    if (x > 0) visit(i - 1)
    if (x < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i < width * (height - 1)) visit(i + width)
  }
  context.putImageData(data, 0, 0)
}

const outputType = (source: string, transparent: boolean) => (source.startsWith('data:image/jpeg') && !transparent ? 'image/jpeg' : 'image/png')

export async function renderEdits(original: string, edits: Edits): Promise<string> {
  const image = await loadImage(original)
  const width = image.naturalWidth
  const height = image.naturalHeight
  const sideways = edits.rotate === 90 || edits.rotate === 270
  const [turned, context] = canvasOf(sideways ? height : width, sideways ? width : height)
  context.translate(turned.width / 2, turned.height / 2)
  context.rotate((edits.rotate * Math.PI) / 180)
  context.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1)
  context.drawImage(image, -width / 2, -height / 2)
  context.resetTransform()
  if (edits.cutout) removeBackground(context, turned.width, turned.height, edits.cutout)

  const [l, t, r, b] = edits.crop
  const [result, target] = canvasOf(turned.width * (1 - l - r), turned.height * (1 - t - b))
  target.drawImage(turned, Math.round(turned.width * l), Math.round(turned.height * t), result.width, result.height, 0, 0, result.width, result.height)
  return result.toDataURL(outputType(original, edits.cutout > 0), 0.92)
}

/** Verkleinert ein Bild auf höchstens diese Breite in Pixeln */
export async function shrink(src: string, maxWidth: number): Promise<string> {
  const image = await loadImage(src)
  if (image.naturalWidth <= maxWidth) return src
  const [canvas, context] = canvasOf(maxWidth, (image.naturalHeight * maxWidth) / image.naturalWidth)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const result = canvas.toDataURL(src.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png', 0.85)
  return result.length < src.length ? result : src
}
