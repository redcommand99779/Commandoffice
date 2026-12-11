import { BorderAll20Regular, BorderBottom20Regular, PaintBrush20Regular, PaintBucket20Regular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { Menu, MenuItem } from './Menu'
import {
  borderKinds,
  cellColors,
  lineStyles,
  lineWidths,
  penColors,
  setBorders,
  setCells,
  setTableAttrs,
  setTableStyle,
  tableInfo,
  tableStyles,
  type BorderKind,
  type Pen,
  type TableStyle
} from './tables'
import { Button, Check, Group, Rows } from './ui'

const widthLabel = (width: number) => `${({ 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½', 2.25: '2¼', 4.5: '4½' } as Record<number, string>)[width] ?? width} Pt.`

/** Tabellenentwurf wie in Word: Formatoptionen, Vorlagen, Schattierung und Rahmen */
export default function TableDesignRibbon({ editor }: { editor: Editor }) {
  const info = useEditorState({
    editor,
    selector: ({ editor }) => tableInfo(editor.state),
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b)
  })
  const storage = editor.storage.tableFormat
  const [pen, setPenState] = useState<Pen>(storage.pen)
  const [painting, setPainting] = useState(storage.painter?.kind === 'pen')
  const setPen = (next: Pen) => {
    storage.pen = next
    if (storage.painter?.kind === 'pen') storage.painter = { kind: 'pen', pen: next }
    setPenState(next)
  }
  const togglePainter = () => {
    storage.painter = painting ? null : { kind: 'pen', pen }
    editor.view.dom.classList.toggle('painting', !painting)
    setPainting(!painting)
  }
  // Wird der Reiter verlassen, endet das Übertragen
  useEffect(
    () => () => {
      storage.painter = null
      if (!editor.isDestroyed) editor.view.dom.classList.remove('painting')
    },
    [editor, storage]
  )
  const chain = () => editor.chain().focus()
  if (!info) return <div className="ribbon" />

  const option = (key: 'totalRow' | 'bandedRows' | 'lastColumn' | 'bandedColumns', label: string) => (
    <Check label={label} checked={info.attrs[key]} onChange={(value) => setTableAttrs(editor, { [key]: value })} />
  )

  return (
    <div className="ribbon">
      <Group label="Tabellenformatoptionen">
        <Rows>
          <Check label="Kopfzeile" checked={info.headerRow} onChange={() => chain().toggleHeaderRow().run()} />
          {option('totalRow', 'Ergebniszeile')}
          {option('bandedRows', 'Gebänderte Zeilen')}
        </Rows>
        <Rows>
          <Check label="Erste Spalte" checked={info.headerColumn} onChange={() => chain().toggleHeaderColumn().run()} />
          {option('lastColumn', 'Letzte Spalte')}
          {option('bandedColumns', 'Gebänderte Spalten')}
        </Rows>
      </Group>

      <Group label="Tabellenformatvorlagen">
        <div className="style-gallery">
          {(Object.keys(tableStyles) as TableStyle[]).map((key) => (
            <button
              key={key}
              type="button"
              className={info.style === key ? 'style-card active' : 'style-card'}
              title={tableStyles[key]}
              aria-label={`Tabellenstil ${tableStyles[key]}`}
              aria-pressed={info.style === key}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setTableStyle(editor, key)}
            >
              <span className="style-preview" data-preview={key}>
                {Array.from({ length: 12 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </button>
          ))}
        </div>
        <Menu trigger={(open, toggle) => <Button title="Schattierung der Zellen" big icon={<PaintBucket20Regular />} label="Schattierung ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <div className="palette">
                {cellColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="swatch-button"
                    style={{ background: color }}
                    title={color}
                    aria-label={`Zellfüllung ${color}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (close(), setCells(editor, { shading: color }))}
                  />
                ))}
              </div>
              <MenuItem label="Keine Füllung" onClick={() => (close(), setCells(editor, { shading: null }))} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Rahmen">
        <Rows>
          <select aria-label="Linienart" value={pen.style} onChange={(e) => setPen({ ...pen, style: e.target.value as Pen['style'] })}>
            {Object.entries(lineStyles).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="Linienstärke" value={pen.width} onChange={(e) => setPen({ ...pen, width: Number(e.target.value) })}>
            {lineWidths.map((width) => (
              <option key={width} value={width}>
                {widthLabel(width)}
              </option>
            ))}
          </select>
          <Menu
            trigger={(open, toggle) => (
              <Button title="Stiftfarbe" active={open} label="Stiftfarbe ▾" icon={<span className="pen-color" style={{ background: pen.color }} />} onClick={toggle} />
            )}
          >
            {(close) => (
              <div className="palette">
                {penColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="swatch-button"
                    style={{ background: color }}
                    title={color}
                    aria-label={`Stiftfarbe ${color}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (close(), setPen({ ...pen, color }))}
                  />
                ))}
              </div>
            )}
          </Menu>
        </Rows>
        <Menu trigger={(open, toggle) => <Button title="Rahmenlinien der markierten Zellen" big icon={<BorderAll20Regular />} label="Rahmen ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              {(Object.keys(borderKinds) as BorderKind[]).map((kind) => (
                <MenuItem key={kind} label={borderKinds[kind]} onClick={() => (close(), setBorders(editor, kind, pen))} />
              ))}
            </>
          )}
        </Menu>
        <Rows>
          <Button title="Rahmen übertragen: auf Linien klicken" icon={<PaintBrush20Regular />} label="Rahmen übertragen" active={painting} onClick={togglePainter} />
          <Button title="Linie unter den markierten Zellen" icon={<BorderBottom20Regular />} label="Linie unten" onClick={() => setBorders(editor, 'bottom', pen)} />
        </Rows>
      </Group>
    </div>
  )
}
