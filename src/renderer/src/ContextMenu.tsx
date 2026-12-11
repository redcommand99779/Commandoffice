import type { Editor } from '@tiptap/react'
import { editImage, resetImage } from './image'
import { turn } from './imageEdit'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ContextInfo } from '../../preload'
import { MenuItem } from './Menu'

type Open = {
  x: number
  y: number
  word: string
  suggestions: string[]
  /** Bereich des falsch geschriebenen Wortes im Dokument */
  wordRange: { from: number; to: number } | null
  hasSelection: boolean
  inTable: boolean
  link: string | null
  image: boolean
}

/** Findet das falsch geschriebene Wort in dem Absatz, auf den geklickt wurde */
function findWord(editor: Editor, pos: number, word: string) {
  const $pos = editor.state.doc.resolve(pos)
  const start = $pos.start()
  const text = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, '￼')
  const offset = pos - start
  let best: { from: number; to: number } | null = null
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    const distance = offset < at ? at - offset : offset > at + word.length ? offset - (at + word.length) : 0
    const current = best ? Math.min(Math.abs(best.from - start - offset), Math.abs(best.to - start - offset)) : Infinity
    if (!best || distance < current) best = { from: start + at, to: start + at + word.length }
  }
  return best
}

/** Rechtsklick-Menü im Text: Rechtschreibung, Zwischenablage und je nach Stelle Link, Tabelle oder Bild */
export default function ContextMenu({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const [menu, setMenu] = useState<Open | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      window.api.onContextMenu((info: ContextInfo) => {
        const view = editor.view
        const target = document.elementFromPoint(info.x, info.y)
        if (!target || !view.dom.contains(target)) return setMenu(null)
        const hit = view.posAtCoords({ left: info.x, top: info.y })
        if (!hit) return setMenu(null)

        // Wie in Word: Ein Rechtsklick außerhalb der Auswahl setzt die Schreibmarke dorthin
        const { from, to } = editor.state.selection
        const insideSelection = from !== to && hit.pos >= from && hit.pos <= to
        if (!insideSelection) {
          const node = hit.inside >= 0 ? editor.state.doc.nodeAt(hit.inside) : null
          if (node?.type.name === 'image') editor.chain().focus().setNodeSelection(hit.inside).run()
          else editor.chain().focus().setTextSelection(hit.pos).run()
        } else view.focus()

        setMenu({
          x: info.x,
          y: info.y,
          word: info.word,
          suggestions: info.suggestions.slice(0, 5),
          wordRange: info.word ? findWord(editor, hit.pos, info.word) : null,
          hasSelection: !editor.state.selection.empty,
          inTable: editor.isActive('table'),
          link: editor.isActive('link') ? (editor.getAttributes('link').href as string) : null,
          image: editor.isActive('image')
        })
      }),
    [editor]
  )

  // Schließen bei Klick daneben, Escape, Scrollen oder wenn das Fenster den Fokus verliert
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    document.addEventListener('wheel', close, { passive: true, capture: true })
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      document.removeEventListener('wheel', close, true)
    }
  }, [menu])

  // Das Menü bleibt im Fenster
  useLayoutEffect(() => {
    const element = box.current
    if (!menu || !element) return
    const { width, height } = element.getBoundingClientRect()
    element.style.left = `${Math.max(4, Math.min(menu.x, window.innerWidth - width - 4))}px`
    element.style.top = `${Math.max(4, Math.min(menu.y, window.innerHeight - height - 4))}px`
  }, [menu])

  if (!menu) return null

  const close = () => setMenu(null)
  const run = (action: () => void) => () => {
    close()
    editor.view.focus()
    action()
  }
  const chain = () => editor.chain().focus()

  function replaceWord(suggestion: string) {
    if (!menu?.wordRange) return
    const { from, to } = menu.wordRange
    editor.view.dispatch(editor.state.tr.insertText(suggestion, from, to))
  }

  return (
    <div className="menu context" ref={box} style={{ left: menu.x, top: menu.y }} onContextMenu={(e) => e.preventDefault()}>
      {menu.word && (
        <>
          {menu.suggestions.length === 0 && <MenuItem label="(Keine Vorschläge)" disabled onClick={() => {}} />}
          {menu.suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="menu-item suggestion"
              onMouseDown={(e) => e.preventDefault()}
              onClick={run(() => replaceWord(suggestion))}
            >
              {suggestion}
            </button>
          ))}
          <MenuItem label="Zum Wörterbuch hinzufügen" onClick={run(() => void window.api.addToDictionary(menu.word))} />
          <div className="menu-separator" />
        </>
      )}

      <MenuItem label="Ausschneiden" disabled={!menu.hasSelection} onClick={run(() => void window.api.edit('cut'))} />
      <MenuItem label="Kopieren" disabled={!menu.hasSelection} onClick={run(() => void window.api.edit('copy'))} />
      <MenuItem label="Einfügen" onClick={run(() => void window.api.edit('paste'))} />
      <MenuItem label="Nur Text einfügen" onClick={run(() => void window.api.edit('pasteText'))} />

      {menu.link && (
        <>
          <div className="menu-separator" />
          <MenuItem label="Link öffnen" onClick={run(() => void window.api.openLink(menu.link!))} />
          <MenuItem label="Link bearbeiten…" onClick={run(onLink)} />
          <MenuItem label="Link entfernen" onClick={run(() => chain().extendMarkRange('link').unsetLink().run())} />
        </>
      )}

      {menu.image && (
        <>
          <div className="menu-separator" />
          <MenuItem label="Nach rechts drehen" onClick={run(() => void editImage(editor, (e) => turn(e, true)))} />
          <MenuItem label="Bild zurücksetzen" onClick={run(() => resetImage(editor))} />
          <MenuItem label="Größe zurücksetzen" onClick={run(() => chain().updateAttributes('image', { width: null, height: null }).run())} />
          <MenuItem label="Bild löschen" onClick={run(() => chain().deleteSelection().run())} />
        </>
      )}

      {menu.inTable && (
        <>
          <div className="menu-separator" />
          <MenuItem label="Zeile darüber einfügen" onClick={run(() => chain().addRowBefore().run())} />
          <MenuItem label="Zeile darunter einfügen" onClick={run(() => chain().addRowAfter().run())} />
          <MenuItem label="Spalte links einfügen" onClick={run(() => chain().addColumnBefore().run())} />
          <MenuItem label="Spalte rechts einfügen" onClick={run(() => chain().addColumnAfter().run())} />
          <MenuItem label="Zellen verbinden" disabled={!editor.can().mergeCells()} onClick={run(() => chain().mergeCells().run())} />
          <MenuItem label="Zelle teilen" disabled={!editor.can().splitCell()} onClick={run(() => chain().splitCell().run())} />
          <MenuItem label="Zeile löschen" onClick={run(() => chain().deleteRow().run())} />
          <MenuItem label="Spalte löschen" onClick={run(() => chain().deleteColumn().run())} />
          <MenuItem label="Tabelle löschen" onClick={run(() => chain().deleteTable().run())} />
        </>
      )}
    </div>
  )
}
