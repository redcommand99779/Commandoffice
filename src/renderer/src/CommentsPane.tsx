import { CommentAdd20Regular, Delete20Regular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { addComment, canComment, commentAtCursor, comments, deleteComment, getAuthor, maxCommentLength, selectComment, setAuthor, updateComment, type CommentInfo } from './comments'

const dateText = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

type Props = {
  editor: Editor
  onClose: () => void
  /** Kennung eines Kommentars, dessen Textfeld den Fokus bekommen soll */
  focusId: string | null
}

/** Seitenleiste mit allen Kommentaren des Dokuments */
export default function CommentsPane({ editor, onClose, focusId }: Props) {
  const { list, active, can } = useEditorState({
    editor,
    selector: ({ editor }) => ({ list: comments(editor), active: commentAtCursor(editor), can: canComment(editor) }),
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b)
  })
  const [author, setAuthorState] = useState(getAuthor)
  const [showDone, setShowDone] = useState(true)
  const shown = showDone ? list : list.filter((c) => !c.done)

  return (
    <aside className="commentpane" aria-label="Kommentare">
      <div className="navpane-head">
        <strong>Kommentare</strong>
        <button type="button" className="navpane-close" title="Kommentare schließen" aria-label="Kommentare schließen" onClick={onClose}>
          ✕
        </button>
      </div>
      <label className="comment-author">
        Dein Name
        <input
          aria-label="Dein Name für Kommentare"
          maxLength={40}
          value={author}
          onChange={(e) => {
            setAuthorState(e.target.value)
            setAuthor(e.target.value)
          }}
        />
      </label>
      <div className="comment-actions">
        <button type="button" className="comment-new" disabled={!can} title="Neuer Kommentar zur Auswahl oder zum Wort an der Schreibmarke" onClick={() => addComment(editor)}>
          <CommentAdd20Regular /> Neuer Kommentar
        </button>
        <label className="check">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          Erledigte zeigen
        </label>
      </div>
      <div className="comment-list">
        {shown.map((c) => (
          <CommentCard key={c.id} editor={editor} comment={c} active={c.id === active} autoFocus={c.id === focusId} />
        ))}
        {list.length === 0 && <p className="hint">Noch keine Kommentare. Markiere Text und klicke auf „Neuer Kommentar“.</p>}
        {list.length > 0 && shown.length === 0 && <p className="hint">Alle Kommentare sind erledigt.</p>}
      </div>
    </aside>
  )
}

function CommentCard({ editor, comment, active, autoFocus }: { editor: Editor; comment: CommentInfo; active: boolean; autoFocus: boolean }) {
  const [text, setText] = useState(comment.text)
  const field = useRef<HTMLTextAreaElement>(null)
  const focused = useRef(false)
  const card = useRef<HTMLElement>(null)

  // Änderungen von außen (zum Beispiel Rückgängig) erscheinen, solange man nicht gerade tippt
  useEffect(() => {
    if (!focused.current) setText(comment.text)
  }, [comment.text])
  useEffect(() => {
    if (autoFocus) field.current?.focus()
  }, [autoFocus])
  // Die Karte des Kommentars an der Schreibmarke bleibt sichtbar
  useEffect(() => {
    if (active) card.current?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const quote = comment.quote.length > 60 ? comment.quote.slice(0, 57) + '…' : comment.quote
  return (
    <article ref={card} className={`comment-card${active ? ' active' : ''}${comment.done ? ' done' : ''}`} data-comment-card={comment.id}>
      <button type="button" className="comment-quote" title="Zur Textstelle springen" onClick={() => selectComment(editor, comment.id)}>
        „{quote}“
      </button>
      <div className="comment-meta">
        <strong>{comment.author}</strong>
        <span>{dateText(comment.date)}</span>
      </div>
      <textarea
        ref={field}
        aria-label="Kommentartext"
        placeholder="Kommentar schreiben"
        rows={3}
        maxLength={maxCommentLength}
        value={text}
        onFocus={() => (focused.current = true)}
        onBlur={() => (focused.current = false)}
        onChange={(e) => {
          setText(e.target.value)
          updateComment(editor, comment.id, { text: e.target.value })
        }}
      />
      <div className="comment-buttons">
        <label className="check">
          <input type="checkbox" checked={comment.done} onChange={(e) => updateComment(editor, comment.id, { done: e.target.checked })} />
          Erledigt
        </label>
        <button type="button" title="Kommentar löschen" aria-label="Kommentar löschen" onClick={() => deleteComment(editor, comment.id)}>
          <Delete20Regular /> Löschen
        </button>
      </div>
    </article>
  )
}
