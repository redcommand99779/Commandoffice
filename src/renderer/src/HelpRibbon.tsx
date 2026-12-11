import { ChatHelpRegular, HatGraduation32Regular, Megaphone20Regular, PersonFeedback32Regular } from '@fluentui/react-icons'
import type { JSONContent } from '@tiptap/react'
import { useState } from 'react'
import { defaultPage, type PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

type Props = { onCreate: (content: object, page: PageSettings) => Promise<boolean> }

const topics: [string, string][] = [
  ['Speichern und Öffnen', 'Strg+S, Strg+O, Strg+N'],
  ['Rückgängig und Wiederholen', 'Strg+Z und Strg+Y'],
  ['Fett, Kursiv, Unterstrichen', 'Strg+B, Strg+I, Strg+U'],
  ['Suchen und Ersetzen', 'Strg+F'],
  ['Befehle suchen', 'Strg+Umschalt+P'],
  ['Seitenumbruch', 'Strg+Enter'],
  ['Link einfügen', 'Strg+K'],
  ['Fußnote', 'Strg+Alt+F'],
  ['Drucken', 'Strg+P'],
  ['Verzeichnis und Querverweise aktualisieren', 'F9'],
  ['Kopf- und Fußzeile', 'Doppelklick in den oberen oder unteren Rand'],
  ['Tabstopps', 'Lineal einschalten, dann ins Lineal klicken'],
  ['Formen verschieben', 'Maus über die Form, am ✥ ziehen'],
  ['Serienbrief', 'Sendungen: Empfänger wählen, Felder einfügen, zusammenführen'],
  ['Zeichnen', 'Reiter Zeichnen, Stift wählen']
]

const news = [
  'Reiter Entwurf: Designs, Formatsätze, Farben, Schriften, Seitenrahmen',
  'Reiter Zeichnen: Stifte, Textmarker, Radierer, Lasso, Wiedergabe',
  'Reiter Sendungen: Serienbrief, Umschläge, Etiketten',
  'Reiter Entwicklertools: Formularfelder, Schutz, Vorlagen',
  'Fußnoten unten auf der Seite, Abschnitte, Lineal mit Tabstopps'
]

function tutorial(): JSONContent {
  const heading = (level: number, text: string) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] })
  const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
  return {
    type: 'doc',
    content: [
      heading(1, 'Willkommen bei Commandoffice Script'),
      p('Dieses Dokument ist zum Ausprobieren da. Ändere alles, was du möchtest.'),
      heading(2, '1. Text gestalten'),
      p('Markiere ein Wort und probiere im Reiter Start Fett, Farbe und Formatvorlagen.'),
      heading(2, '2. Aussehen ändern'),
      p('Im Reiter Entwurf stellst du mit einem Klick Farben und Schriften für alles um.'),
      heading(2, '3. Befehle finden'),
      p('Drücke Strg+Umschalt+P und tippe, was du suchst.')
    ]
  }
}

export default function HelpRibbon({ onCreate }: Props) {
  const [dialog, setDialog] = useState<'help' | 'news' | 'feedback' | null>(null)
  const [query, setQuery] = useState('')
  const [feedback, setFeedback] = useState('')
  const found = topics.filter(([name, how]) => `${name} ${how}`.toLowerCase().includes(query.trim().toLowerCase()))

  const save = async () => {
    // Nichts wird verschickt: Die Rückmeldung landet nur in einer Datei auf diesem PC
    if (await window.api.exportFile('txt', 'Commandoffice-Feedback', feedback)) setDialog(null)
  }

  return (
    <div className="ribbon">
      <Group label="Hilfe">
        <Button title="Hilfe und Tastenkürzel" big icon={<ChatHelpRegular />} label="Hilfe" onClick={() => setDialog('help')} />
        <Button title="Rückmeldung in einer Datei festhalten" big icon={<PersonFeedback32Regular />} label="Feedback" onClick={() => setDialog('feedback')} />
        <Button title="Übungsdokument öffnen" big icon={<HatGraduation32Regular />} label="Schulung anzeigen" onClick={() => void onCreate(tutorial(), defaultPage)} />
        <Rows>
          <Button title="Was ist neu?" icon={<Megaphone20Regular />} label="Neuigkeiten" onClick={() => setDialog('news')} />
        </Rows>
      </Group>

      {dialog && (
        <div className="mail-dialog" role="dialog" aria-label={dialog === 'help' ? 'Hilfe' : dialog === 'news' ? 'Neuigkeiten' : 'Feedback'}>
          {dialog === 'help' && (
            <>
              <h3>Hilfe</h3>
              <input aria-label="Hilfe durchsuchen" placeholder="Wonach suchst du?" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} />
              <dl className="help-list">
                {found.map(([name, how]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{how}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {dialog === 'news' && (
            <>
              <h3>Neuigkeiten</h3>
              <ul>
                {news.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          {dialog === 'feedback' && (
            <>
              <h3>Feedback</h3>
              <label>
                Was fehlt oder stört? (wird nur als Datei auf deinem PC gespeichert)
                <textarea rows={6} autoFocus value={feedback} onChange={(e) => setFeedback(e.target.value)} />
              </label>
            </>
          )}
          <div className="dialog-actions">
            <span />
            <button type="button" onClick={() => setDialog(null)}>
              Schließen
            </button>
            {dialog === 'feedback' && (
              <button type="button" className="primary" disabled={!feedback.trim()} onClick={() => void save()}>
                Als Datei speichern
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
