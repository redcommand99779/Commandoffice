import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getAuthor, setAuthor } from './comments'
import { defaultDesign, setStandardDesign, standardDesign, themes } from './design'
import { marginSets, paperSizes, type MarginSet, type PaperSize } from './pageSettings'
import { colorPresets, defaultSettings, ribbonTabs, showSettings, spellLanguages, uiFonts, updateSettings, useSettings, type Settings, type ThemeChoice } from './settings'
import type { DocumentActions } from './useDocument'
import { Check } from './ui'

const sections = ['Allgemein', 'Aussehen', 'Menüband', 'Schreiben'] as const
type Section = (typeof sections)[number]

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="settings-row">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  )
}

/** Eine Auswahlliste. Jeder Eintrag hat einen festen Wert, damit die Übersetzung nur die Anzeige ändert. */
function Select<T extends string | number>(props: { label: string; value: T; options: (readonly [T, string])[]; onChange: (value: T) => void; keep?: boolean }) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      data-keep={props.keep || undefined}
      onChange={(e) => props.onChange((typeof props.value === 'number' ? Number(e.target.value) : e.target.value) as T)}
    >
      {props.options.map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </select>
  )
}

/** Zeigt die Version und sucht auf Wunsch nach einer neueren */
function Updates() {
  const [version, setVersion] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => void window.api.appVersion().then(setVersion), [])

  async function check() {
    setMessage('Suche läuft…')
    const result = await window.api.checkUpdate()
    setMessage(
      {
        development: 'Updates gibt es nur in der installierten App.',
        current: 'Du hast die neueste Version.',
        loading: `Version ${result.version} wird geladen…`,
        ready: `Version ${result.version} ist bereit.`,
        failed: 'Die Suche ist fehlgeschlagen.'
      }[result.status]
    )
  }

  return (
    <>
      <Row label={`Version ${version}`}>
        <button type="button" className="settings-button" onClick={() => void check()}>
          Nach Updates suchen
        </button>
      </Row>
      {message && <p className="hint">{message}</p>}
    </>
  )
}

export default function SettingsDialog({ file }: { file: DocumentActions }) {
  const s = useSettings()
  const [section, setSection] = useState<Section>('Allgemein')
  const [name, setName] = useState(getAuthor)
  const box = useRef<HTMLDivElement>(null)
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => updateSettings({ [key]: value })

  // Welches fertige Design beginnen neue Dokumente? Selbst gemischte heißen „Eigenes Design“.
  const design = JSON.stringify(standardDesign())
  const theme = themes.find((t) => JSON.stringify(t.design) === design)?.name ?? ''

  useEffect(() => {
    box.current!.focus()
    // Vor allen anderen, damit Esc nur dieses Fenster schließt
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      showSettings(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  function reset() {
    setStandardDesign(defaultDesign)
    updateSettings(defaultSettings)
    file.setAutoSave(true)
  }

  return (
    <div className="settings-backdrop" onMouseDown={(e) => e.target === e.currentTarget && showSettings(false)}>
      <div className="settings" role="dialog" aria-label="Einstellungen" tabIndex={-1} ref={box}>
        <header>
          <h2>Einstellungen</h2>
          <button type="button" className="settings-close" title="Schließen (Esc)" aria-label="Schließen (Esc)" onClick={() => showSettings(false)}>
            ✕
          </button>
        </header>

        <nav>
          {sections.map((id) => (
            <button key={id} type="button" className={section === id ? 'active' : undefined} onClick={() => setSection(id)}>
              {id}
            </button>
          ))}
          <button type="button" className="settings-reset" onClick={reset}>
            Alles zurücksetzen
          </button>
        </nav>

        <section>
          {section === 'Allgemein' && (
            <>
              <Row label="Sprache der Oberfläche">
                <Select label="Sprache der Oberfläche" keep value={s.language} onChange={(v) => set('language', v)} options={[['de', 'Deutsch'], ['en', 'English']]} />
              </Row>
              <p className="hint">Dokumente bleiben in ihrer Sprache; übersetzt wird nur die Oberfläche.</p>
              <Row label="Dein Name">
                <input aria-label="Dein Name" value={name} maxLength={40} onChange={(e) => (setName(e.target.value), setAuthor(e.target.value))} />
              </Row>
              <Row label="Beim Start">
                <Select label="Beim Start" value={s.start} onChange={(v) => set('start', v)} options={[['page', 'Die Startseite zeigen'], ['document', 'Leeres Dokument öffnen']]} />
              </Row>
              <Row label="Automatisch speichern">
                <input type="checkbox" role="switch" aria-label="Automatisch speichern" checked={file.autoSave} onChange={(e) => file.setAutoSave(e.target.checked)} />
              </Row>
              <Updates />
            </>
          )}

          {section === 'Aussehen' && (
            <>
              <Row label="Hell oder dunkel">
                <div className="segments">
                  {([['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'Wie Windows']] as [ThemeChoice, string][]).map(([id, label]) => (
                    <button key={id} type="button" className={s.theme === id ? 'active' : undefined} aria-pressed={s.theme === id} onClick={() => set('theme', id)}>
                      {label}
                    </button>
                  ))}
                </div>
              </Row>
              <Row label="Farbschema">
                <div className="swatches">
                  {colorPresets.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      title={preset.name}
                      aria-label={preset.name}
                      aria-pressed={s.colorFrom === preset.from && s.colorTo === preset.to}
                      style={{ background: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}
                      onClick={() => updateSettings({ colorFrom: preset.from, colorTo: preset.to })}
                    />
                  ))}
                </div>
              </Row>
              <Row label="Eigene Farben">
                <label className="color-field">
                  <input type="color" value={s.colorFrom} onChange={(e) => set('colorFrom', e.target.value)} /> Farbe links
                </label>
                <label className="color-field">
                  <input type="color" value={s.colorTo} onChange={(e) => set('colorTo', e.target.value)} /> Farbe rechts
                </label>
              </Row>
              <Row label="Hintergrund der Oberfläche">
                <Check label="Eigene Farbe" checked={s.background !== ''} onChange={(on) => set('background', on ? (document.documentElement.dataset.theme === 'dark' ? '#121019' : '#f4f4f8') : '')} />
                {s.background && <input type="color" aria-label="Hintergrund der Oberfläche" value={s.background} onChange={(e) => set('background', e.target.value)} />}
              </Row>
              <Row label="Größe der Oberfläche">
                <Select label="Größe der Oberfläche" value={s.scale} onChange={(v) => set('scale', v)} options={[80, 90, 100, 110, 125, 150].map((v) => [v, `${v} %`] as const)} />
              </Row>
              <Row label="Schrift der Oberfläche">
                <Select label="Schrift der Oberfläche" keep value={s.font} onChange={(v) => set('font', v)} options={uiFonts.map((f) => [f, f] as const)} />
              </Row>
              <Row label="Ecken">
                <Select label="Ecken" value={s.corners} onChange={(v) => set('corners', v)} options={[['round', 'Rund'], ['square', 'Eckig']]} />
              </Row>
            </>
          )}

          {section === 'Menüband' && (
            <>
              <Row label="Beschriftungen unter den Symbolen">
                <input type="checkbox" role="switch" aria-label="Beschriftungen unter den Symbolen" checked={s.labels} onChange={(e) => set('labels', e.target.checked)} />
              </Row>
              <h3>Sichtbare Reiter</h3>
              <div className="settings-tabs">
                {ribbonTabs
                  .filter((tab) => tab !== 'Datei' && tab !== 'Start')
                  .map((tab) => (
                    <Check
                      key={tab}
                      label={tab}
                      checked={!s.hiddenTabs.includes(tab)}
                      onChange={(on) => set('hiddenTabs', on ? s.hiddenTabs.filter((t) => t !== tab) : [...s.hiddenTabs, tab])}
                    />
                  ))}
              </div>
            </>
          )}

          {section === 'Schreiben' && (
            <>
              <Row label="Zoom beim Start">
                <Select label="Zoom beim Start" value={s.zoom} onChange={(v) => set('zoom', v)} options={[75, 90, 100, 110, 125, 150, 200].map((v) => [v, `${v} %`] as const)} />
              </Row>
              <Row label="Lineal beim Start zeigen">
                <input type="checkbox" role="switch" aria-label="Lineal beim Start zeigen" checked={s.ruler} onChange={(e) => set('ruler', e.target.checked)} />
              </Row>
              <Row label="Absatzmarken beim Start zeigen">
                <input type="checkbox" role="switch" aria-label="Absatzmarken beim Start zeigen" checked={s.marks} onChange={(e) => set('marks', e.target.checked)} />
              </Row>
              <Row label="Rechtschreibung prüfen">
                <input type="checkbox" role="switch" aria-label="Rechtschreibung prüfen" checked={s.spellcheck} onChange={(e) => set('spellcheck', e.target.checked)} />
              </Row>
              <Row label="Sprache der Rechtschreibung">
                <Select label="Sprache der Rechtschreibung" value={s.spellLanguage} onChange={(v) => set('spellLanguage', v)} options={Object.entries(spellLanguages)} />
              </Row>

              <h3>Neue Dokumente</h3>
              <Row label="Design">
                <Select
                  label="Design"
                  value={theme}
                  onChange={(v) => {
                    const chosen = themes.find((t) => t.name === v)
                    if (!chosen) return
                    setStandardDesign(chosen.design)
                    updateSettings({})
                  }}
                  options={[...(theme ? [] : [['', 'Eigenes Design'] as const]), ...themes.map((t) => [t.name, t.name] as const)]}
                />
              </Row>
              <Row label="Papierformat">
                <Select label="Papierformat" value={s.paperSize} onChange={(v) => set('paperSize', v as PaperSize)} options={Object.entries(paperSizes).map(([id, p]) => [id, p.name] as const)} />
              </Row>
              <Row label="Seitenränder">
                <Select label="Seitenränder" value={s.margins} onChange={(v) => set('margins', v as MarginSet)} options={Object.entries(marginSets).map(([id, m]) => [id, m.name] as const)} />
              </Row>
            </>
          )}
        </section>

        <footer className="hint">Änderungen gelten sofort.</footer>
      </div>
    </div>
  )
}
