import { ArrowRouting20Regular, Bookmark32Regular, ArrowDown20Regular, ArrowSyncRegular, ArrowUp20Regular, DocumentBulletListRegular, TextFootnoteRegular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { Menu, MenuItem } from './Menu'
import { hasToc, insertToc, removeToc } from './toc'
import { findFootnote, footnotes, gotoFootnote, insertFootnote } from './footnotes'
import { Button, Group, Rows } from './ui'
import ReferenceExtras, { AddText } from './ReferenceExtras'

type Props = {
  editor: Editor
  onUpdateToc: () => void
  /** Öffnet die Leiste zum Bearbeiten einer Fußnote */
  onFootnote: (id: string) => void
  onBookmark: () => void
  onCrossRef: () => void
}

/** Referenzen: Verzeichnisse, Fußnoten, Zitate, Beschriftungen und Index */
export default function ReferencesRibbon({ editor, onUpdateToc, onFootnote, onBookmark, onCrossRef }: Props) {
  const exists = useEditorState({ editor, selector: ({ editor }) => hasToc(editor) })
  const count = useEditorState({ editor, selector: ({ editor }) => footnotes(editor).length })
  const selectedNote = useEditorState({
    editor,
    selector: ({ editor }) => {
      const node = (editor.state.selection as { node?: { type: { name: string }; attrs: { id: string } } }).node
      return node?.type.name === 'footnote' && findFootnote(editor, node.attrs.id) ? node.attrs.id : null
    }
  })

  function go(direction: 1 | -1) {
    gotoFootnote(editor, direction)
  }

  function insert(levels: 1 | 2 | 3) {
    insertToc(editor, levels)
    onUpdateToc()
  }

  return (
    <div className="ribbon">
      <Group label="Inhaltsverzeichnis">
        <Menu
          trigger={(open, toggle) => (
            <Button
              title="Inhaltsverzeichnis einfügen"
              big
              icon={<DocumentBulletListRegular />}
              label="Verzeichnis ▾"
              active={open || exists}
              onClick={toggle}
            />
          )}
        >
          {(close) => (
            <>
              <MenuItem label="Mit drei Ebenen (Überschrift 1 bis 3)" onClick={() => (close(), insert(3))} />
              <MenuItem label="Mit zwei Ebenen (Überschrift 1 und 2)" onClick={() => (close(), insert(2))} />
              <MenuItem label="Nur Überschrift 1" onClick={() => (close(), insert(1))} />
              <div className="menu-separator" />
              <MenuItem label="Inhaltsverzeichnis entfernen" disabled={!exists} onClick={() => (close(), removeToc(editor))} />
            </>
          )}
        </Menu>
        <Button
          title="Inhaltsverzeichnis aktualisieren"
          big
          icon={<ArrowSyncRegular />}
          label="Aktualisieren"
          disabled={!exists}
          onClick={onUpdateToc}
        />
        <AddText editor={editor} />
      </Group>
      <Group label="Fußnoten">
        <Button
          title="Fußnote einfügen (Strg+Alt+F)"
          big
          icon={<TextFootnoteRegular />}
          label="Fußnote einfügen"
          onClick={() => {
            const id = insertFootnote(editor)
            if (id) onFootnote(id)
          }}
        />
        <Rows>
          <Button title="Nächste Fußnote" icon={<ArrowDown20Regular />} label="Nächste" disabled={count === 0} onClick={() => go(1)} />
          <Button title="Vorherige Fußnote" icon={<ArrowUp20Regular />} label="Vorherige" disabled={count === 0} onClick={() => go(-1)} />
          <Button title="Text der ausgewählten Fußnote bearbeiten" label="Bearbeiten" disabled={!selectedNote} onClick={() => selectedNote && onFootnote(selectedNote)} />
        </Rows>
      </Group>
      <Group label="Verweise">
        <Rows>
          <Button title="Textmarke" icon={<Bookmark32Regular />} label="Textmarke" onClick={onBookmark} />
          <Button title="Querverweis" icon={<ArrowRouting20Regular />} label="Querverweis" onClick={onCrossRef} />
          <Button title="Felder aktualisieren (F9)" icon={<ArrowSyncRegular />} label="Felder aktualisieren" onClick={onUpdateToc} />
        </Rows>
      </Group>
      <ReferenceExtras editor={editor} onUpdate={onUpdateToc} />
    </div>
  )
}
