import type { Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { addBookmark, bookmarks, deleteBookmark, gotoTarget, insertCrossRef, maxNameLength, refKinds, targets, type RefKind, type TargetType } from './crossrefs'

type Props = { editor: Editor; onClose: () => void }

function Shell({ editor, onClose, children }: Props & { children: React.ReactNode }) {
  const close = () => (onClose(), editor.commands.focus())
  return (
    <div className="panel" onKeyDown={(e) => e.key === 'Escape' && close()}>
      {children}
      <button type="button" className="close" title="Schließen (Esc)" onClick={close}>
        ✕
      </button>
    </div>
  )
}

export function BookmarkPanel({ editor, onClose }: Props) {
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState('')
  const [, refresh] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const list = bookmarks(editor).filter((b) => !b.hidden)
  const current = list.find((b) => b.name === chosen) ?? list[0]

  const add = () => {
    if (!addBookmark(editor, name)) return
    setChosen(name.trim())
    setName('')
    refresh((n) => n + 1)
  }

  return (
    <Shell editor={editor} onClose={onClose}>
      <input
        ref={input}
        aria-label="Name der Textmarke"
        placeholder="Name der Textmarke"
        maxLength={maxNameLength}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
      />
      <button type="button" disabled={!name.trim() || name.startsWith('_')} onClick={add}>
        Hinzufügen
      </button>
      <label>
        Vorhandene
        <select aria-label="Vorhandene Textmarken" value={current?.name ?? ''} disabled={!list.length} onChange={(e) => setChosen(e.target.value)}>
          {list.map((b) => (
            <option key={b.name} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={!current} onClick={() => current && gotoTarget(editor, current.name)}>
        Gehe zu
      </button>
      <button type="button" disabled={!current} onClick={() => current && (deleteBookmark(editor, current.name), refresh((n) => n + 1))}>
        Löschen
      </button>
    </Shell>
  )
}

const types: Record<TargetType, string> = { heading: 'Überschrift', bookmark: 'Textmarke', footnote: 'Fußnote' }

export function CrossRefPanel({ editor, onClose, pitch, zoom }: Props & { pitch: number; zoom: number }) {
  const [type, setType] = useState<TargetType>('heading')
  const [chosen, setChosen] = useState('')
  const [kind, setKind] = useState<RefKind>('text')
  const list = targets(editor, type)
  const current = list.find((t) => t.id === chosen) ?? list[0]
  const kinds = (Object.keys(refKinds) as RefKind[]).filter((k) => k !== 'number' || type === 'footnote')
  const shown = kinds.includes(kind) ? kind : 'text'

  return (
    <Shell editor={editor} onClose={onClose}>
      <label>
        Verweis auf
        <select aria-label="Art des Verweisziels" value={type} onChange={(e) => (setType(e.target.value as TargetType), setChosen(''))}>
          {(Object.keys(types) as TargetType[]).map((key) => (
            <option key={key} value={key}>
              {types[key]}
            </option>
          ))}
        </select>
      </label>
      <select aria-label="Verweisziel" value={current?.id ?? ''} disabled={!list.length} onChange={(e) => setChosen(e.target.value)}>
        {list.length === 0 && <option value="">Nichts vorhanden</option>}
        {list.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <label>
        Einfügen als
        <select aria-label="Verweisinhalt" value={shown} onChange={(e) => setKind(e.target.value as RefKind)}>
          {kinds.map((key) => (
            <option key={key} value={key}>
              {refKinds[key]}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={!current} onClick={() => current && insertCrossRef(editor, type, current, shown, pitch, zoom)}>
        Einfügen
      </button>
    </Shell>
  )
}
