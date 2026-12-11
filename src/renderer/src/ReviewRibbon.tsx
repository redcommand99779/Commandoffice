import { ArrowDown20Regular, ArrowUp20Regular, CommentAdd32Regular, CommentMultiple32Regular, Delete20Regular, Pause32Regular, Play32Regular, Speaker232Regular, StopRegular, TextWordCountRegular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { addComment, canComment, commentAtCursor, comments, deleteComment, gotoComment } from './comments'
import type { SpeechState } from './useSpeech'
import { Button, Check, Group, Rows } from './ui'
import ReviewExtras, { type ReviewExtrasProps } from './ReviewExtras'

type Props = {
  editor: Editor
  /** Kommentarleiste zeigen; mit der Kennung bekommt dieser Kommentar den Fokus */
  commentsOpen: boolean
  onComments: (open: boolean, focusId?: string | null) => void
  onCount: () => void
  spellcheck: boolean
  onSpellcheck: (on: boolean) => void
  speech: { state: SpeechState; supported: boolean; start: () => void; stop: () => void; togglePause: () => void }
  extras: Omit<ReviewExtrasProps, 'editor'>
}

/** Überprüfen: Wörter zählen, Rechtschreibung, Laut vorlesen */
export default function ReviewRibbon({ editor, commentsOpen, onComments, onCount, spellcheck, onSpellcheck, speech, extras }: Props) {
  const { state } = speech
  const { total, current, can } = useEditorState({
    editor,
    selector: ({ editor }) => ({ total: comments(editor).length, current: commentAtCursor(editor), can: canComment(editor) })
  })
  return (
    <div className="ribbon">
      <Group label="Dokumentprüfung">
        <div className="rows">
          <Button title="Wörter, Zeichen und Absätze zählen" icon={<TextWordCountRegular />} label="Wörter zählen" onClick={onCount} />
          <Check label="Rechtschreibung prüfen" checked={spellcheck} onChange={onSpellcheck} />
        </div>
      </Group>

      <Group label="Kommentare">
        <Button
          title="Neuer Kommentar zur Auswahl oder zum Wort an der Schreibmarke"
          big
          icon={<CommentAdd32Regular />}
          label="Neuer Kommentar"
          disabled={!can}
          onClick={() => onComments(true, addComment(editor))}
        />
        <Rows>
          <Button title="Ausgewählten Kommentar löschen" icon={<Delete20Regular />} label="Löschen" disabled={!current} onClick={() => current && deleteComment(editor, current)} />
          <Button title="Vorheriger Kommentar" icon={<ArrowUp20Regular />} label="Vorheriger" disabled={total === 0} onClick={() => (gotoComment(editor, -1), onComments(true))} />
          <Button title="Nächster Kommentar" icon={<ArrowDown20Regular />} label="Nächster" disabled={total === 0} onClick={() => (gotoComment(editor, 1), onComments(true))} />
        </Rows>
        <Button
          title="Kommentare ein- oder ausblenden"
          big
          icon={<CommentMultiple32Regular />}
          label={total > 0 ? `Kommentare (${total})` : 'Kommentare'}
          active={commentsOpen}
          onClick={() => onComments(!commentsOpen)}
        />
      </Group>

      <Group label="Sprachausgabe">
        <Button
          title="Laut vorlesen: die Auswahl, sonst das ganze Dokument"
          big
          icon={<Speaker232Regular />}
          label="Vorlesen"
          active={state !== 'idle'}
          disabled={!speech.supported}
          onClick={speech.start}
        />
        <Rows>
          <Button
            title={state === 'paused' ? 'Vorlesen fortsetzen' : 'Vorlesen anhalten'}
            icon={state === 'paused' ? <Play32Regular /> : <Pause32Regular />}
            label={state === 'paused' ? 'Fortsetzen' : 'Pause'}
            disabled={state === 'idle'}
            onClick={speech.togglePause}
          />
          <Button title="Vorlesen beenden" icon={<StopRegular />} label="Stopp" disabled={state === 'idle'} onClick={speech.stop} />
        </Rows>
      </Group>

      <ReviewExtras editor={editor} {...extras} />
    </div>
  )
}
