import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { hits, insideLoop, moved, pathOf, strokes, toShape, type InkTool, type Pen, type Stroke } from './ink'

export type InkState = {
  tool: InkTool
  pen: Pen
  /** Gerade Linien ziehen (Lineal) */
  ruler: boolean
  /** Freihand in Form */
  shapes: boolean
  /** Zählt hoch, um die Wiedergabe neu zu starten */
  replay: number
}

type Props = {
  editor: Editor
  ink: InkState
  pages: number
  page: { width: number; height: number; pitch: number; vertical: number; side: number }
}

type Draft = { p: number; pts: number[] }

export const setStrokes = (editor: Editor, list: Stroke[]) => editor.view.dispatch(editor.state.tr.setDocAttribute('ink', list.length ? list : null))

/** Die Zeichnungen über dem Blatt: je Seite eine SVG-Fläche. Nur mit Stift, Lasso oder Radierer fängt sie die Maus. */
export default function InkLayer({ editor, ink, pages, page }: Props) {
  const raw = useEditorState({ editor, selector: ({ editor }) => editor.state.doc.attrs.ink as unknown })
  const list = strokes(raw)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [shift, setShift] = useState({ x: 0, y: 0 })
  const [replaying, setReplaying] = useState(false)
  const drawing = ink.tool !== 'select'

  useEffect(() => setPicked([]), [ink.tool, raw])

  useEffect(() => {
    if (!ink.replay) return
    setReplaying(true)
    const timer = window.setTimeout(() => setReplaying(false), list.length * 350 + 900)
    return () => window.clearTimeout(timer)
  }, [ink.replay])

  // Entf löscht die mit dem Lasso gewählten Striche
  useEffect(() => {
    if (!picked.length) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      event.preventDefault()
      event.stopPropagation()
      setStrokes(editor, strokes(editor.state.doc.attrs.ink).filter((_, i) => !picked.includes(i)))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editor, picked])

  const start = (p: number) => (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawing || event.button !== 0) return
    event.preventDefault()
    const box = event.currentTarget.getBoundingClientRect()
    const point = (e: { clientX: number; clientY: number }) => [
      Math.round(((e.clientX - box.left) / box.width) * page.width * 10) / 10,
      Math.round(((e.clientY - box.top) / box.height) * page.height * 10) / 10
    ]
    const [x0, y0] = point(event)
    const bounds = (i: number) => list[i].p === p
    const dragPicked = ink.tool === 'lasso' && picked.some((i) => bounds(i) && hits({ ...list[i], width: 30 }, x0, y0))
    let pts = [x0, y0]
    let offset = { x: 0, y: 0 }
    const erased = new Set<number>()
    const erase = (x: number, y: number) => list.forEach((s, i) => s.p === p && hits(s, x, y) && erased.add(i))

    const move = (e: PointerEvent) => {
      const [x, y] = point(e)
      if (ink.tool === 'eraser') {
        erase(x, y)
        setPicked([...erased])
      } else if (dragPicked) {
        offset = { x: x - x0, y: y - y0 }
        setShift(offset)
      } else {
        pts = ink.tool === 'pen' && (ink.ruler || e.shiftKey) ? [x0, y0, x, y] : [...pts, x, y]
        setDraft({ p, pts })
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDraft(null)
      setShift({ x: 0, y: 0 })
      if (ink.tool === 'eraser') {
        if (erased.size) setStrokes(editor, list.filter((_, i) => !erased.has(i)))
        setPicked([])
      } else if (dragPicked) {
        if (offset.x || offset.y) setStrokes(editor, list.map((s, i) => (picked.includes(i) ? moved(s, offset.x, offset.y) : s)))
      } else if (ink.tool === 'lasso') {
        setPicked(list.flatMap((s, i) => (s.p === p && pts.length >= 6 && insideLoop(s, pts) ? [i] : [])))
      } else {
        const { color, width, marker } = ink.pen
        setStrokes(editor, [...list, { p, color, width, marker, pts: ink.shapes && !ink.ruler ? toShape(pts) : pts }])
      }
    }
    if (ink.tool === 'eraser') {
      erase(x0, y0)
      setPicked([...erased])
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  if (!drawing && list.length === 0) return null

  return (
    <>
      {Array.from({ length: pages }, (_, p) => {
        const here = list.map((s, i) => ({ s, i })).filter(({ s }) => s.p === p)
        if (!drawing && here.length === 0) return null
        return (
          <svg
            key={p}
            className={`ink-page tool-${ink.tool}`}
            style={{ top: p * page.pitch, width: page.width, height: page.height, '--ink-page': p } as CSSProperties}
            viewBox={`0 0 ${page.width} ${page.height}`}
            onPointerDown={start(p)}
          >
            {here.map(({ s, i }) => {
              const chosen = picked.includes(i)
              return (
                <path
                  key={i}
                  d={pathOf(s.pts)}
                  pathLength={1}
                  className={replaying ? 'ink replay' : chosen ? 'ink chosen' : 'ink'}
                  style={replaying ? { animationDelay: `${i * 0.35}s` } : undefined}
                  stroke={s.color}
                  strokeWidth={s.width}
                  opacity={chosen && ink.tool === 'eraser' ? 0.2 : s.marker ? 0.4 : 1}
                  transform={chosen && ink.tool === 'lasso' ? `translate(${shift.x} ${shift.y})` : undefined}
                />
              )
            })}
            {draft?.p === p && (
              <path
                className={ink.tool === 'lasso' ? 'ink-loop' : 'ink'}
                d={pathOf(draft.pts)}
                stroke={ink.tool === 'lasso' ? '#2563eb' : ink.pen.color}
                strokeWidth={ink.tool === 'lasso' ? 1.5 : ink.pen.width}
                opacity={ink.tool === 'pen' && ink.pen.marker ? 0.4 : 1}
              />
            )}
          </svg>
        )
      })}
    </>
  )
}
