import { EditorContent, type Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import LineNumbers from './LineNumbers'
import { useFootnoteLayout } from './useFootnoteLayout'
import { aligns, footerCells, geometry, headerCells, pageParts, type PageSettings } from './pageSettings'
import { sectionTexts } from './sections'
import { designVars } from './design'
import InkLayer, { type InkState } from './InkLayer'

export type PartName = 'header' | 'footer'

type Props = {
  editor: Editor
  page: PageSettings
  pages: number
  onPages: (pages: number) => void
  onEdit: (part: PartName, section: number) => void
  zoom: number
  grid: boolean
  /** Werkzeug des Reiters Zeichnen */
  ink: InkState
  /** Ansicht ohne Seiten (Weblayout, Entwurf, Gliederung) */
  flow: boolean
}

/** Die Seiten: Der Text fließt von Seite zu Seite, Kopf- und Fußzeilen liegen in den Rändern. */
export default function Sheet({ editor, page, pages, onPages, onEdit, zoom, grid, ink, flow }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const g = geometry(page)
  useFootnoteLayout(editor, page, flow)

  // Auf welcher Seite jeder Abschnitt beginnt (gezählt ab 0)
  const [starts, setStarts] = useState('')
  useEffect(() => {
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const top = sheet.current!.getBoundingClientRect().top
        const found = Array.from(editor.view.dom.querySelectorAll(':scope > [data-section]'), (el) =>
          Math.floor((el.getBoundingClientRect().top - top) / (zoom / 100) / g.pitch) + 1
        )
        setStarts(found.join(','))
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(editor.view.dom)
    editor.on('transaction', measure)
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      editor.off('transaction', measure)
    }
  }, [editor, g.pitch, zoom])
  const sections = sectionTexts(page, editor.state.doc)
  const startPages = starts ? starts.split(',').map(Number) : []

  // Die Seitenzahl ergibt sich aus der Höhe aller Seiten zusammen
  useEffect(() => {
    // Die Höhe wird auf dem Bildschirm gemessen, also mit Zoom
    const measure = () => {
      const height = sheet.current!.getBoundingClientRect().height / (zoom / 100)
      if (!flow) onPages(Math.max(1, Math.round((height + g.gap) / g.pitch)))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(sheet.current!)
    measure()
    return () => observer.disconnect()
  }, [g.pitch, zoom, flow])

  const variables = {
    '--page-w': g.width + 'px',
    '--page-h': g.height + 'px',
    '--margin-top': g.vertical + 'px',
    '--margin-bottom': g.vertical + 'px',
    '--margin-x': g.side + 'px',
    '--gap': g.gap + 'px',
    '--page-color': page.pageColor || '#ffffff',
    zoom: zoom / 100
  } as CSSProperties

  return (
    <div
      className={grid ? 'sheet grid' : 'sheet'}
      ref={sheet}
      style={{ ...variables, ...designVars(page.design) }}
      data-set={page.design.styleSet}
      data-effects={page.design.effects}
      data-paper={page.paper}
    >
      <div className="sheet-bg">
        <div />
      </div>
      {page.border !== 'none' && (
        <>
          {Array.from({ length: pages }, (_, i) => (
            <div key={i} className="page-border" data-border-style={page.border} style={{ top: i * g.pitch + 24, height: g.height - 48, borderColor: page.borderColor }} aria-hidden="true" />
          ))}
          <div className="print-border" data-border-style={page.border} style={{ borderColor: page.borderColor }} aria-hidden="true" />
        </>
      )}
      {page.watermark &&
        Array.from({ length: pages }, (_, i) => (
          <div key={i} className="watermark" style={{ top: i * g.pitch, height: g.height }} aria-hidden="true">
            <span>{page.watermark}</span>
          </div>
        ))}
      <EditorContent editor={editor} className="pages" />
      <LineNumbers editor={editor} mode={page.lineNumbers} zoom={zoom} pitch={g.pitch} sheet={sheet} />
      {page.watermark && (
        <div className="print-watermark" aria-hidden="true">
          {page.watermark}
        </div>
      )}

      <InkLayer editor={editor} ink={ink} pages={pages} page={g} />

      {Array.from({ length: pages }, (_, i) => {
        const section = Math.min(startPages.filter((start) => start <= i).length, sections.length - 1)
        const parts = pageParts(page, sections[section], i + 1)
        return (
          <div key={i} className="page-margins">
            <Margin part="header" top={i * g.pitch} height={g.vertical} cells={headerCells(page, parts.header)} onEdit={(part) => onEdit(part, section)} />
            <Margin
              part="footer"
              top={i * g.pitch + g.height - g.vertical}
              height={g.vertical}
              cells={footerCells(page, parts.footer, parts.numbered, i + 1, pages)}
              onEdit={(part) => onEdit(part, section)}
            />
          </div>
        )
      })}
    </div>
  )
}

function Margin(props: {
  part: PartName
  top: number
  height: number
  cells: Record<'left' | 'center' | 'right', string>
  onEdit: (part: PartName) => void
}) {
  return (
    <div
      className="margin"
      style={{ top: props.top, height: props.height }}
      title={props.part === 'header' ? 'Doppelklick: Kopfzeile bearbeiten' : 'Doppelklick: Fußzeile bearbeiten'}
      onDoubleClick={() => props.onEdit(props.part)}
    >
      {aligns.map((align) => (
        <span key={align} className={align}>
          {props.cells[align]}
        </span>
      ))}
    </div>
  )
}
