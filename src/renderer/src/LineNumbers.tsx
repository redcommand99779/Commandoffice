import type { Editor } from '@tiptap/react'
import { useEffect, useState } from 'react'

export type LineNumbering = 'none' | 'continuous' | 'page'

type Line = { x: number; y: number; height: number; page: number }

/** Alle Textzeilen im Dokument in Lesereihenfolge. Tabellen und Verzeichnisse werden nicht gezählt. */
function measure(root: HTMLElement, sheet: HTMLElement, scale: number, pitch: number): Line[] {
  const origin = sheet.getBoundingClientRect()
  const lines: Line[] = []
  for (const block of root.querySelectorAll<HTMLElement>('p, h1, h2, h3')) {
    if (block.closest('table, .toc, .footnote-list, .shape')) continue
    const range = document.createRange()
    range.selectNodeContents(block)
    // Ein Absatz über zwei Seiten besteht aus zwei Teilen
    const fragments = Array.from(block.getClientRects())
    let rects = Array.from(range.getClientRects()).filter((r) => r.height > 0)
    if (rects.length === 0 || !block.textContent) rects = fragments.slice(0, 1)
    let bottom = -Infinity
    let left = -Infinity
    for (const rect of rects) {
      const middle = rect.top + rect.height / 2
      const fragment = fragments.find((f) => middle >= f.top && middle <= f.bottom && rect.left >= f.left - 1 && rect.left <= f.right + 1) ?? fragments[0]
      if (!fragment) continue
      const next = middle > bottom || fragment.left !== left
      if (!next) continue
      bottom = rect.bottom
      left = fragment.left
      const y = (rect.top - origin.top) / scale
      lines.push({ x: (fragment.left - origin.left) / scale, y, height: rect.height / scale, page: Math.floor(y / pitch) })
    }
  }
  return lines
}

export default function LineNumbers(props: { editor: Editor; mode: LineNumbering; zoom: number; pitch: number; sheet: React.RefObject<HTMLDivElement | null> }) {
  const { editor, mode, zoom, pitch, sheet } = props
  const [lines, setLines] = useState<Line[]>([])

  useEffect(() => {
    if (mode === 'none') return setLines([])
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => sheet.current && setLines(measure(editor.view.dom, sheet.current, zoom / 100, pitch)))
    }
    const observer = new ResizeObserver(update)
    observer.observe(editor.view.dom)
    editor.on('update', update)
    editor.on('transaction', update)
    update()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      editor.off('update', update)
      editor.off('transaction', update)
    }
  }, [editor, mode, zoom, pitch])

  if (mode === 'none') return null
  let number = 0
  return (
    <div className="line-numbers" aria-hidden="true">
      {lines.map((line, index) => {
        number = mode === 'page' && index > 0 && lines[index - 1].page !== line.page ? 1 : number + 1
        return (
          <span key={index} style={{ left: line.x - 34, top: line.y, height: line.height }}>
            {number}
          </span>
        )
      })}
    </div>
  )
}
