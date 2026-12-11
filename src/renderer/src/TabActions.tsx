import { CommentMultiple20Regular, Edit20Regular, Share20Regular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { setTracking, tracking } from './changes'
import { Menu, MenuItem } from './Menu'
import { Button } from './ui'
import type { Mode } from './ViewRibbon'

type Props = {
  editor: Editor
  commentsOpen: boolean
  onComments: (open: boolean) => void
  mode: Mode
  onMode: (mode: Mode) => void
  onPdf: () => void
  onPrint: () => void
}

/** Rechts neben den Reitern: Kommentare, Bearbeitungsart und Weitergeben */
export default function TabActions({ editor, commentsOpen, onComments, mode, onMode, onPdf, onPrint }: Props) {
  const tracked = useEditorState({ editor, selector: ({ editor }) => tracking(editor) })
  const current = mode === 'read' ? 'Anzeigen' : tracked ? 'Überprüfen' : 'Bearbeitung'
  const choose = (next: Mode, track: boolean) => {
    onMode(next)
    if (track !== tracking(editor)) setTracking(editor, track)
  }

  return (
    <div className="tab-actions">
      <Button title="Kommentare ein- oder ausblenden" icon={<CommentMultiple20Regular />} label="Kommentare" active={commentsOpen} onClick={() => onComments(!commentsOpen)} />
      <Menu trigger={(open, toggle) => <Button title="Bearbeiten, überprüfen oder nur anzeigen" icon={<Edit20Regular />} label={`${current} ▾`} active={open} onClick={toggle} />}>
        {(close) => (
          <>
            <MenuItem label="Bearbeitung: Änderungen direkt machen" checked={current === 'Bearbeitung'} onClick={() => (close(), choose('edit', false))} />
            <MenuItem label="Überprüfen: Änderungen nachverfolgen" checked={current === 'Überprüfen'} onClick={() => (close(), choose('edit', true))} />
            <MenuItem label="Anzeigen: nur lesen" checked={current === 'Anzeigen'} onClick={() => (close(), choose('read', tracked))} />
          </>
        )}
      </Menu>
      <Menu trigger={(open, toggle) => <Button title="Weitergeben" icon={<Share20Regular />} label="Freigeben ▾" active={open} onClick={toggle} />}>
        {(close) => (
          <>
            <MenuItem label="Als PDF speichern" onClick={() => (close(), onPdf())} />
            <MenuItem label="Drucken" onClick={() => (close(), onPrint())} />
          </>
        )}
      </Menu>
    </div>
  )
}
