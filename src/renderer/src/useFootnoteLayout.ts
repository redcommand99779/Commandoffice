import type { Editor } from '@tiptap/react'
import { useEffect } from 'react'
import { layoutFootnotes } from './footnoteLayout'
import { layoutTabs } from './tabStops'
import { geometry, type PageSettings } from './pageSettings'

/** Berechnet Tabulatoren und Fußnoten neu, wenn sich Text, Seite oder Bilder ändern */
export function useFootnoteLayout(editor: Editor, page: PageSettings, flow: boolean): void {
  useEffect(() => {
    let frame = 0
    const run = () => {
      // Während einer Eingabe mit Zusammensetzen (z. B. Akzente) nicht dazwischenfunken
      if (editor.view.composing) return schedule()
      // Erst die Tabulatoren, sie ändern, wo Zeilen umbrechen
      layoutTabs(editor)
      if (!flow) layoutFootnotes(editor, geometry(page))
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(run)
    }
    const dom = editor.view.dom
    const observer = new ResizeObserver(schedule)
    observer.observe(dom)
    editor.on('update', schedule)
    dom.addEventListener('load', schedule, true)
    void document.fonts.ready.then(schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      editor.off('update', schedule)
      dom.removeEventListener('load', schedule, true)
    }
  }, [editor, page, flow])
}
