// Das Menüband von Matrix: Start, Einfügen, Formeln, Daten, Ansicht
import {
  AlignBottom20Regular,
  AlignCenterVertical20Regular,
  AlignTop20Regular,
  ArrowDown20Regular,
  ArrowRight20Regular,
  AutosumRegular,
  BorderAll20Regular,
  ClipboardPaste32Regular,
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
import type { Chart, ChartType, RuleKind, Style } from './model'

export type Tab = 'Start' | 'Einfügen' | 'Formeln' | 'Daten' | 'Ansicht'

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
}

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

  if (tab === 'Einfügen') {
    const chart = actions.chart
    return (
      <div className="ribbon">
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
    const groups = ['Mathematik', 'Statistik', 'Logisch', 'Text', 'Datum', 'Nachschlagen']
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
