import Logo, { programs } from './Logo'
import { showSettings } from './settings'
import { fileName } from './useDocument'
import { useRecentFiles } from './useRecentFiles'


type Props = {
  onWord: () => void
  onNew: () => void
  onOpen: (path?: string) => void
}

export default function StartPage({ onWord, onNew, onOpen }: Props) {
  const recent = useRecentFiles()

  return (
    <main className="start">
      <Logo program="app" size={88} />
      <h1>Commandoffice</h1>
      <p className="subtitle">Womit möchtest du arbeiten?</p>

      <div className="tiles">
        <button className="tile" onClick={onWord}>
          <Logo program="script" />
          <strong>{programs.script.name}</strong>
          <span className="tile-text">{programs.script.text}</span>
        </button>
        {(['matrix', 'deck', 'ide'] as const).map((id) => (
          <button key={id} className="tile" disabled>
            <Logo program={id} />
            <strong>{programs[id].name}</strong>
            <span className="tile-text">{programs[id].text} · kommt später</span>
          </button>
        ))}
      </div>

      <div className="start-actions">
        <button onClick={onNew}>Neues Dokument</button>
        <button onClick={() => onOpen()}>Datei öffnen…</button>
        <button onClick={() => showSettings()}>Einstellungen</button>
      </div>

      {recent.length > 0 && (
        <section className="recent">
          <h2>Zuletzt geöffnet</h2>
          {recent.map((path) => (
            <button key={path} onClick={() => onOpen(path)}>
              <strong>{fileName(path)}</strong>
              <span>{path}</span>
            </button>
          ))}
        </section>
      )}
    </main>
  )
}
