// Das Menüband von Matrix: Start, Einfügen, Seitenlayout, Formeln, Daten, Überprüfen, Ansicht
import {
  AlignBottom20Regular,
  AlignCenterVertical20Regular,
  AlignTop20Regular,
  ArrowDown20Regular,
  ArrowRight20Regular,
  ArrowSync24Regular,
  CursorClick24Regular,
  Eraser24Regular,
  Highlight24Regular,
  Image24Regular,
  Keyboard24Regular,
  PaintBucket24Regular,
  Pen24Regular,
  Shapes24Regular,
  Target24Regular,
  TextIndentIncrease24Regular,
  Tag24Regular,
  Color32Regular,
  DataBarVertical24Regular,
  DataTrending24Regular,
  Link24Regular,
  LockClosed24Regular,
  LockOpen24Regular,
  TableDismiss24Regular,
  TextColumnTwo24Regular,
  AutosumRegular,
  BorderAll20Regular,
  ClipboardPaste32Regular,
  CommentAdd32Regular,
  CommentArrowLeft24Regular,
  CommentArrowRight24Regular,
  CommentDismiss24Regular,
  DocumentPdf32Regular,
  List24Regular,
  Print32Regular,
  Table32Regular,
  TableSimple32Regular,
  ColorFill32Regular,
  Copy20Regular,
  Cut20Regular,
  DataBarHorizontal24Regular,
  DataBarVertical32Regular,
  DataLine32Regular,
  DataPie32Regular,
  Eraser20Regular,
  Filter32Regular,
  FilterDismiss24Regular,
  FontDecrease20Regular,
  FontIncrease20Regular,
  MathFormula32Regular,
  PaintBrush20Regular,
  PaintBucket20Regular,
  Search32Regular,
  TableCellsMerge20Regular,
  TableFreezeColumnAndRow24Regular,
  TextAlignCenter20Regular,
  TextAlignLeft20Regular,
  TextAlignRight20Regular,
  TextBold20Regular,
  TextColor20Regular,
  TextItalic20Regular,
  TextSortAscending24Regular,
  TextSortDescending24Regular,
  TextUnderline20Regular,
  TextWrap20Regular
} from '@fluentui/react-icons'
import type { ReactNode } from 'react'
import { Caret, Menu, MenuItem } from '../Menu'
import { showSettings } from '../settings'
import { useTheme } from '../theme'
import { Button, Check, Group, Rows } from '../ui'
import { functions, lazy, type Format } from './formula'
import { cellStyles, tableStyles } from './features'
import type { Pen } from './Shapes'
import type { Chart, ChartType, Page, RuleKind, Shape, Style, TableStyle } from './model'

export type Tab = 'Start' | 'Einfügen' | 'Zeichnen' | 'Seitenlayout' | 'Formeln' | 'Daten' | 'Überprüfen' | 'Ansicht' | 'Hilfe'

const fonts = ['Calibri', 'Arial', 'Segoe UI', 'Times New Roman', 'Georgia', 'Verdana', 'Courier New', 'Consolas']
const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72]
const colors = ['#1d1236', '#ffffff', '#7f7f7f', '#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#7030a0', '#ff2ec9', '#72aef5', '#ffe0f7', '#e3eeff']

const formats: [Format, string][] = [
  ['standard', 'Standard'],
  ['number', 'Zahl'],
  ['currency', 'Währung'],
  ['percent', 'Prozent'],
  ['date', 'Datum'],
  ['text', 'Text']
]

export type RibbonActions = {
  style: Style
  setStyle: (patch: Style) => void
  decimals: (step: 1 | -1) => void
  paste: (valuesOnly?: boolean) => void
  cut: () => void
  copy: () => void
  painting: boolean
  paint: () => void
  insertLines: (axis: 'row' | 'col', remove: boolean) => void
  autoFunction: (name: string) => void
  insertFunction: (name: string) => void
  fill: (direction: 'down' | 'right') => void
  clear: (what: 'values' | 'styles' | 'all') => void
  sort: (descending: boolean) => void
  find: () => void
  showFormulas: boolean
  setShowFormulas: (on: boolean) => void
  gridlines: boolean
  setGridlines: (on: boolean) => void
  formulaBar: boolean
  setFormulaBar: (on: boolean) => void
  zoom: number
  setZoom: (zoom: number) => void
  fontStep: (step: 1 | -1) => void
  merged: boolean
  toggleMerge: () => void
  newRule: (kind: RuleKind) => void
  removeRules: (all: boolean) => void
  /** Das angeklickte Diagramm */
  chart: Chart | undefined
  insertChart: (type: ChartType) => void
  setChart: (patch: Partial<Chart>) => void
  removeChart: () => void
  filtering: boolean
  filtered: boolean
  toggleFilter: () => void
  showAll: () => void
  frozen: boolean
  freeze: (kind: 'here' | 'row' | 'col' | 'none') => void
  shape: Shape | undefined
  insertShape: (kind: Shape['kind']) => void
  insertImage: () => void
  setShape: (patch: Partial<Shape>) => void
  removeShape: () => void
  shapeOrder: (front: boolean) => void
  editShapeText: () => void
  pen: Pen | null
  setPen: (pen: Pen | null) => void
  showHelp: (kind: 'keys' | 'functions') => void
  goalSeek: () => void
  outline: (kind: 'rows' | 'cols' | 'ungroup' | 'collapse' | 'expand') => void
  hasGroups: boolean
  names: string[]
  editNames: () => void
  useName: (name: string) => void
  cellStyle: (key: string) => void
  hasLink: boolean
  editLink: () => void
  removeLink: () => void
  insertSpark: (type: 'line' | 'column') => void
  removeSparks: () => void
  dedupe: () => void
  splitText: () => void
  protectedSheet: boolean
  toggleProtect: () => void
  locked: boolean
  toggleLock: () => void
  formatCells: (kind: 'rowHeight' | 'colWidth' | 'fitRows' | 'fitCols' | 'hideRows' | 'hideCols' | 'unhide') => void
  /** Liegt die Markierung in einer Tabellenvorlage? */
  inTable: boolean
  formatTable: (style: TableStyle) => void
  removeTable: () => void
  hasList: boolean
  editList: () => void
  removeList: () => void
  newPivot: () => void
  /** Ist das Blatt eine Pivot-Tabelle? */
  isPivot: boolean
  refreshPivot: () => void
  hasNote: boolean
  anyNotes: boolean
  editNote: () => void
  deleteNote: () => void
  gotoNote: (step: 1 | -1) => void
  showNotes: boolean
  setShowNotes: (on: boolean) => void
  page: Page
  setPage: (patch: Partial<Page>) => void
  setPrintArea: (set: boolean) => void
  print: (kind: 'paper' | 'pdf') => void
}

/** Beschriftetes Auswahlfeld in der Seiteneinrichtung */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <label className="page-choice">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

const shapeKinds: [Shape['kind'], string][] = [
  ['rect', 'Rechteck'],
  ['ellipse', 'Ellipse'],
  ['line', 'Linie'],
  ['arrow', 'Pfeil'],
  ['text', 'Textfeld']
]

const chartTypes: [ChartType, string, ReactNode][] = [
  ['column', 'Säulen', <DataBarVertical32Regular />],
  ['bar', 'Balken', <DataBarHorizontal24Regular fontSize={32} />],
  ['line', 'Linie', <DataLine32Regular />],
  ['pie', 'Kreis', <DataPie32Regular />]
]

const rules: [RuleKind, string][] = [
  ['gt', 'Größer als…'],
  ['lt', 'Kleiner als…'],
  ['between', 'Zwischen…'],
  ['eq', 'Gleich…'],
  ['contains', 'Text enthält…'],
  ['duplicate', 'Doppelte Werte…'],
  ['bar', 'Datenbalken…']
]

function ColorMenu({ title, icon, value, onPick }: { title: string; icon: ReactNode; value: string | undefined; onPick: (color: string | undefined) => void }) {
  return (
    <Menu
      trigger={(open, toggle) => (
        <Button title={title} active={open} onClick={toggle} icon={<span className="color-icon">{icon}<span style={{ background: value ?? 'transparent' }} /></span>} />
      )}
    >
      {(close) => (
        <>
          <div className="color-grid">
            {colors.map((color) => (
              <button key={color} type="button" className="color-cell" style={{ background: color }} aria-label={color} title={color} onMouseDown={(e) => e.preventDefault()} onClick={() => (close(), onPick(color))} />
            ))}
          </div>
          <MenuItem label="Keine Farbe" onClick={() => (close(), onPick(undefined))} />
        </>
      )}
    </Menu>
  )
}

export default function MatrixRibbon({ tab, actions }: { tab: Tab; actions: RibbonActions }) {
  const { style, setStyle } = actions
  const [theme, setTheme] = useTheme()
  const size = style.size ?? 11

  const autoSum = (
    <Menu
      trigger={(_, toggle) => (
        <div className="split-big">
          <Button title="AutoSumme" big icon={<AutosumRegular fontSize={32} />} label="AutoSumme" onClick={() => actions.autoFunction('SUMME')} />
          <Caret title="Weitere AutoFunktionen" onClick={toggle} />
        </div>
      )}
    >
      {(close) =>
        [
          ['SUMME', 'Summe'],
          ['MITTELWERT', 'Mittelwert'],
          ['ANZAHL', 'Anzahl'],
          ['MAX', 'Maximum'],
          ['MIN', 'Minimum']
        ].map(([name, label]) => <MenuItem key={name} label={label} onClick={() => (close(), actions.autoFunction(name))} />)
      }
    </Menu>
  )

  if (tab === 'Zeichnen') {
    const pen = actions.pen
    const inks = ['#1d1236', '#ec4647', '#f47230', '#f2a600', '#008a17', '#257de0', '#6a4ce2', '#ff3fb4']
    return (
      <div className="ribbon">
        <Group label="Werkzeuge">
          <Button title="Nicht zeichnen, Objekte auswählen" big icon={<CursorClick24Regular fontSize={32} />} label="Auswählen" active={!pen} onClick={() => actions.setPen(null)} />
          <Button title="Stift" big icon={<Pen24Regular fontSize={32} />} label="Stift" active={pen?.tool === 'pen'} onClick={() => actions.setPen({ tool: 'pen', color: pen?.color ?? '#1d1236', width: pen?.tool === 'pen' ? pen.width : 3 })} />
          <Button title="Textmarker" big icon={<Highlight24Regular fontSize={32} />} label="Textmarker" active={pen?.tool === 'marker'} onClick={() => actions.setPen({ tool: 'marker', color: pen && pen.tool !== 'eraser' ? pen.color : '#f2a600', width: 14 })} />
          <Button title="Radierer: eine Zeichnung anklicken löscht sie" big icon={<Eraser24Regular fontSize={32} />} label="Radierer" active={pen?.tool === 'eraser'} onClick={() => actions.setPen({ tool: 'eraser', color: '#000000', width: 1 })} />
        </Group>
        <Group label="Farbe">
          <div className="pen-colors">
            {inks.map((color) => (
              <button key={color} type="button" className={`color-cell${pen?.color === color ? ' chosen' : ''}`} style={{ background: color }} aria-label={`Stiftfarbe ${color}`} title={color} disabled={!pen || pen.tool === 'eraser'} onMouseDown={(e) => e.preventDefault()} onClick={() => pen && actions.setPen({ ...pen, color })} />
            ))}
          </div>
        </Group>
        <Group label="Stärke">
          <Choice label="Strichstärke" value={String(pen?.width ?? 3)} options={['1', '2', '3', '5', '8', '14', '22'].map((n) => [n, `${n} px`] as [string, string])} onChange={(n) => pen && pen.tool !== 'eraser' && actions.setPen({ ...pen, width: Number(n) })} />
        </Group>
      </div>
    )
  }

  if (tab === 'Hilfe') {
    return (
      <div className="ribbon">
        <Group label="Hilfe">
          <Button title="Alle Tastenkürzel von Matrix" big icon={<Keyboard24Regular fontSize={32} />} label="Tastenkürzel" onClick={() => actions.showHelp('keys')} />
          <Button title="Alle Funktionen mit ihren Angaben" big icon={<MathFormula32Regular />} label="Funktionen" onClick={() => actions.showHelp('functions')} />
        </Group>
      </div>
    )
  }

  if (tab === 'Seitenlayout') {
    const page = actions.page
    return (
      <div className="ribbon">
        <Group label="Seite einrichten">
          <Rows>
            <Choice label="Ränder" value={page.margin} options={[['normal', 'Normal'], ['wide', 'Breit'], ['narrow', 'Schmal']]} onChange={(margin) => actions.setPage({ margin })} />
            <Choice label="Ausrichtung" value={page.orientation} options={[['auto', 'Automatisch'], ['portrait', 'Hochformat'], ['landscape', 'Querformat']]} onChange={(orientation) => actions.setPage({ orientation })} />
          </Rows>
          <Rows>
            <Choice label="Papier" value={page.paper} options={[['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5']]} onChange={(paper) => actions.setPage({ paper })} />
            <Choice
              label="Größe"
              value={page.fit === 'custom' ? String(page.zoom ?? 100) : page.fit}
              options={[['width', 'Auf Seitenbreite'], ['page', 'Auf eine Seite'], ['none', 'Originalgröße'], ['150', '150 %'], ['125', '125 %'], ['90', '90 %'], ['75', '75 %'], ['50', '50 %']]}
              onChange={(key) => actions.setPage(/^\d+$/.test(key) ? { fit: 'custom', zoom: Number(key) } : { fit: key as 'width' | 'page' | 'none' })}
            />
          </Rows>
        </Group>
        <Group label="Druckbereich">
          <Rows>
            <Button title="Nur die Markierung drucken" label="Festlegen" onClick={() => actions.setPrintArea(true)} />
            <Button title="Wieder alles drucken" label="Aufheben" disabled={!page.area} onClick={() => actions.setPrintArea(false)} />
          </Rows>
        </Group>
        <Group label="Mitdrucken">
          <Rows>
            <Check label="Gitternetzlinien" checked={page.grid} onChange={(grid) => actions.setPage({ grid })} />
            <Check label="Zeilen- und Spaltenköpfe" checked={page.headings} onChange={(headings) => actions.setPage({ headings })} />
          </Rows>
        </Group>
        <Group label="Drucktitel">
          <Rows>
            <Check label="Erste Zeile wiederholen" checked={!!page.repeat} onChange={(repeat) => actions.setPage({ repeat })} />
            <Check label="Seitenzahlen" checked={!!page.numbers} onChange={(numbers) => actions.setPage({ numbers })} />
          </Rows>
        </Group>
        <Group label="Ausgabe">
          <Button title="Drucken (Strg+P)" big icon={<Print32Regular />} label="Drucken" onClick={() => actions.print('paper')} />
          <Button title="Als PDF speichern" big icon={<DocumentPdf32Regular />} label="PDF" onClick={() => actions.print('pdf')} />
        </Group>
      </div>
    )
  }

  if (tab === 'Überprüfen') {
    return (
      <div className="ribbon">
        <Group label="Kommentare">
          <Button title="Kommentar schreiben (Umschalt+F2)" big icon={<CommentAdd32Regular />} label={actions.hasNote ? 'Bearbeiten' : 'Neuer Kommentar'} onClick={actions.editNote} />
          <Button title="Kommentar löschen" big icon={<CommentDismiss24Regular fontSize={32} />} label="Löschen" disabled={!actions.hasNote} onClick={actions.deleteNote} />
          <Button title="Vorheriger Kommentar" big icon={<CommentArrowLeft24Regular fontSize={32} />} label="Vorheriger" disabled={!actions.anyNotes} onClick={() => actions.gotoNote(-1)} />
          <Button title="Nächster Kommentar" big icon={<CommentArrowRight24Regular fontSize={32} />} label="Nächster" disabled={!actions.anyNotes} onClick={() => actions.gotoNote(1)} />
          <Check label="Alle anzeigen" checked={actions.showNotes} onChange={actions.setShowNotes} />
        </Group>
        <Group label="Schützen">
          <Button title="Blatt schützen: nur freigegebene Zellen lassen sich ändern" big icon={actions.protectedSheet ? <LockOpen24Regular fontSize={32} /> : <LockClosed24Regular fontSize={32} />} label={actions.protectedSheet ? 'Schutz aufheben' : 'Blatt schützen'} active={actions.protectedSheet} onClick={actions.toggleProtect} />
          <Rows>
            <Check label="Zellen gesperrt" checked={actions.locked} onChange={actions.toggleLock} />
          </Rows>
        </Group>
      </div>
    )
  }

  if (tab === 'Einfügen') {
    const chart = actions.chart
    return (
      <div className="ribbon">
        <Group label="Tabellen">
          <Button title="Pivot-Tabelle aus der Liste erstellen" big icon={<TableSimple32Regular />} label="Pivot-Tabelle" onClick={actions.newPivot} />
        </Group>
        <Group label="Illustrationen">
          <Button title="Ein Bild aus einer Datei einfügen" big icon={<Image24Regular fontSize={32} />} label="Bild" onClick={actions.insertImage} />
          <Menu trigger={(open, toggle) => <Button title="Formen und Textfelder" big icon={<Shapes24Regular fontSize={32} />} label="Formen" active={open} onClick={toggle} />}>
            {(close) =>
              shapeKinds.map(([kind, label]) => <MenuItem key={kind} label={label} onClick={() => (close(), actions.insertShape(kind))} />)
            }
          </Menu>
        </Group>
        {actions.shape && actions.shape.kind !== 'ink' && (
          <Group label="Ausgewählte Form">
            <Rows>
              {actions.shape.kind !== 'image' && actions.shape.kind !== 'line' && actions.shape.kind !== 'arrow' && <ColorMenu title="Füllfarbe der Form" icon={<PaintBucket24Regular />} value={actions.shape.fill} onPick={(fill) => actions.setShape({ fill })} />}
              {actions.shape.kind !== 'image' && <ColorMenu title="Linien- und Textfarbe der Form" icon={<Pen24Regular />} value={actions.shape.stroke} onPick={(stroke) => actions.setShape({ stroke })} />}
              {actions.shape.kind !== 'image' && actions.shape.kind !== 'text' && (
                <Choice label="Linienstärke" value={String(actions.shape.width ?? 2)} options={['1', '2', '3', '5', '8'].map((n) => [n, `${n} px`] as [string, string])} onChange={(n) => actions.setShape({ width: Number(n) })} />
              )}
            </Rows>
            {actions.shape.kind !== 'line' && actions.shape.kind !== 'arrow' && <Button title="Text der Form ändern" label={actions.shape.kind === 'image' ? 'Beschreibung' : 'Text…'} onClick={actions.editShapeText} />}
            {(actions.shape.kind === 'line' || actions.shape.kind === 'arrow') && <Button title="Linie spiegeln" label="Spiegeln" onClick={() => actions.setShape({ flip: !actions.shape!.flip })} />}
            <Button title="Form nach vorne" label="Nach vorne" onClick={() => actions.shapeOrder(true)} />
            <Button title="Form nach hinten" label="Nach hinten" onClick={() => actions.shapeOrder(false)} />
            <Button title="Form löschen" label="Form löschen" onClick={actions.removeShape} />
          </Group>
        )}
        <Group label="Hyperlinks">
          <Button title="Link in die Zelle einfügen (Strg+Klick öffnet ihn)" big icon={<Link24Regular fontSize={32} />} label="Link" active={actions.hasLink} onClick={actions.editLink} />
          <Button title="Link entfernen" label="Link entfernen" disabled={!actions.hasLink} onClick={actions.removeLink} />
        </Group>
        <Group label="Sparklines">
          <Button title="Linien-Sparkline neben die Markierung" big icon={<DataTrending24Regular fontSize={32} />} label="Linie" onClick={() => actions.insertSpark('line')} />
          <Button title="Säulen-Sparkline neben die Markierung" big icon={<DataBarVertical24Regular fontSize={32} />} label="Säule" onClick={() => actions.insertSpark('column')} />
          <Button title="Sparklines in der Markierung entfernen" label="Sparklines entfernen" onClick={actions.removeSparks} />
        </Group>
        <Group label="Diagramme">
          {chartTypes.map(([type, label, icon]) => (
            <Button key={type} title={`${type === 'line' ? 'Linien' : label}diagramm`} big icon={icon} label={label} active={chart?.type === type} onClick={() => (chart ? actions.setChart({ type }) : actions.insertChart(type))} />
          ))}
        </Group>
        <Group label="Ausgewähltes Diagramm">
          <Rows>
            {/* Übernommen wird beim Verlassen, sonst wäre jeder Buchstabe ein Rückgängig-Schritt */}
            <input
              key={`${chart?.id}:${chart?.title}`}
              className="chart-name"
              aria-label="Diagrammtitel"
              placeholder="Diagrammtitel"
              data-keep
              disabled={!chart}
              defaultValue={chart?.title ?? ''}
              onBlur={(e) => chart && e.target.value !== chart.title && actions.setChart({ title: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
            />
            <Button title="Diagramm löschen" label="Diagramm löschen" disabled={!chart} onClick={actions.removeChart} />
          </Rows>
        </Group>
      </div>
    )
  }

  if (tab === 'Formeln') {
    const all = { ...functions, ...lazy }
    const groups = ['Finanzmathematik', 'Logisch', 'Text', 'Datum', 'Nachschlagen', 'Mathematik', 'Statistik', 'Information']
    return (
      <div className="ribbon">
        <Group label="Funktionsbibliothek">
          {autoSum}
          {groups.map((group) => (
            <Menu key={group} trigger={(open, toggle) => <Button title={group} big icon={<MathFormula32Regular />} label={group} active={open} onClick={toggle} />}>
              {(close) =>
                Object.entries(all)
                  .filter(([, fn]) => fn.group === group)
                  .map(([name, fn]) => <MenuItem key={name} value={name} label={fn.hint} onClick={() => (close(), actions.insertFunction(name))} />)
              }
            </Menu>
          ))}
        </Group>
        <Group label="Definierte Namen">
          <Button title="Namen verwalten und neue Namen für die Markierung festlegen" big icon={<Tag24Regular fontSize={32} />} label="Namen" onClick={actions.editNames} />
          <Menu trigger={(open, toggle) => <Button title="Namen in der Formel verwenden" label="In Formel ▾" active={open} disabled={!actions.names.length} onClick={toggle} />}>
            {(close) => actions.names.map((name) => <MenuItem key={name} label={name} onClick={() => (close(), actions.useName(name))} />)}
          </Menu>
        </Group>
        <Group label="Formelüberwachung">
          <Check label="Formeln anzeigen" checked={actions.showFormulas} onChange={actions.setShowFormulas} />
        </Group>
      </div>
    )
  }

  if (tab === 'Daten') {
    return (
      <div className="ribbon">
        <Group label="Sortieren und Filtern">
          <Button title="Aufsteigend sortieren" big icon={<TextSortAscending24Regular />} label="A bis Z" onClick={() => actions.sort(false)} />
          <Button title="Absteigend sortieren" big icon={<TextSortDescending24Regular />} label="Z bis A" onClick={() => actions.sort(true)} />
          <Button title="Filtern" big icon={<Filter32Regular />} label="Filtern" active={actions.filtering} onClick={actions.toggleFilter} />
          <Button title="Alle Zeilen wieder anzeigen" big icon={<FilterDismiss24Regular fontSize={32} />} label="Alle anzeigen" disabled={!actions.filtered} onClick={actions.showAll} />
        </Group>
        <Group label="Gliederung">
          <Button title="Markierte Zeilen gruppieren" big icon={<TextIndentIncrease24Regular fontSize={32} />} label="Zeilen gruppieren" onClick={() => actions.outline('rows')} />
          <Button title="Markierte Spalten gruppieren" big icon={<TextIndentIncrease24Regular fontSize={32} />} label="Spalten gruppieren" onClick={() => actions.outline('cols')} />
          <Button title="Gruppierung der Markierung aufheben" label="Gruppierung aufheben" disabled={!actions.hasGroups} onClick={() => actions.outline('ungroup')} />
          <Button title="Alle Gruppen einklappen" label="Alle einklappen" disabled={!actions.hasGroups} onClick={() => actions.outline('collapse')} />
          <Button title="Alle Gruppen ausklappen" label="Alle ausklappen" disabled={!actions.hasGroups} onClick={() => actions.outline('expand')} />
        </Group>
        <Group label="Prognose">
          <Button title="Zielwertsuche: eine Zelle so ändern, dass eine Formel einen Zielwert ergibt" big icon={<Target24Regular fontSize={32} />} label="Zielwertsuche" onClick={actions.goalSeek} />
        </Group>
        <Group label="Datentools">
          <Button title="Auswahlliste für die Markierung" big icon={<List24Regular fontSize={32} />} label="Auswahlliste" active={actions.hasList} onClick={actions.editList} />
          <Button title="Auswahlliste entfernen" label="Liste entfernen" disabled={!actions.hasList} onClick={actions.removeList} />
          <Button title="Doppelte Zeilen entfernen" big icon={<TableDismiss24Regular fontSize={32} />} label="Duplikate entfernen" onClick={actions.dedupe} />
          <Button title="Text einer Spalte an einem Trennzeichen aufteilen" big icon={<TextColumnTwo24Regular fontSize={32} />} label="Text in Spalten" onClick={actions.splitText} />
        </Group>
        <Group label="Pivot-Tabelle">
          <Button title="Pivot-Tabelle neu berechnen" big icon={<ArrowSync24Regular fontSize={32} />} label="Aktualisieren" disabled={!actions.isPivot} onClick={actions.refreshPivot} />
        </Group>
        <Group label="Suchen">
          <Button title="Suchen und Ersetzen (Strg+F)" big icon={<Search32Regular />} label="Suchen und Ersetzen" onClick={actions.find} />
        </Group>
      </div>
    )
  }

  if (tab === 'Ansicht') {
    return (
      <div className="ribbon">
        <Group label="Einblenden">
          <Rows>
            <Check label="Gitternetzlinien" checked={actions.gridlines} onChange={actions.setGridlines} />
            <Check label="Bearbeitungsleiste" checked={actions.formulaBar} onChange={actions.setFormulaBar} />
            <Check label="Formeln anzeigen" checked={actions.showFormulas} onChange={actions.setShowFormulas} />
          </Rows>
        </Group>
        <Group label="Fenster">
          <Menu trigger={(open, toggle) => <Button title="Fenster fixieren" big icon={<TableFreezeColumnAndRow24Regular fontSize={32} />} label="Fenster fixieren" active={open || actions.frozen} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Fixieren ab der Markierung" onClick={() => (close(), actions.freeze('here'))} />
                <MenuItem label="Oberste Zeile fixieren" onClick={() => (close(), actions.freeze('row'))} />
                <MenuItem label="Erste Spalte fixieren" onClick={() => (close(), actions.freeze('col'))} />
                <MenuItem label="Fixierung aufheben" disabled={!actions.frozen} onClick={() => (close(), actions.freeze('none'))} />
              </>
            )}
          </Menu>
        </Group>
        <Group label="Zoom">
          {[75, 100, 150, 200].map((zoom) => (
            <Button key={zoom} title={`Zoom ${zoom} %`} label={`${zoom} %`} active={actions.zoom === zoom} onClick={() => actions.setZoom(zoom)} />
          ))}
        </Group>
        <Group label="Darstellung">
          <Rows>
            <Check label="Dunkel" checked={theme === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} />
            <Button title="Einstellungen" label="Sprache und Farben…" onClick={() => showSettings()} />
          </Rows>
        </Group>
      </div>
    )
  }

  return (
    <div className="ribbon">
      <Group label="Zwischenablage">
        <Menu
          trigger={(_, toggle) => (
            <div className="split-big">
              <Button title="Einfügen (Strg+V)" big icon={<ClipboardPaste32Regular />} label="Einfügen" onClick={() => actions.paste()} />
              <Caret title="Einfügen-Optionen" onClick={toggle} />
            </div>
          )}
        >
          {(close) => (
            <>
              <MenuItem label="Einfügen" onClick={() => (close(), actions.paste())} />
              <MenuItem label="Nur Werte einfügen" onClick={() => (close(), actions.paste(true))} />
            </>
          )}
        </Menu>
        <Rows>
          <Button title="Ausschneiden (Strg+X)" icon={<Cut20Regular />} onClick={actions.cut} />
          <Button title="Kopieren (Strg+C)" icon={<Copy20Regular />} onClick={actions.copy} />
          <Button title="Format übertragen" icon={<PaintBrush20Regular />} active={actions.painting} onClick={actions.paint} />
        </Rows>
      </Group>

      <Group label="Schriftart">
        <Rows>
          <div className="row">
            <select aria-label="Schriftart" className="font-select" value={style.font ?? 'Calibri'} onChange={(e) => setStyle({ font: e.target.value })}>
              {!fonts.includes(style.font ?? 'Calibri') && <option>{style.font}</option>}
              {fonts.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
            <select aria-label="Schriftgröße" className="size-select" value={size} onChange={(e) => setStyle({ size: Number(e.target.value) })}>
              {!sizes.includes(size) && <option>{size}</option>}
              {sizes.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <div className="row">
            <Button title="Fett (Strg+B)" icon={<TextBold20Regular />} active={!!style.b} onClick={() => setStyle({ b: !style.b })} />
            <Button title="Kursiv (Strg+I)" icon={<TextItalic20Regular />} active={!!style.i} onClick={() => setStyle({ i: !style.i })} />
            <Button title="Unterstrichen (Strg+U)" icon={<TextUnderline20Regular />} active={!!style.u} onClick={() => setStyle({ u: !style.u })} />
            <Button title="Schrift vergrößern" icon={<FontIncrease20Regular />} onClick={() => actions.fontStep(1)} />
            <Button title="Schrift verkleinern" icon={<FontDecrease20Regular />} onClick={() => actions.fontStep(-1)} />
            <span className="divider" />
            <Button title="Rahmen" icon={<BorderAll20Regular />} active={!!style.border} onClick={() => setStyle({ border: !style.border })} />
            <ColorMenu title="Füllfarbe" icon={<PaintBucket20Regular />} value={style.fill} onPick={(fill) => setStyle({ fill })} />
            <ColorMenu title="Schriftfarbe" icon={<TextColor20Regular />} value={style.color} onPick={(color) => setStyle({ color })} />
          </div>
        </Rows>
      </Group>

      <Group label="Textausrichtung">
        <Rows>
          <div className="row">
            <Button title="Oben ausrichten" icon={<AlignTop20Regular />} active={style.valign === 'top'} onClick={() => setStyle({ valign: 'top' })} />
            <Button title="Mittig ausrichten" icon={<AlignCenterVertical20Regular />} active={style.valign === 'middle'} onClick={() => setStyle({ valign: 'middle' })} />
            <Button title="Unten ausrichten" icon={<AlignBottom20Regular />} active={!style.valign} onClick={() => setStyle({ valign: undefined })} />
            <span className="divider" />
            <Button title="Zeilenumbruch" icon={<TextWrap20Regular />} active={!!style.wrap} onClick={() => setStyle({ wrap: !style.wrap })} />
          </div>
          <div className="row">
            <Button title="Linksbündig" icon={<TextAlignLeft20Regular />} active={style.align === 'left'} onClick={() => setStyle({ align: style.align === 'left' ? undefined : 'left' })} />
            <Button title="Zentriert" icon={<TextAlignCenter20Regular />} active={style.align === 'center'} onClick={() => setStyle({ align: style.align === 'center' ? undefined : 'center' })} />
            <Button title="Rechtsbündig" icon={<TextAlignRight20Regular />} active={style.align === 'right'} onClick={() => setStyle({ align: style.align === 'right' ? undefined : 'right' })} />
            <span className="divider" />
            <Button title="Verbinden und zentrieren (nur der erste Inhalt bleibt)" icon={<TableCellsMerge20Regular />} label="Verbinden" active={actions.merged} onClick={actions.toggleMerge} />
          </div>
        </Rows>
      </Group>

      <Group label="Zahl">
        <Rows>
          <select aria-label="Zahlenformat" className="format-select" value={style.format ?? 'standard'} onChange={(e) => setStyle({ format: e.target.value as Format, decimals: undefined })}>
            {formats.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="row">
            <Button title="Euro-Format" label="€" onClick={() => setStyle({ format: 'currency', decimals: undefined })} />
            <Button title="Prozentformat" label="%" onClick={() => setStyle({ format: 'percent', decimals: undefined })} />
            <Button title="Tausendertrennzeichen" label="000" onClick={() => setStyle({ format: 'number', decimals: undefined })} />
            <Button title="Mehr Nachkommastellen" label=",0+" onClick={() => actions.decimals(1)} />
            <Button title="Weniger Nachkommastellen" label=",0−" onClick={() => actions.decimals(-1)} />
          </div>
        </Rows>
      </Group>

      <Group label="Formatvorlagen">
        <Menu trigger={(open, toggle) => <Button title="Als Tabelle formatieren" big icon={<Table32Regular />} label="Als Tabelle" active={open || actions.inTable} onClick={toggle} />}>
          {(close) => (
            <>
              {(Object.keys(tableStyles) as TableStyle[]).map((key) => (
                <button key={key} type="button" className="menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => (close(), actions.formatTable(key))}>
                  <span className="table-swatch" style={{ background: `linear-gradient(${tableStyles[key].head} 50%, ${tableStyles[key].band} 50%)` }} />
                  {tableStyles[key].label}
                </button>
              ))}
              <div className="menu-separator" />
              <MenuItem label="Tabellenvorlage entfernen" disabled={!actions.inTable} onClick={() => (close(), actions.removeTable())} />
            </>
          )}
        </Menu>
        <Menu trigger={(open, toggle) => <Button title="Zellenformatvorlagen" big icon={<Color32Regular />} label="Zellenvorlagen" active={open} onClick={toggle} />}>
          {(close) =>
            cellStyles.map((entry) => (
              <MenuItem key={entry.key} label={entry.label} onClick={() => (close(), actions.cellStyle(entry.key))} />
            ))
          }
        </Menu>
        <Menu trigger={(open, toggle) => <Button title="Bedingte Formatierung" big icon={<ColorFill32Regular />} label="Bedingte Formatierung" active={open} onClick={toggle} />}>
          {(close) => (
            <>
              {rules.map(([kind, label]) => (
                <MenuItem key={kind} label={label} onClick={() => (close(), actions.newRule(kind))} />
              ))}
              <div className="menu-separator" />
              <MenuItem label="Regeln in der Markierung löschen" onClick={() => (close(), actions.removeRules(false))} />
              <MenuItem label="Alle Regeln löschen" onClick={() => (close(), actions.removeRules(true))} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Zellen">
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Zeilen oder Spalten einfügen" label="Einfügen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Zeilen einfügen" onClick={() => (close(), actions.insertLines('row', false))} />
                <MenuItem label="Spalten einfügen" onClick={() => (close(), actions.insertLines('col', false))} />
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Zeilenhöhe, Spaltenbreite, Ausblenden" label="Format ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Zeilenhöhe…" onClick={() => (close(), actions.formatCells('rowHeight'))} />
                <MenuItem label="Optimale Zeilenhöhe" onClick={() => (close(), actions.formatCells('fitRows'))} />
                <MenuItem label="Spaltenbreite…" onClick={() => (close(), actions.formatCells('colWidth'))} />
                <MenuItem label="Optimale Spaltenbreite" onClick={() => (close(), actions.formatCells('fitCols'))} />
                <div className="menu-separator" />
                <MenuItem label="Zeilen ausblenden" onClick={() => (close(), actions.formatCells('hideRows'))} />
                <MenuItem label="Spalten ausblenden" onClick={() => (close(), actions.formatCells('hideCols'))} />
                <MenuItem label="Einblenden" onClick={() => (close(), actions.formatCells('unhide'))} />
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Zeilen oder Spalten löschen" label="Löschen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Zeilen löschen" onClick={() => (close(), actions.insertLines('row', true))} />
                <MenuItem label="Spalten löschen" onClick={() => (close(), actions.insertLines('col', true))} />
              </>
            )}
          </Menu>
        </Rows>
      </Group>

      <Group label="Bearbeiten">
        {autoSum}
        <Rows>
          <Button title="Nach unten ausfüllen (Strg+D)" icon={<ArrowDown20Regular />} onClick={() => actions.fill('down')} />
          <Button title="Nach rechts ausfüllen (Strg+R)" icon={<ArrowRight20Regular />} onClick={() => actions.fill('right')} />
          <Menu trigger={(open, toggle) => <Button title="Löschen" icon={<Eraser20Regular />} active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Inhalte löschen" onClick={() => (close(), actions.clear('values'))} />
                <MenuItem label="Formate löschen" onClick={() => (close(), actions.clear('styles'))} />
                <MenuItem label="Alles löschen" onClick={() => (close(), actions.clear('all'))} />
              </>
            )}
          </Menu>
        </Rows>
      </Group>
    </div>
  )
}
