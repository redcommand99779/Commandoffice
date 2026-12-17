import { ArrowLeft20Regular, ArrowRedo20Regular, ArrowUndo20Regular, Save20Regular, Settings20Regular } from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import CommandSearch from './CommandSearch'
import CommentsPane from './CommentsPane'
import FootnotePanel from './FootnotePanel'
import { buildCommands } from './commands'
import ContextMenu from './ContextMenu'
import FileView, { type FilePage } from './FileView'
import ImageRibbon from './ImageRibbon'
import ImageFilters from './ImageFilters'
import { setHyphenation } from './hyphenation'
import CropDialog from './CropDialog'
import TableDesignRibbon from './TableDesignRibbon'
import TableLayoutRibbon from './TableLayoutRibbon'
import InsertRibbon from './InsertRibbon'
import LayoutRibbon from './LayoutRibbon'
import { BookmarkPanel, CrossRefPanel } from './RefPanel'
import { updateCrossRefs } from './crossrefs'
import ShapeRibbon from './ShapeRibbon'
import { currentShape } from './shapes'
import LinkPanel from './LinkPanel'
import Logo from './Logo'
import NavPane from './NavPane'
import PagePanel from './PagePanel'
import { useCustomStyles } from './customStyles'
import { geometry, printCss } from './pageSettings'
import { sectionTexts, type SectionText } from './sections'
import { selectedImage } from './image'
import Ribbon from './Ribbon'
import Ruler from './Ruler'
import SearchPanel from './SearchPanel'
import Sheet, { type PartName } from './Sheet'
import StatusBar from './StatusBar'
import StylePanel from './StylePanel'
import { useTheme } from './theme'
import { getSettings, ribbonTabs, showSettings, updateSettings, useSettings } from './settings'
import { Button } from './ui'
import { fileName, type DocumentActions } from './useDocument'
import ReferencesRibbon from './ReferencesRibbon'
import ReviewRibbon from './ReviewRibbon'
import DesignRibbon from './DesignRibbon'
import DrawRibbon from './DrawRibbon'
import MailRibbon from './MailRibbon'
import DevRibbon from './DevRibbon'
import HelpRibbon from './HelpRibbon'
import { lockOf } from './controls'
import type { Markup } from './ReviewExtras'
import type { ViewKind } from './ViewExtras'
import TabActions from './TabActions'
import { standardPens } from './ink'
import type { InkState } from './InkLayer'
import { updateToc } from './toc'
import { updateRefs } from './refs'
import { addComment } from './comments'
import { useSpeech } from './useSpeech'
import WordCountPanel from './WordCountPanel'
import ViewRibbon, { type Mode } from './ViewRibbon'
import { clampZoom } from './zoom'

// Erscheinen nur, solange ein Bild ausgewählt ist oder die Schreibmarke in einer Tabelle steht
const imageTab = 'Bildformat'
const shapeTab = 'Formformat'
const designTab = 'Tabellenentwurf'
const layoutTab = 'Tabellenlayout'
const tableTabs = [designTab, layoutTab]

type Props = {
  editor: Editor
  file: DocumentActions
  hidden: boolean
  onBack: () => void
  onNew: () => void
  onOpen: (path?: string) => void
}

export default function WordView({ editor, file, hidden, onBack, onNew, onOpen }: Props) {
  const [tab, setTabOnly] = useState('Start')
  // „Datei“ ist kein Menüband, sondern eine eigene Seite über dem Dokument
  const [filePage, setFilePage] = useState<FilePage | null>(null)
  const setTab = (name: string) => (name === 'Datei' ? setFilePage('info') : setTabOnly(name))
  const [panel, setPanel] = useState<'search' | 'link' | 'page' | 'style' | 'count' | 'footnote' | 'bookmark' | 'crossref' | null>(null)
  const [footnoteId, setFootnoteId] = useState('')
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [highlightFields, setHighlightFields] = useState(false)
  const [designMode, setDesignMode] = useState(false)
  // „Bearbeitung einschränken“ steht im Dokument und gilt auch nach dem Öffnen
  const lock = useEditorState({ editor, selector: ({ editor }) => lockOf(editor.state.doc.attrs.locked) })
  const [markup, setMarkup] = useState<Markup>('all')
  const [view, setView] = useState<ViewKind>('page')
  const [hideInk, setHideInk] = useState(false)
  const { spellcheck, hiddenTabs } = useSettings()
  const [ink, setInk] = useState<InkState>({ tool: 'select', pen: standardPens[0], ruler: false, shapes: false, replay: 0 })
  // Außerhalb des Reiters „Zeichnen“ gehört die Maus wieder dem Text
  useEffect(() => {
    if (tab !== 'Zeichnen') setInk((now) => (now.tool === 'select' ? now : { ...now, tool: 'select' }))
  }, [tab])
  const [commentFocus, setCommentFocus] = useState<string | null>(null)
  const setComments = (open: boolean, focusId: string | null = null) => (setCommentsOpen(open), setCommentFocus(focusId))
  const openFootnote = (id: string) => (setFootnoteId(id), setPanel('footnote'))
  const [part, setPart] = useState<PartName>('header')
  const [section, setSection] = useState(0)
  const [pages, setPages] = useState(1)
  const [showMarks, setShowMarks] = useState(() => getSettings().marks)

  // Ansicht
  const [zoom, setZoomState] = useState(() => getSettings().zoom)
  const [mode, setMode] = useState<Mode>('edit')
  const [ruler, setRuler] = useState(() => getSettings().ruler)
  const [grid, setGrid] = useState(false)
  // Hilfslinien um Zellen ohne Rahmen, wird nicht mitgedruckt
  const [tableGrid, setTableGrid] = useState(false)
  const [cropping, setCropping] = useState(false)
  const [nav, setNav] = useState(false)
  const [theme, setTheme] = useTheme()
  const workspace = useRef<HTMLDivElement>(null)
  const rulerRow = useRef<HTMLDivElement>(null)
  const lastZoom = useRef(zoom)
  const setZoom = (value: number) => setZoomState(clampZoom(value))

  // Strg+Mausrad zoomt wie in Word in 10er-Schritten
  useEffect(() => {
    const element = workspace.current!
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      setZoomState((z) => clampZoom(z + (event.deltaY < 0 ? 10 : -10)))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // Beim Zoomen bleibt die Mitte des sichtbaren Bereichs an ihrer Stelle
  useLayoutEffect(() => {
    const element = workspace.current!
    const ratio = zoom / lastZoom.current
    lastZoom.current = zoom
    if (ratio === 1) return
    element.scrollTop = (element.scrollTop + element.clientHeight / 2) * ratio - element.clientHeight / 2
    element.scrollLeft = (element.scrollLeft + element.clientWidth / 2) * ratio - element.clientWidth / 2
  }, [zoom])

  // Das Lineal läuft mit, wenn das Blatt seitlich verschoben wird
  useEffect(() => {
    const element = workspace.current!
    const onScroll = () => rulerRow.current && (rulerRow.current.scrollLeft = element.scrollLeft)
    element.addEventListener('scroll', onScroll)
    return () => element.removeEventListener('scroll', onScroll)
  }, [])

  function fit(kind: 'width' | 'page') {
    const element = workspace.current!
    const g = geometry(file.page)
    const byWidth = ((element.clientWidth - 48) / g.width) * 100
    const byHeight = ((element.clientHeight - 48) / g.height) * 100
    setZoom(Math.floor(kind === 'width' ? byWidth : Math.min(byWidth, byHeight)))
  }

  // Der Plastische Reader ist ein Lesemodus: Wer wieder bearbeitet, ist zurück im Drucklayout
  useEffect(() => {
    if (mode === 'edit') setView((now) => (now === 'reader' ? 'page' : now))
  }, [mode])

  // Lesemodus und „Bearbeitung einschränken“: Der Text lässt sich nicht ändern
  useEffect(() => {
    editor.setEditable(mode !== 'read' && lock === 'none')
  }, [editor, mode, lock])

  useEffect(() => {
    if (mode !== 'focus' || hidden) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMode('edit')
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, hidden])

  useEffect(() => {
    document.body.classList.toggle('show-marks', showMarks)
  }, [showMarks])

  const editPart = (next: PartName, inSection = 0) => {
    setPart(next)
    setSection(inSection)
    setPanel('page')
  }

  // Für den Druck: Kopf- und Fußzeilen je Abschnitt
  const sectionList = JSON.parse(useEditorState({ editor, selector: ({ editor }) => JSON.stringify(sectionTexts(file.page, editor.state.doc)) })) as SectionText[]
  const { canUndo, canRedo, imageSelected, inTable, inShape } = useEditorState({
    editor,
    selector: ({ editor }) => ({
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
      imageSelected: selectedImage(editor.state) !== null,
      inShape: currentShape(editor) !== null,
      inTable: editor.isActive('table')
    })
  })
  // Ausgeblendete Reiter erscheinen nur, wenn die Befehlssuche sie gerade geöffnet hat
  const tabs = [...ribbonTabs.filter((name) => name === tab || !hiddenTabs.includes(name)), ...(imageSelected ? [imageTab] : []), ...(inShape ? [shapeTab] : []), ...(inTable ? tableTabs : [])]
  // Ohne ausgewähltes Bild oder ohne Tabelle gibt es den jeweiligen Reiter nicht mehr
  useEffect(() => {
    if ((!imageSelected && tab === imageTab) || (!inShape && tab === shapeTab) || (!inTable && tableTabs.includes(tab))) setTabOnly('Start')
  }, [imageSelected, inShape, inTable, tab])

  const savePdf = () =>
    void window.api
      .exportPdf(fileName(file.path))
      .catch(() => window.api.showError('Die PDF-Datei konnte nicht gespeichert werden. Ist sie noch geöffnet?'))

  // Bei einem anderen Dokument beginnt die Suche von vorn
  useEffect(() => setPanel(null), [file.path])

  useEffect(() => {
    if (hidden) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey) return
      const key = event.key.toLowerCase()
      if (event.shiftKey) {
        if (key !== 'p') return
        event.preventDefault()
        searchBox.current?.focus()
        return
      }
      if (key === 'f' || key === 'h') setPanel('search')
      else if (key === 'k') setPanel('link')
      else if (key === 'p') setFilePage('print')
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hidden])

  // F9 berechnet Querverweise und Verzeichnis neu, wie in Word
  useEffect(() => {
    if (hidden) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F9') return
      event.preventDefault()
      refreshToc()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Ein Klick auf eine Fußnote im Text öffnet ihre Leiste
  useEffect(() => {
    const storage = (editor.storage as unknown as { footnote: { onEdit: ((id: string) => void) | null } }).footnote
    storage.onEdit = openFootnote
    return () => {
      storage.onEdit = null
    }
  })

  const customStyles = useCustomStyles()
  const speech = useSpeech(editor)
  const setSpellcheck = (on: boolean) => updateSettings({ spellcheck: on })
  useEffect(() => {
    editor.setOptions({ editorProps: { attributes: { spellcheck: String(spellcheck) } } })
  }, [editor, spellcheck])
  useEffect(() => setHyphenation(editor, file.page.hyphenate), [editor, file.page.hyphenate])
  // Verzeichnis und Querverweise zusammen neu berechnen (F9)
  const refreshToc = () => {
    const { pitch } = geometry(file.page)
    void updateToc(editor, pitch, zoom).then(() => (updateRefs(editor, pitch, zoom), updateCrossRefs(editor, pitch, zoom)))
  }
  const searchBox = useRef<HTMLInputElement>(null)
  const commands = buildCommands({
    editor,
    file,
    onNew,
    onOpen: () => onOpen(),
    onPrint: () => setFilePage('print'),
    onPdf: savePdf,
    setTab,
    openPanel: setPanel,
    refreshToc,
    openFootnote,
    commentsOpen,
    setComments,
    speech,
    spellcheck,
    setSpellcheck,
    customStyles,
    editPart,
    zoom: { set: setZoom, fit },
    mode,
    setMode,
    ruler,
    setRuler,
    grid,
    setGrid,
    tableGrid,
    setTableGrid,
    openCrop: () => setCropping(true),
    nav,
    setNav,
    theme,
    setTheme,
    showMarks,
    setShowMarks
  })

  const status = file.failed
    ? 'Speichern fehlgeschlagen'
    : file.dirty
      ? 'Nicht gespeichert'
      : file.path
        ? 'Gespeichert'
        : ''

  return (
    <div className="word" hidden={hidden} data-mode={mode}>
      <header className="titlebar">
        <button className="back" onClick={onBack}>
          <ArrowLeft20Regular /> Startseite
        </button>
        <div className="quick">
          <Button title="Speichern (Strg+S)" icon={<Save20Regular />} onClick={() => void file.saveDocument()} />
          <Button title="Rückgängig (Strg+Z)" icon={<ArrowUndo20Regular />} disabled={!canUndo} onClick={() => editor.chain().focus().undo().run()} />
          <Button title="Wiederholen (Strg+Y)" icon={<ArrowRedo20Regular />} disabled={!canRedo} onClick={() => editor.chain().focus().redo().run()} />
        </div>
        <Logo program="script" size={24} />
        <span className="doc-title" title={file.path ?? undefined} data-keep={file.path ? true : undefined}>
          {fileName(file.path)} – Commandoffice Script
        </span>
        <CommandSearch commands={commands} inputRef={searchBox} onDone={() => editor.commands.focus()} />
        <span className="status">{status}</span>
        <label className="autosave" title="Speichert Änderungen von selbst, sobald das Dokument eine Datei hat">
          Automatisch speichern
          <input type="checkbox" role="switch" checked={file.autoSave} onChange={(e) => file.setAutoSave(e.target.checked)} />
        </label>
        <div className="quick">
          <Button title="Einstellungen" icon={<Settings20Regular />} onClick={() => showSettings()} />
        </div>
      </header>

      <div className="tabbar">
      <nav className="tabs">
        {tabs.map((name) => (
          <button
            key={name}
            className={`${name === tab ? 'tab active' : 'tab'}${name === imageTab || name === shapeTab || tableTabs.includes(name) ? ' contextual' : ''}`}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
        <TabActions editor={editor} commentsOpen={commentsOpen} onComments={(open) => setComments(open)} mode={mode} onMode={setMode} onPdf={savePdf} onPrint={() => setFilePage('print')} />
      </div>

      <div
        className="ribbon-host"
        onWheel={(event) => {
          const target = event.target as HTMLElement
          const ribbon = target.closest('.ribbon')
          if (ribbon && !event.ctrlKey && !target.closest('.menu, .mail-dialog')) ribbon.scrollLeft += event.deltaY
        }}
      >
      {tab === designTab && inTable ? (
        <TableDesignRibbon editor={editor} />
      ) : tab === layoutTab && inTable ? (
        <TableLayoutRibbon editor={editor} gridlines={tableGrid} onGridlines={setTableGrid} />
      ) : tab === shapeTab && inShape ? (
        <ShapeRibbon editor={editor} />
      ) : tab === imageTab && imageSelected ? (
        <ImageRibbon editor={editor} onCrop={() => setCropping(true)} textWidth={geometry(file.page).width - 2 * geometry(file.page).side} />
      ) : tab === 'Einfügen' ? (
        <InsertRibbon editor={editor} onLink={() => setPanel('link')} onBookmark={() => setPanel('bookmark')} onCrossRef={() => setPanel('crossref')} onPageParts={() => editPart('header')} page={file.page} onChange={file.setPage} onComment={() => setComments(true, addComment(editor))} />
      ) : tab === 'Referenzen' ? (
        <ReferencesRibbon editor={editor} onUpdateToc={refreshToc} onFootnote={openFootnote} onBookmark={() => setPanel('bookmark')} onCrossRef={() => setPanel('crossref')} />
      ) : tab === 'Sendungen' ? (
        <MailRibbon editor={editor} page={file.page} onCreate={file.createDocument} onPrint={() => setFilePage('print')} highlight={highlightFields} onHighlight={setHighlightFields} />
      ) : tab === 'Entwicklertools' ? (
        <DevRibbon editor={editor} page={file.page} onCreate={file.createDocument} design={designMode} onDesign={setDesignMode} />
      ) : tab === 'Hilfe' ? (
        <HelpRibbon onCreate={file.createDocument} />
      ) : tab === 'Überprüfen' ? (
        <ReviewRibbon editor={editor} commentsOpen={commentsOpen} onComments={setComments} onCount={() => setPanel('count')} spellcheck={spellcheck} onSpellcheck={setSpellcheck} speech={speech} extras={{ page: file.page, markup, onMarkup: setMarkup, hideInk, onHideInk: setHideInk, onCreate: file.createDocument }} />
      ) : tab === 'Ansicht' ? (
        <ViewRibbon
          mode={mode}
          onMode={setMode}
          ruler={ruler}
          onRuler={setRuler}
          grid={grid}
          onGrid={setGrid}
          nav={nav}
          onNav={setNav}
          zoom={zoom}
          onZoom={setZoom}
          onFit={fit}
          theme={theme}
          onTheme={setTheme}
          editor={editor}
          view={view}
          onView={setView}
          onReader={() => (setView('reader'), setMode('read'))}
        />
      ) : tab === 'Zeichnen' ? (
        <DrawRibbon editor={editor} ink={ink} onInk={setInk} page={file.page} onChange={file.setPage} />
      ) : tab === 'Entwurf' ? (
        <DesignRibbon page={file.page} onChange={file.setPage} />
      ) : tab === 'Layout' ? (
        <LayoutRibbon editor={editor} page={file.page} onChange={file.setPage} />
      ) : (
        <Ribbon editor={editor} onSearch={() => setPanel('search')} showMarks={showMarks} onShowMarks={setShowMarks} onStyle={() => setPanel('style')} />
      )}
      </div>

      {panel === 'search' && <SearchPanel editor={editor} onClose={() => setPanel(null)} />}
      {panel === 'count' && <WordCountPanel editor={editor} pages={pages} onClose={() => setPanel(null)} />}
      {panel === 'style' && <StylePanel editor={editor} onClose={() => setPanel(null)} />}
      {panel === 'footnote' && <FootnotePanel editor={editor} id={footnoteId} onClose={() => setPanel(null)} />}
      {panel === 'bookmark' && <BookmarkPanel editor={editor} onClose={() => setPanel(null)} />}
      {panel === 'crossref' && <CrossRefPanel editor={editor} pitch={geometry(file.page).pitch} zoom={zoom} onClose={() => setPanel(null)} />}
      {panel === 'link' && <LinkPanel editor={editor} onClose={() => setPanel(null)} />}

      {panel === 'page' && (
        <PagePanel editor={editor} section={section} page={file.page} focus={part} onChange={file.setPage} onClose={() => setPanel(null)} />
      )}

      {mode === 'read' && (
        <div className="readbar">
          Lesemodus
          <button type="button" onClick={() => setMode('edit')}>
            Bearbeiten
          </button>
        </div>
      )}
      {mode === 'focus' && (
        <button type="button" className="focus-exit" onClick={() => setMode('edit')}>
          Fokus beenden (Esc)
        </button>
      )}

      <div className="body">
        {nav && <NavPane editor={editor} onClose={() => setNav(false)} />}
        <div className={`stage${tableGrid ? ' table-gridlines' : ''}${highlightFields ? ' show-fields' : ''}${designMode ? ' design-mode' : ''} markup-${markup}${hideInk ? ' hide-ink' : ''} view-${view}`}>
          {ruler && <Ruler editor={editor} page={file.page} zoom={zoom} rowRef={rulerRow} />}
          <div className="workspace" ref={workspace}>
            <Sheet editor={editor} page={file.page} pages={pages} onPages={setPages} onEdit={editPart} zoom={zoom} grid={grid} ink={ink} flow={view !== 'page'} />
          </div>
        </div>
        <ImageFilters />
        {cropping && <CropDialog editor={editor} onClose={() => setCropping(false)} />}
        {commentsOpen && <CommentsPane editor={editor} focusId={commentFocus} onClose={() => setComments(false)} />}
      </div>

      {filePage && !hidden && (
        <FileView
          editor={editor}
          file={file}
          pages={pages}
          page={filePage}
          onPage={setFilePage}
          onClose={() => setFilePage(null)}
          onHome={() => (setFilePage(null), onBack())}
          onNew={onNew}
          onOpen={onOpen}
          onPdf={savePdf}
        />
      )}

      {!hidden && <ContextMenu editor={editor} onLink={() => setPanel('link')} />}

      {!hidden && <style>{printCss(file.page, sectionList)}</style>}
      <StatusBar editor={editor} pages={pages} pitch={geometry(file.page).pitch} zoom={zoom} onZoom={setZoom} />
    </div>
  )
}
