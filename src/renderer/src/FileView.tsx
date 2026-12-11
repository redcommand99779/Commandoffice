import {
  ArrowLeft24Regular,
  Document24Regular,
  DocumentAdd24Regular,
  DocumentPdf24Regular,
  FolderOpen24Regular,
  Home24Regular,
  Info24Regular,
  Print24Regular,
  Save24Regular,
  SaveEdit24Regular,
  Settings24Regular, Share24Regular,
  TextDescription24Regular,
  Globe24Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PageFields } from './LayoutRibbon'
import { paperSizes } from './pageSettings'
import { footnotes } from './footnotes'
import { fileName, type DocumentActions } from './useDocument'
import { useRecentFiles } from './useRecentFiles'
import { showSettings } from './settings'

export type FilePage = 'info' | 'new' | 'open' | 'print' | 'export'

type Props = {
  editor: Editor
  file: DocumentActions
  pages: number
  page: FilePage
  onPage: (page: FilePage) => void
  onClose: () => void
  onHome: () => void
  onNew: () => void
  onOpen: (path?: string) => void
  onPdf: () => void
}

const formatSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} Byte` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1).replace('.', ',')} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`

const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')))

/** Die Datei-Seite wie in Word: links die Befehle, rechts die jeweilige Seite. */
export default function FileView(props: Props) {
  const { editor, file, page, onPage, onClose } = props
  const recent = useRecentFiles()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Befehle, die etwas tun und dann zum Dokument zurückkehren
  async function then(action: Promise<boolean>) {
    if (await action) onClose()
  }

  const nav = (id: FilePage, label: string, icon: ReactNode) => (
    <button type="button" className={page === id ? 'bs-item active' : 'bs-item'} onClick={() => onPage(id)}>
      {icon}
      {label}
    </button>
  )

  return (
    <div className="backstage" role="dialog" aria-label="Datei">
      <aside className="bs-nav">
        <button type="button" className="bs-back" title="Zurück zum Dokument (Esc)" aria-label="Zurück zum Dokument" onClick={onClose}>
          <ArrowLeft24Regular />
        </button>
        {nav('info', 'Info', <Info24Regular />)}
        {nav('new', 'Neu', <DocumentAdd24Regular />)}
        {nav('open', 'Öffnen', <FolderOpen24Regular />)}
        <hr />
        <button type="button" className="bs-item" onClick={() => void then(file.saveDocument())}>
          <Save24Regular />
          Speichern
        </button>
        <button type="button" className="bs-item" onClick={() => void then(file.saveDocument(true))}>
          <SaveEdit24Regular />
          Speichern unter
        </button>
        <hr />
        {nav('print', 'Drucken', <Print24Regular />)}
        {nav('export', 'Exportieren', <Share24Regular />)}
        <hr />
        <button type="button" className="bs-item" onClick={() => showSettings()}>
          <Settings24Regular />
          Einstellungen
        </button>
        <button type="button" className="bs-item" onClick={props.onHome}>
          <Home24Regular />
          Zur Startseite
        </button>
      </aside>

      <section className="bs-page">
        {page === 'info' && <InfoPage editor={editor} file={file} pages={props.pages} />}
        {page === 'new' && (
          <>
            <h1>Neu</h1>
            <div className="bs-cards">
              <button type="button" className="bs-card" onClick={() => (props.onNew(), onClose())}>
                <span className="bs-thumb" />
                Leeres Dokument
              </button>
            </div>
          </>
        )}
        {page === 'open' && (
          <>
            <h1>Öffnen</h1>
            <button type="button" className="bs-action" onClick={() => (props.onOpen(), onClose())}>
              <FolderOpen24Regular />
              <span>
                <strong>Durchsuchen…</strong>
                <small>Eine Datei von diesem Computer öffnen</small>
              </span>
            </button>
            <h2>Zuletzt verwendet</h2>
            {recent.length === 0 && <p className="hint">Noch keine Dateien.</p>}
            {recent.map((path) => (
              <button key={path} type="button" className="bs-recent" title={path} onClick={() => (props.onOpen(path), onClose())}>
                <Document24Regular />
                <span>
                  <strong>{fileName(path)}</strong>
                  <small>{folderOf(path)}</small>
                </span>
              </button>
            ))}
          </>
        )}
        {page === 'print' && <PrintPage editor={editor} file={file} pages={props.pages} />}
        {page === 'export' && <ExportPage editor={editor} file={file} onPdf={props.onPdf} />}
      </section>
    </div>
  )
}

function InfoPage({ editor, file, pages }: { editor: Editor; file: DocumentActions; pages: number }) {
  const [disk, setDisk] = useState<{ size: number; modified: number } | null>(null)
  const counts = useEditorState({
    editor,
    selector: ({ editor }) => {
      const text = editor.getText({ blockSeparator: ' ' }).trim()
      let paragraphs = 0
      editor.state.doc.descendants((node) => {
        if (node.isTextblock && node.content.size > 0) paragraphs++
      })
      return { words: text ? text.split(/\s+/).length : 0, characters: text.length, paragraphs }
    }
  })

  // Nach dem Speichern ändern sich Größe und Datum
  useEffect(() => {
    setDisk(null)
    if (file.path) void window.api.fileInfo(file.path).then(setDisk)
  }, [file.path, file.dirty])

  const paper = paperSizes[file.page.size]
  const rows: [string, string][] = [
    ['Speicherort', file.path ?? 'Noch nicht gespeichert'],
    ['Zustand', file.failed ? 'Speichern fehlgeschlagen' : file.dirty ? 'Nicht gespeichert' : file.path ? 'Gespeichert' : 'Neu'],
    ...(disk
      ? ([
          ['Dateigröße', formatSize(disk.size)],
          ['Zuletzt gespeichert', new Date(disk.modified).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })]
        ] as [string, string][])
      : []),
    ['Seiten', String(pages)],
    ['Wörter', String(counts.words)],
    ['Zeichen', String(counts.characters)],
    ['Absätze', String(counts.paragraphs)],
    ['Papier', `${paper.name}, ${file.page.landscape ? 'Querformat' : 'Hochformat'}`]
  ]

  return (
    <>
      <h1>Info</h1>
      <h2 className="bs-docname">{fileName(file.path)}</h2>
      <dl className="bs-facts">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="bs-buttons">
        <button type="button" className="bs-button" disabled={!file.path} onClick={() => file.path && void window.api.revealFile(file.path)}>
          Ordner öffnen
        </button>
      </div>
    </>
  )
}

function PrintPage({ editor, file, pages }: { editor: Editor; file: DocumentActions; pages: number }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const current = useRef<string | null>(null)

  // Die Vorschau ist das echte Druck-PDF. Sie entsteht neu, wenn sich die Seite ändert.
  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      window.api
        .printPreview()
        .then((bytes) => {
          if (cancelled) return
          const next = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
          if (current.current) URL.revokeObjectURL(current.current)
          current.current = next
          setFailed(false)
          setUrl(next)
        })
        .catch(() => !cancelled && setFailed(true))
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [file.page])

  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current)
    },
    []
  )

  return (
    <>
      <h1>Drucken</h1>
      <div className="bs-print">
        <div className="bs-settings">
          <button type="button" className="bs-primary" onClick={() => void window.api.print()}>
            <Print24Regular />
            Drucken
          </button>
          <p className="hint">Den Drucker wählst du im Windows-Druckdialog.</p>
          <h2>Einstellungen</h2>
          <PageFields page={file.page} onChange={file.setPage} prefix="Druck: " />
          <p className="hint">
            {pages === 1 ? '1 Seite' : `${pages} Seiten`} · {editor.isEmpty ? 'leeres Dokument' : 'Vorschau rechts'}
          </p>
        </div>
        <div className="bs-preview">
          {failed && <p className="hint">Die Vorschau konnte nicht erstellt werden.</p>}
          {!failed && !url && <p className="hint">Vorschau wird erstellt…</p>}
          {url && <iframe title="Druckvorschau" src={`${url}#toolbar=0&navpanes=0`} />}
        </div>
      </div>
    </>
  )
}

function ExportPage({ editor, file, onPdf }: { editor: Editor; file: DocumentActions; onPdf: () => void }) {
  const name = fileName(file.path)
  const [message, setMessage] = useState('')

  async function exportAs(kind: 'txt' | 'html') {
    const notes = footnotes(editor)
    const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const data =
      kind === 'txt'
        ? editor.getText({ blockSeparator: '\n' }) + (notes.length ? '\n\nFußnoten\n' + notes.map((n) => `${n.number}. ${n.text}`).join('\n') : '')
        :`<!doctype html>\n<html lang="de"><head><meta charset="utf-8"><title>${name.replace(/[<>&]/g, '')}</title>` +
          '<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4;max-width:800px;margin:2rem auto;padding:0 1rem}' +
          'table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}img{max-width:100%}' +
          'body{counter-reset:fn}sup[data-footnote]{counter-increment:fn}sup[data-footnote]::before{content:counter(fn)}</style></head><body>' +
          editor.getHTML() +
          (notes.length ? '<hr><h3>Fußnoten</h3><ol>' + notes.map((n) => `<li>${escape(n.text)}</li>`).join('') + '</ol>' : '') +
          '</body></html>'
    try {
      const path = await window.api.exportFile(kind, name, data)
      setMessage(path ? `Gespeichert: ${path}` : '')
    } catch {
      await window.api.showError('Die Datei konnte nicht gespeichert werden.')
    }
  }

  return (
    <>
      <h1>Exportieren</h1>
      <button type="button" className="bs-action" onClick={onPdf}>
        <DocumentPdf24Regular />
        <span>
          <strong>Als PDF speichern…</strong>
          <small>Genau so, wie das Dokument gedruckt aussieht</small>
        </span>
      </button>
      <button type="button" className="bs-action" onClick={() => void exportAs('txt')}>
        <TextDescription24Regular />
        <span>
          <strong>Als Textdatei speichern…</strong>
          <small>Nur der Text, ohne Formatierung (.txt)</small>
        </span>
      </button>
      <button type="button" className="bs-action" onClick={() => void exportAs('html')}>
        <Globe24Regular />
        <span>
          <strong>Als Webseite speichern…</strong>
          <small>Mit Formatierung, im Browser lesbar (.html)</small>
        </span>
      </button>
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </>
  )
}
