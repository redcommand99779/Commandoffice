import {
  AlignSpaceEvenlyHorizontal20Regular,
  AlignSpaceEvenlyVertical20Regular,
  ArrowAutofitWidth20Regular,
  ArrowSort20Regular,
  Calculator20Regular,
  CursorClick20Regular,
  Eraser20Regular,
  Grid20Regular,
  Settings20Regular,
  TableCellsMerge20Regular,
  TableCellsSplit20Regular,
  TableDeleteRow20Regular,
  TableDismiss20Regular,
  TableInsertColumn20Regular,
  TableInsertRow20Regular,
  TextDirectionRotate90Right20Regular,
  TextT20Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { Menu, MenuItem } from './Menu'
import {
  alignCells,
  autoFit,
  canSortTable,
  canSplitTable,
  cellPaddings,
  columnWidths,
  currentTable,
  equalColumns,
  equalRows,
  formulas,
  horizontalAligns,
  insertFormula,
  rowHeight,
  selectInTable,
  separators,
  setCells,
  setColumnWidth,
  setRowHeight,
  setTableAttrs,
  sortTable,
  splitTable,
  tableAligns,
  tableInfo,
  tableToText,
  tableWidths,
  verticalAligns,
  type Formula,
  type HorizontalAlign,
  type Separator,
  type VerticalAlign
} from './tables'
import { Button, Check, Group, Rows } from './ui'

const toCm = (px: number) => Math.round((px / 96) * 2.54 * 10) / 10
const toPx = (cm: number) => (cm / 2.54) * 96

/** Zahlenfeld in cm: übernimmt bei Enter, beim Verlassen und bei den Pfeilen des Feldes */
function SizeField(props: { label: string; name: string; value: number | null; onCommit: (cm: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (text: string) => {
    setDraft(null)
    const value = Number(text)
    if (value >= 0.4 && value <= 60 && value !== props.value) props.onCommit(value)
  }
  return (
    <label className="field size-field">
      {props.label}
      <input
        type="number"
        aria-label={props.name}
        min={0.4}
        max={60}
        step={0.1}
        value={draft ?? props.value ?? ''}
        onChange={(e) => ((e.nativeEvent as InputEvent).inputType ? setDraft(e.target.value) : commit(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget.value)}
        onBlur={(e) => draft !== null && commit(e.target.value)}
      />
    </label>
  )
}

/** Tabellenlayout wie in Word: Auswählen, Zeilen und Spalten, Größe, Ausrichtung und Daten */
export default function TableLayoutRibbon(props: { editor: Editor; gridlines: boolean; onGridlines: (on: boolean) => void }) {
  const { editor, gridlines, onGridlines } = props
  const { info, sortable, splittable, canMerge, canSplit, align, valign, width, height } = useEditorState({
    editor,
    selector: ({ editor }) => {
      const found = currentTable(editor.state)
      const widths = columnWidths(editor)
      const height = rowHeight(editor)
      return {
        info: tableInfo(editor.state),
        sortable: canSortTable(editor.state),
        splittable: canSplitTable(editor.state),
        canMerge: editor.can().mergeCells(),
        canSplit: editor.can().splitCell(),
        align: (['left', 'center', 'right'] as const).find((a) => editor.isActive({ textAlign: a })) ?? 'left',
        valign: (found?.table.nodeAt(found.map.map[found.rect.top * found.map.width + found.rect.left])?.attrs.valign ?? 'top') as VerticalAlign,
        width: found && widths ? toCm(widths[found.rect.left]) : null,
        height: height === null ? null : toCm(height)
      }
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b)
  })
  const [erasing, setErasing] = useState(editor.storage.tableFormat.painter?.kind === 'eraser')
  const toggleEraser = () => {
    editor.storage.tableFormat.painter = erasing ? null : { kind: 'eraser' }
    editor.view.dom.classList.toggle('painting', !erasing)
    setErasing(!erasing)
  }
  // Wird der Reiter verlassen, ist der Radierer wieder aus
  useEffect(
    () => () => {
      editor.storage.tableFormat.painter = null
      if (!editor.isDestroyed) editor.view.dom.classList.remove('painting')
    },
    [editor]
  )
  const chain = () => editor.chain().focus()
  if (!info) return <div className="ribbon" />

  return (
    <div className="ribbon table-layout-ribbon">
      <Group label="Tabelle">
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Zelle, Spalte, Zeile oder Tabelle markieren" icon={<CursorClick20Regular />} label="Auswählen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Zelle auswählen" onClick={() => (close(), selectInTable(editor, 'cell'))} />
                <MenuItem label="Spalte auswählen" onClick={() => (close(), selectInTable(editor, 'column'))} />
                <MenuItem label="Zeile auswählen" onClick={() => (close(), selectInTable(editor, 'row'))} />
                <MenuItem label="Tabelle auswählen" onClick={() => (close(), selectInTable(editor, 'table'))} />
              </>
            )}
          </Menu>
          <Button title="Tabellen-Gitternetzlinien anzeigen" icon={<Grid20Regular />} label="Gitternetz" active={gridlines} onClick={() => onGridlines(!gridlines)} />
          <Menu trigger={(open, toggle) => <Button title="Tabelleneigenschaften" icon={<Settings20Regular />} label="Eigenschaften ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {Object.entries(tableAligns).map(([key, label]) => (
                  <MenuItem key={key} label={`Tabelle ${label.toLowerCase()}`} checked={info.attrs.tableAlign === key} onClick={() => (close(), setTableAttrs(editor, { tableAlign: key }))} />
                ))}
                <div className="menu-separator" />
                {Object.entries(tableWidths).map(([key, label]) => (
                  <MenuItem key={key} label={`Breite: ${label}`} checked={info.attrs.tableWidth === key} onClick={() => (close(), equalColumns(editor), setTableAttrs(editor, { tableWidth: key, fit: null }))} />
                ))}
              </>
            )}
          </Menu>
        </Rows>
      </Group>

      <Group label="Zeilen und Spalten">
        <Menu trigger={(open, toggle) => <Button title="Zeilen, Spalten oder Tabelle löschen" big icon={<TableDismiss20Regular />} label="Löschen ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <MenuItem label="Zeile löschen" onClick={() => (close(), chain().deleteRow().run())} />
              <MenuItem label="Spalte löschen" onClick={() => (close(), chain().deleteColumn().run())} />
              <MenuItem label="Tabelle löschen" onClick={() => (close(), chain().deleteTable().run())} />
            </>
          )}
        </Menu>
        <Button title="Zeile darüber einfügen" big icon={<TableInsertRow20Regular />} label="Zeile oberhalb" onClick={() => chain().addRowBefore().run()} />
        <Rows>
          <Button title="Zeile darunter einfügen" icon={<TableInsertRow20Regular />} label="Unterhalb" onClick={() => chain().addRowAfter().run()} />
          <Button title="Spalte links einfügen" icon={<TableInsertColumn20Regular />} label="Spalte links" onClick={() => chain().addColumnBefore().run()} />
          <Button title="Spalte rechts einfügen" icon={<TableInsertColumn20Regular />} label="Spalte rechts" onClick={() => chain().addColumnAfter().run()} />
        </Rows>
      </Group>

      <Group label="Zusammenführen">
        <Rows>
          <Button title="Markierte Zellen verbinden" icon={<TableCellsMerge20Regular />} label="Zellen verbinden" disabled={!canMerge} onClick={() => chain().mergeCells().run()} />
          <Button title="Verbundene Zelle wieder teilen" icon={<TableCellsSplit20Regular />} label="Zellen teilen" disabled={!canSplit} onClick={() => chain().splitCell().run()} />
          <Button title="Tabelle vor dieser Zeile teilen" icon={<TableDeleteRow20Regular />} label="Tabelle teilen" disabled={!splittable} onClick={() => splitTable(editor)} />
        </Rows>
        <Button title="Radierer: Linie zwischen zwei Zellen anklicken, um sie zu verbinden" big icon={<Eraser20Regular />} label="Radierer" active={erasing} onClick={toggleEraser} />
      </Group>

      <Group label="Zellengröße">
        <Rows>
          <SizeField label="Höhe" name="Zeilenhöhe in Zentimetern" value={height} onCommit={(cm) => setRowHeight(editor, toPx(cm))} />
          <SizeField label="Breite" name="Spaltenbreite in Zentimetern" value={width} onCommit={(cm) => setColumnWidth(editor, toPx(cm))} />
          <Menu trigger={(open, toggle) => <Button title="Spaltenbreite automatisch anpassen" icon={<ArrowAutofitWidth20Regular />} label="AutoAnpassen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="An Inhalt anpassen" checked={info.attrs.fit === 'content'} onClick={() => (close(), autoFit(editor, 'content'))} />
                <MenuItem label="An Fenster anpassen" onClick={() => (close(), autoFit(editor, 'window'))} />
                <MenuItem label="Feste Spaltenbreite" onClick={() => (close(), autoFit(editor, 'fixed'))} />
              </>
            )}
          </Menu>
        </Rows>
        <Rows>
          <Button title="Zeilen gleichmäßig verteilen" icon={<AlignSpaceEvenlyVertical20Regular />} onClick={() => equalRows(editor)} />
          <Button title="Spalten gleichmäßig verteilen" icon={<AlignSpaceEvenlyHorizontal20Regular />} onClick={() => equalColumns(editor)} />
        </Rows>
      </Group>

      <Group label="Ausrichtung">
        <div className="align-grid">
          {(Object.keys(verticalAligns) as VerticalAlign[]).flatMap((v) =>
            (Object.keys(horizontalAligns) as HorizontalAlign[]).map((h) => (
              <button
                key={`${v}-${h}`}
                type="button"
                className={valign === v && align === h ? 'align-cell active' : 'align-cell'}
                title={`${verticalAligns[v]} ${horizontalAligns[h]} ausrichten`}
                aria-label={`${verticalAligns[v]} ${horizontalAligns[h]} ausrichten`}
                aria-pressed={valign === v && align === h}
                data-v={v}
                data-h={h}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => alignCells(editor, v, h)}
              >
                <span />
              </button>
            ))
          )}
        </div>
        <Rows>
        <Menu trigger={(open, toggle) => <Button title="Textrichtung in der Zelle" icon={<TextDirectionRotate90Right20Regular />} label="Textrichtung ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <MenuItem label="Waagerecht" onClick={() => (close(), setCells(editor, { direction: null }))} />
              <MenuItem label="Von oben nach unten" onClick={() => (close(), setCells(editor, { direction: 'down' }))} />
              <MenuItem label="Von unten nach oben" onClick={() => (close(), setCells(editor, { direction: 'up' }))} />
            </>
          )}
        </Menu>
        <Menu trigger={(open, toggle) => <Button title="Abstand des Textes zum Zellenrand" icon={<TextT20Regular />} label="Zellenränder ▾" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              {Object.entries(cellPaddings).map(([key, label]) => (
                <MenuItem key={key} label={label} checked={info.attrs.cellPadding === key} onClick={() => (close(), setTableAttrs(editor, { cellPadding: key }))} />
              ))}
            </>
          )}
        </Menu>
        </Rows>
      </Group>

      <Group label="Daten">
        <Menu trigger={(open, toggle) => <Button title="Nach der Spalte mit der Schreibmarke sortieren" big icon={<ArrowSort20Regular />} label="Sortieren ▾" disabled={!sortable} active={open} onClick={toggle} />}>
          {(close) => (
            <>
              <MenuItem label="Aufsteigend (A–Z, 1–9)" onClick={() => (close(), sortTable(editor, false))} />
              <MenuItem label="Absteigend (Z–A, 9–1)" onClick={() => (close(), sortTable(editor, true))} />
            </>
          )}
        </Menu>
        <Rows>
          <Check label="Kopf wiederholen" checked={info.attrs.repeatHeader} onChange={(repeatHeader) => setTableAttrs(editor, { repeatHeader })} />
          <Menu trigger={(open, toggle) => <Button title="Tabelle in Text umwandeln" label="In Text ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {(Object.keys(separators) as Separator[]).map((key) => (
                  <MenuItem key={key} label={`Getrennt durch ${separators[key][0]}`} onClick={() => (close(), tableToText(editor, key))} />
                ))}
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Formel einfügen" icon={<Calculator20Regular />} label="Formel ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {(Object.keys(formulas) as Formula[]).map((key) => (
                  <MenuItem key={key} label={formulas[key]} onClick={() => (close(), insertFormula(editor, key))} />
                ))}
              </>
            )}
          </Menu>
        </Rows>
      </Group>
    </div>
  )
}
