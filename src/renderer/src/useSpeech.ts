import type { Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'

export type SpeechState = 'idle' | 'speaking' | 'paused'

/** Liest Text mit der Sprachausgabe von Windows vor. Die Auswahl hat Vorrang, sonst das ganze Dokument. */
export function useSpeech(editor: Editor) {
  const [state, setState] = useState<SpeechState>('idle')
  // Jeder Start bekommt eine Nummer, damit alte Absätze nach „Stopp“ nicht weitersprechen
  const run = useRef(0)

  const supported = typeof speechSynthesis !== 'undefined'

  function stop() {
    run.current++
    if (supported) speechSynthesis.cancel()
    setState('idle')
  }

  function start() {
    if (!supported) return
    stop()
    const { from, to, empty } = editor.state.selection
    const paragraphs: string[] = []
    editor.state.doc.nodesBetween(empty ? 0 : from, empty ? editor.state.doc.content.size : to, (node, pos) => {
      if (!node.isTextblock) return true
      const start = Math.max(empty ? 0 : from, pos + 1)
      const end = Math.min(empty ? editor.state.doc.content.size : to, pos + node.nodeSize - 1)
      const text = editor.state.doc.textBetween(start, end, ' ').trim()
      if (text) paragraphs.push(text)
      return false
    })
    if (paragraphs.length === 0) return

    const mine = ++run.current
    setState('speaking')
    // Lange Texte bricht die Sprachausgabe ab, darum wird absatzweise gesprochen
    paragraphs.forEach((text, index) => {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'de-DE'
      const finish = () => {
        if (run.current === mine && index === paragraphs.length - 1) setState('idle')
      }
      utterance.onend = finish
      utterance.onerror = finish
      speechSynthesis.speak(utterance)
    })
  }

  function togglePause() {
    if (!supported) return
    if (state === 'speaking') {
      speechSynthesis.pause()
      setState('paused')
    } else if (state === 'paused') {
      speechSynthesis.resume()
      setState('speaking')
    }
  }

  // Beim Schließen der Ansicht nicht weiterreden
  useEffect(() => () => void (supported && speechSynthesis.cancel()), [supported])

  return { state, supported, start, stop, togglePause }
}
