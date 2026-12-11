import type { Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'

// Erlaubt sind nur Web- und E-Mail-Adressen
function toUrl(input: string): string | null {
  const text = input.trim()
  if (!text) return null
  if (/^(https?:|mailto:)/i.test(text)) return text
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return null
  if (text.includes('@') && !text.includes('/')) return `mailto:${text}`
  return `https://${text}`
}

export default function LinkPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [value, setValue] = useState<string>(editor.getAttributes('link').href ?? '')
  const input = useRef<HTMLInputElement>(null)
  const href = toUrl(value)

  useEffect(() => input.current?.focus(), [])

  function close() {
    onClose()
    editor.commands.focus()
  }

  function apply() {
    if (!href) return
    const chain = editor.chain().focus()
    if (editor.isActive('link')) chain.extendMarkRange('link').setLink({ href }).run()
    else if (editor.state.selection.empty) {
      chain
        .insertContent({ type: 'text', text: value.trim(), marks: [{ type: 'link', attrs: { href } }] })
        .unsetMark('link')
        .run()
    } else chain.setLink({ href }).run()
    onClose()
  }

  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <input
        ref={input}
        id="link-url"
        className="wide"
        placeholder="Adresse, z. B. example.com"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" disabled={!href}>
        Link einfügen
      </button>
      <button
        type="button"
        disabled={!editor.isActive('link')}
        onClick={() => {
          editor.chain().focus().extendMarkRange('link').unsetLink().run()
          onClose()
        }}
      >
        Link entfernen
      </button>
      <span className="count">Strg+Klick auf einen Link öffnet ihn.</span>
      <button type="button" className="close" title="Schließen (Esc)" onClick={close}>
        ✕
      </button>
    </form>
  )
}
