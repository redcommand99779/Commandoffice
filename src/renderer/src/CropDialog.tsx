import type { Editor } from '@tiptap/react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { editImage, selectedImage } from './image'
import { noEdits, renderEdits, type Edits } from './imageEdit'

const ratios: [string, number | null][] = [
  ['Frei', null],
  ['1:1', 1],
  ['4:3', 4 / 3],
  ['3:2', 3 / 2],
  ['16:9', 16 / 9]
]

// Welche Seiten ein Griff verschiebt
const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
type Handle = (typeof handles)[number] | 'move'

/** Zuschneiden: Rahmen über dem ganzen Bild ziehen */
export default function CropDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const attrs = selectedImage(editor.state)?.attrs
  const [preview, setPreview] = useState<string | null>(null)
  const [crop, setCrop] = useState<Edits['crop']>(attrs?.edits?.crop ?? noEdits.crop)
  const stage = useRef<HTMLDivElement>(null)

  // Das ganze Bild zeigen, schon gedreht und gespiegelt, aber noch nicht beschnitten
  useEffect(() => {
    const base = attrs?.original ?? attrs?.src
    if (!base) return onClose()
    renderEdits(base, { ...(attrs?.edits ?? noEdits), crop: noEdits.crop }).then(setPreview, onClose)
  }, [])

  const apply = () => {
    void editImage(editor, (edits) => ({ ...edits, crop }))
    onClose()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Enter') apply()
      else onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const drag = (handle: Handle) => (down: ReactPointerEvent) => {
    down.preventDefault()
    down.stopPropagation()
    const box = stage.current!.getBoundingClientRect()
    const start = crop
    const move = (event: PointerEvent) => {
      const dx = (event.clientX - down.clientX) / box.width
      const dy = (event.clientY - down.clientY) / box.height
      const limit = (value: number, max: number) => Math.min(max, Math.max(0, value))
      let [l, t, r, b] = start
      if (handle === 'move') {
        const x = Math.min(r, Math.max(-l, dx))
        const y = Math.min(b, Math.max(-t, dy))
        setCrop([l + x, t + y, r - x, b - y])
        return
      }
      if (handle.includes('w')) l = limit(l + dx, 0.95 - r)
      if (handle.includes('e')) r = limit(r - dx, 0.95 - l)
      if (handle.includes('n')) t = limit(t + dy, 0.95 - b)
      if (handle.includes('s')) b = limit(b - dy, 0.95 - t)
      setCrop([l, t, r, b])
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /** Größter mittiger Ausschnitt mit diesem Seitenverhältnis */
  const setRatio = (ratio: number | null) => {
    const image = stage.current?.querySelector('img')
    if (!ratio || !image) return setCrop(noEdits.crop)
    const own = image.naturalWidth / image.naturalHeight
    const side = own > ratio ? (1 - ratio / own) / 2 : 0
    const edge = own > ratio ? 0 : (1 - own / ratio) / 2
    setCrop([side, edge, side, edge])
  }

  const [l, t, r, b] = crop
  return (
    <div className="crop-backdrop">
      <div className="crop-dialog" role="dialog" aria-label="Bild zuschneiden">
        <div className="crop-stage" ref={stage}>
          {preview && <img src={preview} alt="" draggable={false} />}
          <div className="crop-frame" style={{ left: `${l * 100}%`, top: `${t * 100}%`, right: `${r * 100}%`, bottom: `${b * 100}%` }} onPointerDown={drag('move')}>
            {handles.map((handle) => (
              <span key={handle} className={`crop-handle ${handle}`} data-handle={handle} onPointerDown={drag(handle)} />
            ))}
          </div>
        </div>
        <div className="crop-actions">
          {ratios.map(([label, ratio]) => (
            <button key={label} type="button" className="crop-ratio" onClick={() => setRatio(ratio)}>
              {label}
            </button>
          ))}
          <span className="crop-space" />
          <button type="button" className="crop-ratio" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="crop-apply" onClick={apply}>
            Zuschneiden
          </button>
        </div>
      </div>
    </div>
  )
}
