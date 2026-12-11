import {
  ArrowRouting20Regular,
  Bookmark32Regular,
  ShapesRegular,
  TextboxRegular,
  DocumentPageBreakRegular,
  CalendarClock32Regular,
  Image32Regular,
  LineHorizontal1Regular,
  SymbolsRegular,
  Link32Regular,
  Table32Regular,
  TableDeleteColumn20Regular,
  TableDeleteRow20Regular,
  TableDismiss20Regular,
  TableInsertColumn20Regular,
  TableInsertRow20Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useState } from 'react'
import { dateFormats, insertBlankPage, insertDate, insertPageBreak, insertRule, insertText, symbols } from './insertables'
import { insertImage } from './media'
import { Menu, MenuItem } from './Menu'
import { insertShape, lineKinds, shapeKinds, type LineKind, type ShapeKind } from './shapes'
import { Button, Group, Rows } from './ui'
import InsertExtras, { CoverMenu } from './InsertExtras'
import type { PageSettings } from './pageSettings'

const ROWS = 6
const COLUMNS = 8

// Auswahl der Tabellengröße wie in Word: mit der Maus über die Kästchen fahren
function TablePicker({ onPick }: { onPick: (rows: number, cols: number) => void }) {
  const [hover, setHover] = useState({ rows: 0, cols: 0 })

  return (
    <div className="table-picker">
      <div className="table-grid" style={{ gridTemplateColumns: `repeat(${COLUMNS}, 18px)` }}>
        {Array.from({ length: ROWS * COLUMNS }, (_, i) => {
          const rows = Math.floor(i / COLUMNS) + 1
          const cols = (i % COLUMNS) + 1
          return (
            <button
              key={i}
              aria-label={`${cols} × ${rows}`}
              className={rows <= hover.rows && cols <= hover.cols ? 'on' : ''}
              onMouseEnter={() => setHover({ rows, cols })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(rows, cols)}
            />
          )
        })}
      </div>
      <div className="group-label">{hover.rows ? `${hover.cols} × ${hover.rows}` : 'Spalten × Zeilen'}</div>
    </div>
  )
}

type Props = {
  editor: Editor
  onLink: () => void
  onPageParts: () => void
  onBookmark: () => void
  onCrossRef: () => void
  page: PageSettings
  onChange: (page: PageSettings) => void
  onComment: () => void
}

export default function InsertRibbon(props: Props) {
  const { editor, onLink, onPageParts, onBookmark, onCrossRef, page, onChange, onComment } = props
  const { inTable, inLink } = useEditorState({
    editor,
    selector: ({ editor }) => ({ inTable: editor.isActive('table'), inLink: editor.isActive('link') })
  })
  const chain = () => editor.chain().focus()

  return (
    <div className="ribbon">
      <Group label="Seiten">
        <Rows>
          <CoverMenu editor={editor} />
          <Button title="Leere Seite einfügen" icon={<DocumentPageBreakRegular />} label="Leere Seite" onClick={() => insertBlankPage(editor)} />
          <Button title="Seitenumbruch (Strg+Enter)" icon={<DocumentPageBreakRegular />} label="Seitenumbruch" onClick={() => insertPageBreak(editor)} />
        </Rows>
      </Group>

      <Group label="Bilder">
        <Button title="Bild einfügen" big icon={<Image32Regular />} label="Bild" onClick={() => void insertImage(editor)} />
      </Group>

      <Group label="Formen">
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Formen" icon={<ShapesRegular />} label="Formen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {(Object.keys(shapeKinds) as ShapeKind[])
                  .filter((kind) => kind !== 'textbox')
                  .map((kind) => (
                    <MenuItem key={kind} label={shapeKinds[kind]} onClick={() => (close(), insertShape(editor, kind))} />
                  ))}
                <div className="menu-separator" />
                {(Object.keys(lineKinds) as LineKind[]).map((kind) => (
                  <MenuItem key={kind} label={lineKinds[kind]} onClick={() => (close(), insertShape(editor, kind))} />
                ))}
              </>
            )}
          </Menu>
          <Button title="Textfeld einfügen" icon={<TextboxRegular />} label="Textfeld" onClick={() => insertShape(editor, 'textbox')} />
        </Rows>
      </Group>

      <Group label="Tabellen">
        <Menu trigger={(open, toggle) => <Button title="Tabelle einfügen" big icon={<Table32Regular />} label="Tabelle ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <TablePicker
              onPick={(rows, cols) => {
                chain().insertTable({ rows, cols, withHeaderRow: false }).run()
                close()
              }}
            />
          )}
        </Menu>
        <div className="rows grid">
          <Button
            title="Zeile darunter einfügen"
            icon={<TableInsertRow20Regular />}
            label="Zeile"
            disabled={!inTable}
            onClick={() => chain().addRowAfter().run()}
          />
          <Button
            title="Spalte rechts einfügen"
            icon={<TableInsertColumn20Regular />}
            label="Spalte"
            disabled={!inTable}
            onClick={() => chain().addColumnAfter().run()}
          />
          <Button
            title="Tabelle löschen"
            icon={<TableDismiss20Regular />}
            label="Tabelle"
            disabled={!inTable}
            onClick={() => chain().deleteTable().run()}
          />
          <Button
            title="Zeile löschen"
            icon={<TableDeleteRow20Regular />}
            label="Zeile"
            disabled={!inTable}
            onClick={() => chain().deleteRow().run()}
          />
          <Button
            title="Spalte löschen"
            icon={<TableDeleteColumn20Regular />}
            label="Spalte"
            disabled={!inTable}
            onClick={() => chain().deleteColumn().run()}
          />
        </div>
      </Group>

      <Group label="Text">
        <Rows>
          <Menu
            trigger={(open, toggle) => (
              <Button title="Datum und Uhrzeit" icon={<CalendarClock32Regular />} label="Datum" active={open} onClick={toggle} />
            )}
          >
            {(close) =>
              dateFormats.map((format) => (
                <MenuItem key={format.id} label={format.format(new Date())} onClick={() => (close(), insertDate(editor, format))} />
              ))
            }
          </Menu>
          <Menu
            trigger={(open, toggle) => (
              <Button title="Symbol einfügen" icon={<SymbolsRegular />} label="Symbol" active={open} onClick={toggle} />
            )}
          >
            {(close) => (
              <div className="symbol-grid">
                {symbols.map((symbol) => (
                  <button
                    key={symbol}
                    type="button"
                    title={symbol}
                    aria-label={`Symbol ${symbol}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (close(), insertText(editor, symbol))}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            )}
          </Menu>
          <Button title="Horizontale Trennlinie" icon={<LineHorizontal1Regular />} label="Trennlinie" onClick={() => insertRule(editor)} />
        </Rows>
      </Group>

      <Group label="Links">
        <Rows>
          <Button title="Link (Strg+K)" icon={<Link32Regular />} label="Link" active={inLink} onClick={onLink} />
          <Button title="Textmarke einfügen" icon={<Bookmark32Regular />} label="Textmarke" onClick={onBookmark} />
          <Button title="Querverweis einfügen" icon={<ArrowRouting20Regular />} label="Querverweis" onClick={onCrossRef} />
        </Rows>
      </Group>

      <InsertExtras editor={editor} page={page} onChange={onChange} onPageParts={onPageParts} onComment={onComment} />
    </div>
  )
}
