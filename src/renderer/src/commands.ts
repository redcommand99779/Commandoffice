import type { Editor } from '@tiptap/react'
import { applyCustomStyle, type CustomStyle } from './customStyles'
import { applyListStyle } from './formatting'
import { bulletStyles, orderedStyles } from './lists'
import { changeCase, caseModes, clearFormatting, fonts, indent, sizes, stepSize, styleCards, applyStyle } from './formatting'
import { canSort } from './formatting'
import { dateFormats, insertBlankPage, insertDate, insertRule, insertText, symbols, insertPageBreak } from './insertables'
import { insertShape, lineKinds, shapeKinds, type LineKind, type ShapeKind } from './shapes'
import { insertImage } from './media'
import { addComment, canComment, commentAtCursor, comments, deleteComment, gotoComment } from './comments'
import { columnsAt, sectionAt, setColumnRule, setColumns } from './columns'
import {
  autoFit,
  borderKinds,
  canSortTable,
  canSplitTable,
  equalColumns,
  equalRows,
  formulas,
  insertFormula,
  selectInTable,
  separators,
  setBorders,
  setCells,
  setTableAttrs,
  setTableStyle,
  sortTable,
  splitTable,
  tableInfo,
  tableOptions,
  tableStyles,
  tableToText,
  verticalAligns,
  type BorderKind,
  type Formula,
  type Separator,
  type TableOption,
  type TableStyle,
  type VerticalAlign
} from './tables'
import { footnotes, gotoFootnote, insertFootnote } from './footnotes'
import { hasToc, insertToc, removeToc } from './toc'
import { borderWidths, deleteImage, layouts, replaceImage, resetImageSize, resizeImage, selectedImage, updateImage, type BorderWidth, type ImageLayout, compressImage, editImage, pictureStyles, resetImage, type PictureStyle } from './image'
import { flip, turn } from './imageEdit'
import { geometry, marginSets, paperSizes, type MarginSet, type PaperSize } from './pageSettings'
import type { Theme } from './theme'
import { getSettings, showSettings } from './settings'
import { english } from './translate'
import type { DocumentActions } from './useDocument'
import type { Mode } from './ViewRibbon'

export type Command = {
  id: string
  label: string
  group: string
  /** Zusätzliche Suchwörter */
  keywords?: string
  shortcut?: string
  /** Befehle, die gerade nicht passen (zum Beispiel Tabellenbefehle außerhalb einer Tabelle), erscheinen nicht */
  enabled?: () => boolean
  run: () => void
}

export type CommandContext = {
  editor: Editor
  file: DocumentActions
  onNew: () => void
  onOpen: () => void
  onPrint: () => void
  onPdf: () => void
  setTab: (tab: string) => void
  openPanel: (panel: 'search' | 'link' | 'style' | 'count' | 'bookmark' | 'crossref') => void
  refreshToc: () => void
  openFootnote: (id: string) => void
  commentsOpen: boolean
  setComments: (open: boolean, focusId?: string | null) => void
  speech: { state: string; start: () => void; stop: () => void; togglePause: () => void }
  spellcheck: boolean
  setSpellcheck: (on: boolean) => void
  customStyles: CustomStyle[]
  editPart: (part: 'header' | 'footer') => void
  zoom: { set: (zoom: number) => void; fit: (kind: 'width' | 'page') => void }
  mode: Mode
  setMode: (mode: Mode) => void
  ruler: boolean
  setRuler: (on: boolean) => void
  grid: boolean
  setGrid: (on: boolean) => void
  tableGrid: boolean
  setTableGrid: (on: boolean) => void
  openCrop: () => void
  nav: boolean
  setNav: (on: boolean) => void
  theme: Theme
  setTheme: (theme: Theme) => void
  showMarks: boolean
  setShowMarks: (on: boolean) => void
}

/** Alle Befehle, die sich über die Suche in der Titelleiste ausführen lassen */
export function buildCommands(c: CommandContext): Command[] {
  const { editor, file } = c
  const chain = () => editor.chain().focus()
  const list: Command[] = []
  const add = (group: string, label: string, run: () => void, extra: Partial<Command> = {}) =>
    list.push({ id: `${group}:${label}`, group, label, run, ...extra })
  // Umschalter ändern ihren Namen (ein-/ausschalten), behalten aber ihre Kennung für den Verlauf
  const toggle = (id: string, label: string, run: () => void, extra: Partial<Command> = {}) => add(id.split(':')[0], label, run, { ...extra, id })
  const inTable = () => editor.isActive('table')

  // Datei
  add('Datei', 'Neues Dokument', c.onNew, { shortcut: 'Strg+N', keywords: 'neu anlegen leer' })
  add('Datei', 'Dokument öffnen…', c.onOpen, { shortcut: 'Strg+O', keywords: 'laden datei' })
  add('Datei', 'Speichern', () => void file.saveDocument(), { shortcut: 'Strg+S', keywords: 'sichern' })
  add('Datei', 'Speichern unter…', () => void file.saveDocument(true), { shortcut: 'F12', keywords: 'kopie' })
  add('Datei', 'Drucken…', c.onPrint, { shortcut: 'Strg+P', keywords: 'drucker papier' })
  add('Datei', 'Als PDF speichern…', c.onPdf, { keywords: 'exportieren pdf' })
  add('Datei', 'Einstellungen', () => showSettings(), { keywords: 'sprache farben design aussehen optionen settings' })
  toggle('Datei:autosave', file.autoSave ? 'Automatisch speichern ausschalten' : 'Automatisch speichern einschalten', () => file.setAutoSave(!file.autoSave), { keywords: 'autosave' })

  // Bearbeiten
  add('Bearbeiten', 'Rückgängig', () => chain().undo().run(), { shortcut: 'Strg+Z', keywords: 'zurück' })
  add('Bearbeiten', 'Wiederholen', () => chain().redo().run(), { shortcut: 'Strg+Y' })
  add('Bearbeiten', 'Alles auswählen', () => chain().selectAll().run(), { shortcut: 'Strg+A', keywords: 'markieren' })
  add('Bearbeiten', 'Ausschneiden', () => (editor.view.focus(), void window.api.edit('cut')), { shortcut: 'Strg+X' })
  add('Bearbeiten', 'Kopieren', () => (editor.view.focus(), void window.api.edit('copy')), { shortcut: 'Strg+C' })
  add('Bearbeiten', 'Einfügen', () => (editor.view.focus(), void window.api.edit('paste')), { shortcut: 'Strg+V' })
  add('Bearbeiten', 'Nur Text einfügen', () => (editor.view.focus(), void window.api.edit('pasteText')), { keywords: 'ohne formatierung' })
  add('Bearbeiten', 'Suchen und Ersetzen', () => c.openPanel('search'), { shortcut: 'Strg+F', keywords: 'finden' })

  // Zeichen
  add('Start', 'Fett', () => chain().toggleBold().run(), { shortcut: 'Strg+B' })
  add('Start', 'Kursiv', () => chain().toggleItalic().run(), { shortcut: 'Strg+I' })
  add('Start', 'Unterstrichen', () => chain().toggleUnderline().run(), { shortcut: 'Strg+U' })
  add('Start', 'Durchgestrichen', () => chain().toggleStrike().run(), { shortcut: 'Strg+Umschalt+S' })
  add('Start', 'Hochgestellt', () => chain().unsetSubscript().toggleSuperscript().run(), { keywords: 'exponent' })
  add('Start', 'Tiefgestellt', () => chain().unsetSuperscript().toggleSubscript().run(), { keywords: 'index' })
  add('Start', 'Markieren', () => chain().toggleHighlight().run(), { keywords: 'textmarker hervorheben gelb' })
  add('Start', 'Markierung entfernen', () => chain().unsetHighlight().run())
  add('Start', 'Textfarbe zurücksetzen', () => chain().unsetColor().run(), { keywords: 'schwarz automatisch' })
  add('Start', 'Formatierung löschen', () => clearFormatting(editor), { keywords: 'zurücksetzen standard' })
  add('Start', 'Schrift vergrößern', () => stepSize(editor, 1))
  add('Start', 'Schrift verkleinern', () => stepSize(editor, -1))
  for (const item of caseModes) add('Start', `Groß-/Kleinschreibung: ${item.label}`, () => changeCase(editor, item.mode), { keywords: 'versalien' })
  for (const font of fonts) add('Start', `Schriftart ${font}`, () => chain().setFontFamily(font).run(), { keywords: 'font' })
  for (const size of sizes) add('Start', `Schriftgröße ${size}`, () => chain().setFontSize(`${size}pt`).run(), { keywords: 'punkt' })

  // Absatz
  add('Start', 'Aufzählung', () => chain().toggleBulletList().run(), { keywords: 'liste punkte' })
  add('Start', 'Nummerierung', () => chain().toggleOrderedList().run(), { keywords: 'liste zahlen' })
  add('Start', 'Linksbündig', () => chain().setTextAlign('left').run(), { shortcut: 'Strg+Umschalt+L', keywords: 'ausrichten' })
  add('Start', 'Zentriert', () => chain().setTextAlign('center').run(), { shortcut: 'Strg+Umschalt+E', keywords: 'mitte ausrichten' })
  add('Start', 'Rechtsbündig', () => chain().setTextAlign('right').run(), { shortcut: 'Strg+Umschalt+R', keywords: 'ausrichten' })
  add('Start', 'Blocksatz', () => chain().setTextAlign('justify').run(), { shortcut: 'Strg+Umschalt+J', keywords: 'ausrichten' })
  add('Start', 'Einzug vergrößern', () => indent(editor, 1), { keywords: 'einrücken' })
  add('Start', 'Einzug verkleinern', () => indent(editor, -1), { keywords: 'ausrücken' })
  for (const value of [1, 1.15, 1.5, 2, 2.5, 3]) {
    add('Start', `Zeilenabstand ${String(value).replace('.', ',')}`, () => chain().setBlockFormat({ lineHeight: value }).run(), { keywords: 'absatz' })
  }
  add('Start', 'Zeilenabstand zurücksetzen', () => chain().setBlockFormat({ lineHeight: null }).run())
  add('Start', 'Abstand vor dem Absatz hinzufügen', () => chain().setBlockFormat({ spaceBefore: 12 }).run())
  add('Start', 'Abstand nach dem Absatz entfernen', () => chain().setBlockFormat({ spaceAfter: 0 }).run())
  toggle('Start:marks', c.showMarks ? 'Absatzmarken ausblenden' : 'Absatzmarken anzeigen', () => c.setShowMarks(!c.showMarks), { keywords: 'formatierungszeichen' })
  for (const style of c.customStyles) add('Start', `Eigene Formatvorlage ${style.name}`, () => applyCustomStyle(editor, style), { keywords: 'stil' })
  add('Start', 'Auswahl als neue Formatvorlage speichern…', () => c.openPanel('style'), { keywords: 'eigene stil erstellen' })
  for (const item of bulletStyles) add('Start', `Aufzählungszeichen ${item.label.slice(2)}`, () => applyListStyle(editor, 'bullet', item.id), { keywords: 'liste punkt' })
  for (const item of orderedStyles) add('Start', `Nummerierung ${item.label}`, () => applyListStyle(editor, 'ordered', item.id), { keywords: 'liste zahlen buchstaben römisch' })
  add('Start', 'Aufsteigend sortieren (A bis Z)', () => chain().sortBlocks(false).run(), { keywords: 'alphabet ordnen', enabled: () => canSort(editor) })
  add('Start', 'Absteigend sortieren (Z bis A)', () => chain().sortBlocks(true).run(), { keywords: 'alphabet ordnen', enabled: () => canSort(editor) })
  for (const [label, color] of [['Rosa', '#ffe5f6'], ['Gelb', '#fff2cc'], ['Grün', '#e2f4d8'], ['Blau', '#dbe9ff'], ['Grau', '#e7e6e6']]) {
    add('Start', `Absatz schattieren: ${label}`, () => chain().setBlockFormat({ shading: color }).run(), { keywords: 'hintergrund farbe' })
  }
  add('Start', 'Schattierung entfernen', () => chain().setBlockFormat({ shading: null }).run(), { keywords: 'hintergrund' })
  for (const [label, value] of [['Alle Rahmenlinien', 'box'], ['Oberer Rahmen', 'top'], ['Unterer Rahmen', 'bottom'], ['Linker Rahmen', 'left'], ['Rechter Rahmen', 'right']] as const) {
    add('Start', label, () => chain().setBlockFormat({ border: value }).run(), { keywords: 'absatz linie umrandung' })
  }
  add('Start', 'Rahmen entfernen', () => chain().setBlockFormat({ border: null }).run(), { keywords: 'absatz linie umrandung kein' })
  for (const card of styleCards) add('Start', `Formatvorlage ${card.name}`, () => applyStyle(editor, card), { keywords: 'stil' })

  // Einfügen
  add('Einfügen', 'Bild einfügen…', () => void insertImage(editor), { keywords: 'foto grafik' })
  for (const [rows, cols] of [[2, 2], [3, 3], [4, 4], [5, 3]]) {
    add('Einfügen', `Tabelle ${cols} × ${rows} einfügen`, () => chain().insertTable({ rows, cols, withHeaderRow: false }).run(), { keywords: `${cols}x${rows} spalten zeilen` })
  }
  add('Einfügen', 'Textfeld', () => insertShape(editor, 'textbox'), { keywords: 'form kasten rahmen' })
  for (const [kind, name] of Object.entries({ ...shapeKinds, ...lineKinds })) {
    if (kind !== 'textbox') add('Einfügen', `Form: ${name}`, () => insertShape(editor, kind as ShapeKind | LineKind), { keywords: 'formen zeichnen' })
  }
  add('Einfügen', 'Textmarke…', () => c.openPanel('bookmark'), { keywords: 'lesezeichen anker' })
  add('Referenzen', 'Querverweis…', () => c.openPanel('crossref'), { keywords: 'verweis siehe seite' })
  add('Referenzen', 'Felder aktualisieren', c.refreshToc, { shortcut: 'F9', keywords: 'querverweise verzeichnis seitenzahlen' })
  add('Einfügen', 'Link einfügen', () => c.openPanel('link'), { shortcut: 'Strg+K', keywords: 'hyperlink verknüpfung adresse' })
  add('Einfügen', 'Link entfernen', () => chain().extendMarkRange('link').unsetLink().run(), { enabled: () => editor.isActive('link') })
  for (const format of dateFormats) {
    add('Einfügen', `Datum einfügen: ${format.format(new Date())}`, () => insertDate(editor, format), { id: `Einfügen:datum-${format.id}`, keywords: 'uhrzeit heute zeit' })
  }
  for (const symbol of ['€', '©', '®', '™', '°', '±', '×', '÷', '→', '←', '✓', '§', '•', '…', '–', '—']) {
    add('Einfügen', `Symbol einfügen: ${symbol}`, () => insertText(editor, symbol), { keywords: 'sonderzeichen' })
  }
  add('Einfügen', 'Trennlinie', () => insertRule(editor), { keywords: 'horizontale linie strich' })
  add('Einfügen', 'Leere Seite', () => insertBlankPage(editor), { keywords: 'seite neu' })
  add('Einfügen', 'Seitenumbruch', () => insertPageBreak(editor), { shortcut: 'Strg+Enter', keywords: 'neue seite' })
  add('Einfügen', 'Kopfzeile bearbeiten', () => c.editPart('header'), { keywords: 'seitenkopf' })
  add('Einfügen', 'Fußzeile und Seitenzahlen bearbeiten', () => c.editPart('footer'), { keywords: 'seitenfuß seitenzahl nummer' })

  // Referenzen und Überprüfen
  for (const levels of [3, 2, 1] as const) {
    add('Referenzen', `Inhaltsverzeichnis einfügen (${levels} ${levels === 1 ? 'Ebene' : 'Ebenen'})`, () => (insertToc(editor, levels), c.refreshToc()), { keywords: 'verzeichnis überschriften' })
  }
  add('Referenzen', 'Inhaltsverzeichnis aktualisieren', c.refreshToc, { keywords: 'verzeichnis seitenzahlen', enabled: () => hasToc(editor) })
  add('Referenzen', 'Inhaltsverzeichnis entfernen', () => removeToc(editor), { enabled: () => hasToc(editor) })
  // Bildformat: nur, wenn ein Bild ausgewählt ist
  const onImage = () => selectedImage(editor.state) !== null
  const image = () => selectedImage(editor.state)?.attrs
  add('Bild', 'Bild: Originalgröße', () => resetImageSize(editor), { enabled: onImage, keywords: 'bildgröße zurücksetzen' })
  add('Bild', 'Bild: An Textbreite anpassen', () => resizeImage(editor, { width: geometry(file.page).width - 2 * geometry(file.page).side }), { enabled: onImage, keywords: 'bildgröße breite' })
  for (const key of Object.keys(layouts) as ImageLayout[]) {
    add('Bild', `Bild: ${layouts[key]}`, () => updateImage(editor, { layout: key }), { enabled: onImage, keywords: 'position textumbruch anordnung umfließen' })
  }
  for (const key of Object.keys(borderWidths) as BorderWidth[]) {
    add('Bild', `Bild: ${borderWidths[key]}`, () => updateImage(editor, { border: key }), { enabled: onImage, keywords: 'bildrahmen umrandung' })
  }
  toggle('Bild:abgerundet', image()?.rounded ? 'Bild: Abgerundete Ecken ausschalten' : 'Bild: Abgerundete Ecken einschalten', () => updateImage(editor, { rounded: !image()?.rounded }), { enabled: onImage })
  toggle('Bild:schatten', image()?.shadow ? 'Bild: Schatten ausschalten' : 'Bild: Schatten einschalten', () => updateImage(editor, { shadow: !image()?.shadow }), { enabled: onImage })
  toggle('Bild:graustufen', image()?.gray ? 'Bild: Graustufen ausschalten' : 'Bild: Graustufen einschalten', () => updateImage(editor, { gray: !image()?.gray, look: image()?.look ? { ...image()!.look! } : null }), { enabled: onImage, keywords: 'schwarzweiß' })
  add('Bild', 'Bild zuschneiden…', c.openCrop, { enabled: onImage, keywords: 'ausschnitt' })
  add('Bild', 'Bild: Nach rechts drehen', () => void editImage(editor, (e) => turn(e, true)), { enabled: onImage, keywords: 'drehen rotieren 90' })
  add('Bild', 'Bild: Nach links drehen', () => void editImage(editor, (e) => turn(e, false)), { enabled: onImage, keywords: 'drehen rotieren 90' })
  add('Bild', 'Bild: Waagerecht spiegeln', () => void editImage(editor, (e) => flip(e, true)), { enabled: onImage })
  add('Bild', 'Bild: Senkrecht spiegeln', () => void editImage(editor, (e) => flip(e, false)), { enabled: onImage })
  add('Bild', 'Bild: Hintergrund entfernen', () => void editImage(editor, (e) => ({ ...e, cutout: 70 })), { enabled: onImage, keywords: 'freistellen' })
  for (const key of Object.keys(pictureStyles) as PictureStyle[]) {
    add('Bild', `Bildvorlage: ${pictureStyles[key].label}`, () => updateImage(editor, pictureStyles[key].attrs), { enabled: onImage, keywords: 'bildformatvorlage rahmen effekt' })
  }
  add('Bild', 'Bild komprimieren', () => void compressImage(editor), { enabled: onImage, keywords: 'datei verkleinern' })
  add('Bild', 'Bild zurücksetzen', () => resetImage(editor), { enabled: onImage, keywords: 'original korrekturen' })
  add('Bild', 'Bild ersetzen…', () => void replaceImage(editor), { enabled: onImage, keywords: 'austauschen' })
  add('Bild', 'Bild löschen', () => deleteImage(editor), { enabled: onImage, keywords: 'entfernen' })

  // Fußnoten und Kommentare
  add('Referenzen', 'Fußnote einfügen', () => {
    const id = insertFootnote(editor)
    if (id) c.openFootnote(id)
  }, { shortcut: 'Strg+Alt+F', keywords: 'anmerkung quellenangabe' })
  add('Referenzen', 'Nächste Fußnote', () => gotoFootnote(editor, 1), { enabled: () => footnotes(editor).length > 0 })
  add('Referenzen', 'Vorherige Fußnote', () => gotoFootnote(editor, -1), { enabled: () => footnotes(editor).length > 0 })
  add('Überprüfen', 'Neuer Kommentar', () => c.setComments(true, addComment(editor)), { keywords: 'anmerkung notiz kommentieren', enabled: () => canComment(editor) })
  add('Überprüfen', 'Nächster Kommentar', () => (gotoComment(editor, 1), c.setComments(true)), { enabled: () => comments(editor).length > 0 })
  add('Überprüfen', 'Vorheriger Kommentar', () => (gotoComment(editor, -1), c.setComments(true)), { enabled: () => comments(editor).length > 0 })
  add('Überprüfen', 'Kommentar löschen', () => { const id = commentAtCursor(editor); if (id) deleteComment(editor, id) }, { enabled: () => commentAtCursor(editor) !== null })
  toggle('Überprüfen:kommentare', c.commentsOpen ? 'Kommentare ausblenden' : 'Kommentare anzeigen', () => c.setComments(!c.commentsOpen), { keywords: 'anmerkungen seitenleiste' })
  add('Überprüfen', 'Wörter zählen', () => c.openPanel('count'), { keywords: 'zeichen absätze statistik' })
  add('Überprüfen', 'Laut vorlesen', c.speech.start, { keywords: 'sprachausgabe sprechen' })
  add('Überprüfen', 'Vorlesen beenden', c.speech.stop, { enabled: () => c.speech.state !== 'idle' })
  add('Überprüfen', c.speech.state === 'paused' ? 'Vorlesen fortsetzen' : 'Vorlesen anhalten', c.speech.togglePause, { id: 'Überprüfen:pause', enabled: () => c.speech.state !== 'idle' })
  toggle('Überprüfen:rechtschreibung', c.spellcheck ? 'Rechtschreibprüfung ausschalten' : 'Rechtschreibprüfung einschalten', () => c.setSpellcheck(!c.spellcheck), { keywords: 'rechtschreibung korrektur' })

  // Tabelle (nur in einer Tabelle)
  const tableOnly = { enabled: inTable, keywords: 'tabelle' }
  add('Tabelle', 'Zeile darüber einfügen', () => chain().addRowBefore().run(), tableOnly)
  add('Tabelle', 'Zeile darunter einfügen', () => chain().addRowAfter().run(), tableOnly)
  add('Tabelle', 'Spalte links einfügen', () => chain().addColumnBefore().run(), tableOnly)
  add('Tabelle', 'Spalte rechts einfügen', () => chain().addColumnAfter().run(), tableOnly)
  add('Tabelle', 'Zeile löschen', () => chain().deleteRow().run(), tableOnly)
  add('Tabelle', 'Spalte löschen', () => chain().deleteColumn().run(), tableOnly)
  add('Tabelle', 'Tabelle löschen', () => chain().deleteTable().run(), tableOnly)
  add('Tabelle', 'Kopfzeile ein-/ausschalten', () => chain().toggleHeaderRow().run(), { ...tableOnly, keywords: 'tabelle überschrift' })
  add('Tabelle', 'Erste Spalte ein-/ausschalten', () => chain().toggleHeaderColumn().run(), tableOnly)
  for (const key of Object.keys(tableStyles) as TableStyle[]) {
    add('Tabelle', `Tabellenstil: ${tableStyles[key]}`, () => setTableStyle(editor, key), { ...tableOnly, keywords: 'tabellenentwurf vorlage design', enabled: () => inTable() && tableInfo(editor.state)?.style !== key })
  }
  for (const key of Object.keys(verticalAligns) as VerticalAlign[]) {
    add('Tabelle', `Zelleninhalt ${verticalAligns[key].toLowerCase()} ausrichten`, () => setCells(editor, { valign: key }), { ...tableOnly, keywords: 'senkrecht vertikal' })
  }
  add('Tabelle', 'Zellen einfärben (Füllung entfernen)', () => setCells(editor, { shading: null }), { ...tableOnly, keywords: 'schattierung hintergrund' })
  add('Tabelle', 'Tabelle aufsteigend sortieren', () => sortTable(editor, false), { ...tableOnly, keywords: 'sortieren a z spalte', enabled: () => canSortTable(editor.state) })
  add('Tabelle', 'Tabelle absteigend sortieren', () => sortTable(editor, true), { ...tableOnly, keywords: 'sortieren z a spalte', enabled: () => canSortTable(editor.state) })
  add('Tabelle', 'Spalten gleich breit machen', () => equalColumns(editor), { ...tableOnly, keywords: 'spaltenbreite' })
  for (const key of Object.keys(tableOptions) as TableOption[]) {
    add('Tabelle', `${tableOptions[key]} ein-/ausschalten`, () => setTableAttrs(editor, { [key]: !tableInfo(editor.state)?.attrs[key] }), tableOnly)
  }
  for (const key of Object.keys(borderKinds) as BorderKind[]) {
    add('Tabelle', borderKinds[key], () => setBorders(editor, key, editor.storage.tableFormat.pen), { ...tableOnly, keywords: 'tabelle rahmen linien' })
  }
  for (const key of Object.keys(formulas) as Formula[]) {
    add('Tabelle', `Formel: ${formulas[key]}`, () => void insertFormula(editor, key), { ...tableOnly, keywords: 'rechnen tabelle' })
  }
  for (const key of Object.keys(separators) as Separator[]) {
    add('Tabelle', `Tabelle in Text umwandeln (${separators[key][0]})`, () => tableToText(editor, key), { ...tableOnly, keywords: 'konvertieren' })
  }
  add('Tabelle', 'Tabelle teilen', () => splitTable(editor), { ...tableOnly, enabled: () => canSplitTable(editor.state) })
  add('Tabelle', 'Zeile auswählen', () => selectInTable(editor, 'row'), tableOnly)
  add('Tabelle', 'Spalte auswählen', () => selectInTable(editor, 'column'), tableOnly)
  add('Tabelle', 'Tabelle auswählen', () => selectInTable(editor, 'table'), tableOnly)
  add('Tabelle', 'Zeilen gleichmäßig verteilen', () => equalRows(editor), { ...tableOnly, keywords: 'zeilenhöhe' })
  add('Tabelle', 'Spalten an Inhalt anpassen', () => autoFit(editor, 'content'), { ...tableOnly, keywords: 'autoanpassen' })
  add('Tabelle', 'Zellen verbinden', () => chain().mergeCells().run(), { ...tableOnly, enabled: () => editor.can().mergeCells() })
  add('Tabelle', 'Zelle teilen', () => chain().splitCell().run(), { ...tableOnly, enabled: () => editor.can().splitCell() })

  // Layout
  add('Layout', 'Hochformat', () => file.setPage({ ...file.page, landscape: false }), { keywords: 'seite ausrichtung' })
  add('Layout', 'Querformat', () => file.setPage({ ...file.page, landscape: true }), { keywords: 'seite ausrichtung breit' })
  for (const key of Object.keys(paperSizes) as PaperSize[]) {
    add('Layout', `Papierformat ${paperSizes[key].name}`, () => file.setPage({ ...file.page, size: key }), { keywords: 'seite größe format' })
  }
  for (const key of Object.keys(marginSets) as MarginSet[]) {
    add('Layout', `Seitenränder ${marginSets[key].name}`, () => file.setPage({ ...file.page, margins: key }), { keywords: 'rand abstand seite' })
  }

  for (const [n, name] of [[1, 'Eine Spalte'], [2, 'Zwei Spalten'], [3, 'Drei Spalten']] as const) {
    add('Layout', name, () => setColumns(editor, n), { keywords: 'spalten textspalten zeitung' + (n === 1 ? ' aufheben' : ''), enabled: () => n !== 1 || columnsAt(editor.state) > 1 })
  }
  add('Layout', 'Zeilennummern: Fortlaufend', () => file.setPage({ ...file.page, lineNumbers: 'continuous' }), { keywords: 'zeilen zählen' })
  add('Layout', 'Zeilennummern: Auf jeder Seite neu', () => file.setPage({ ...file.page, lineNumbers: 'page' }), { keywords: 'zeilen zählen' })
  add('Layout', 'Zeilennummern entfernen', () => file.setPage({ ...file.page, lineNumbers: 'none' }), { enabled: () => file.page.lineNumbers !== 'none' })
  add('Layout', 'Silbentrennung ein-/ausschalten', () => file.setPage({ ...file.page, hyphenate: !file.page.hyphenate }), { keywords: 'trennen worttrennung' })
  add('Layout', 'Abschnittsumbruch einfügen', () => insertPageBreak(editor, false, true), { keywords: 'abschnitt kopfzeile fußzeile umbruch' })
  add('Layout', 'Spaltenumbruch einfügen', () => insertPageBreak(editor, true), { keywords: 'umbruch' })
  add('Layout', 'Linie zwischen den Spalten umschalten', () => setColumnRule(editor, !sectionAt(editor.state)?.node.attrs.rule), { enabled: () => columnsAt(editor.state) > 1 })
  add('Entwurf', 'Wasserzeichen entfernen', () => file.setPage({ ...file.page, watermark: '' }), { enabled: () => file.page.watermark !== '' })
  for (const name of ['VERTRAULICH', 'ENTWURF', 'KOPIE', 'DRINGEND', 'MUSTER']) {
    add('Entwurf', `Wasserzeichen ${name}`, () => file.setPage({ ...file.page, watermark: name }), { keywords: 'hintergrund stempel' })
  }
  add('Entwurf', 'Seitenfarbe entfernen', () => file.setPage({ ...file.page, pageColor: '' }), { enabled: () => file.page.pageColor !== '' })

  // Ansicht
  for (const value of [50, 75, 100, 125, 150, 200]) add('Ansicht', `Zoom ${value} %`, () => c.zoom.set(value), { keywords: 'vergrößern verkleinern' })
  add('Ansicht', 'Zoom: Seitenbreite', () => c.zoom.fit('width'))
  add('Ansicht', 'Zoom: Eine ganze Seite', () => c.zoom.fit('page'))
  toggle('Ansicht:theme', c.theme === 'dark' ? 'Hellmodus einschalten' : 'Dunkelmodus einschalten', () => c.setTheme(c.theme === 'dark' ? 'light' : 'dark'), { keywords: 'dunkel hell design farbe nacht' })
  toggle('Ansicht:ruler', c.ruler ? 'Lineal ausblenden' : 'Lineal einblenden', () => c.setRuler(!c.ruler))
  toggle('Ansicht:grid', c.grid ? 'Gitternetzlinien ausblenden' : 'Gitternetzlinien einblenden', () => c.setGrid(!c.grid), { keywords: 'raster' })
  toggle('Ansicht:tableGrid', c.tableGrid ? 'Tabellen-Gitternetzlinien ausblenden' : 'Tabellen-Gitternetzlinien anzeigen', () => c.setTableGrid(!c.tableGrid), { keywords: 'tabelle raster' })
  toggle('Ansicht:nav', c.nav ? 'Navigationsbereich schließen' : 'Navigationsbereich öffnen', () => c.setNav(!c.nav), { keywords: 'überschriften gliederung' })
  add('Ansicht', 'Lesemodus', () => c.setMode('read'), { keywords: 'lesen' })
  add('Ansicht', 'Fokus', () => c.setMode('focus'), { keywords: 'vollbild ablenkungsfrei' })
  add('Ansicht', 'Drucklayout', () => c.setMode('edit'), { keywords: 'bearbeiten normal' })

  for (const tab of ['Datei', 'Start', 'Einfügen', 'Layout', 'Referenzen', 'Überprüfen', 'Ansicht']) {
    add('Reiter', `Reiter „${tab}“ öffnen`, () => c.setTab(tab), { keywords: 'menüband wechseln' })
  }

  return list.filter((command) => command.enabled?.() !== false)
}

// ---- Suche

// ä/ö/ü und ae/oe/ue sollen sich gegenseitig finden: Jeder Text wird in zwei Schreibweisen verglichen
const spelledOut = (text: string) =>
  text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
const stripped = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** Findet Befehle, die alle Suchwörter enthalten. Treffer am Anfang eines Wortes kommen zuerst. */
export function searchCommands(commands: Command[], query: string, limit = 8): Command[] {
  const tokens = query.trim().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return []

  const scored: { command: Command; score: number; order: number }[] = []
  commands.forEach((command, order) => {
    // Bei englischer Oberfläche findet man Befehle auch unter ihrem englischen Namen
    const translated = getSettings().language === 'en' ? english(command.label) : command.label
    const text = `${command.label} ${translated} ${command.group} ${command.keywords ?? ''}`
    const a = ` ${spelledOut(text)}`
    const b = ` ${stripped(text)}`
    const label = ` ${spelledOut(translated)} ${spelledOut(command.label)}`
    let score = 0
    for (const token of tokens) {
      const ta = spelledOut(token)
      const tb = stripped(token)
      if (!a.includes(ta) && !b.includes(tb)) return
      if (label.includes(` ${ta}`)) score += 3
      else if (a.includes(` ${ta}`) || b.includes(` ${tb}`)) score += 2
      else score += 1
    }
    if (spelledOut(translated).startsWith(spelledOut(tokens[0]))) score += 2
    scored.push({ command, score, order })
  })

  return scored.sort((x, y) => y.score - x.score || x.order - y.order).slice(0, limit).map((entry) => entry.command)
}
