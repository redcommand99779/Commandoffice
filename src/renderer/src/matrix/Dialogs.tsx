// Die kleinen Fenster für Auswahlliste, Kommentar und Pivot-Tabelle
import { useEffect, useState, type ReactNode } from 'react'
import { colName, functions, lazy, parse } from './formula'
import { pivotFns } from './pivot'
import { nameProblem, type Area, type NameDef, type PivotFn } from './model'

function Dialog(props: { title: string; ready: boolean; onClose: () => void; onOk: () => void; children: ReactNode }) {
  // Escape schließt das Fenster auch dann, wenn der Fokus verloren ging
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  return (
    <form
      className="mail-dialog"
      role="dialog"
      aria-label={props.title}
      onSubmit={(e) => {
        e.preventDefault()
        if (props.ready) props.onOk()
      }}
    >
      <h3>{props.title}</h3>
      {props.children}
      <div className="dialog-actions">
        <span />
        <button type="button" onClick={props.onClose}>
          Abbrechen
        </button>
        <button type="submit" className="primary" disabled={!props.ready}>
          OK
        </button>
      </div>
    </form>
  )
}

export function ListDialog({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (source: string) => void }) {
  const [source, setSource] = useState(initial)
  return (
    <Dialog title="Auswahlliste" ready={source.trim() !== ''} onClose={onClose} onOk={() => onApply(source.trim())}>
      <label>
        Einträge, mit ; getrennt, oder ein Bereich wie =A1:A5
        <input autoFocus data-keep value={source} onChange={(e) => setSource(e.target.value)} />
      </label>
    </Dialog>
  )
}

export function NoteDialog({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (note: string) => void }) {
  const [note, setNote] = useState(initial)
  return (
    <Dialog title="Kommentar" ready={note.trim() !== '' || initial !== ''} onClose={onClose} onOk={() => onApply(note.trim())}>
      <textarea autoFocus aria-label="Kommentartext" data-keep rows={5} value={note} onFocus={(e) => e.target.setSelectionRange(note.length, note.length)} onChange={(e) => setNote(e.target.value)} />
    </Dialog>
  )
}

export type PivotChoice = { row: number; col: number | null; value: number; fn: PivotFn }

export function PivotDialog({ area, headings, numeric, onClose, onApply }: { area: Area; headings: string[]; numeric: number; onClose: () => void; onApply: (choice: PivotChoice) => void }) {
  const [row, setRow] = useState(0)
  const [col, setCol] = useState(-1)
  const [value, setValue] = useState(numeric)
  const [fn, setFn] = useState<PivotFn>('sum')
  const fields = headings.map((heading, i) => (
    <option key={i} value={i} data-keep>
      {heading || colName(area.left + i)}
    </option>
  ))
  return (
    <Dialog title="Pivot-Tabelle" ready onClose={onClose} onOk={() => onApply({ row, col: col < 0 ? null : col, value, fn })}>
      <label>
        Zeilen
        <select autoFocus aria-label="Zeilenfeld" value={row} onChange={(e) => setRow(Number(e.target.value))}>
          {fields}
        </select>
      </label>
      <label>
        Spalten
        <select aria-label="Spaltenfeld" value={col} onChange={(e) => setCol(Number(e.target.value))}>
          <option value={-1}>(keine)</option>
          {fields}
        </select>
      </label>
      <label>
        Werte
        <select aria-label="Wertefeld" value={value} onChange={(e) => setValue(Number(e.target.value))}>
          {fields}
        </select>
      </label>
      <label>
        Berechnung
        <select aria-label="Berechnung" value={fn} onChange={(e) => setFn(e.target.value as PivotFn)}>
          {Object.entries(pivotFns).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </Dialog>
  )
}

export function NumberDialog({ title, label, initial, min, max, onClose, onApply }: { title: string; label: string; initial: number; min: number; max: number; onClose: () => void; onApply: (value: number) => void }) {
  const [text, setText] = useState(String(initial))
  const value = Number(text.replace(',', '.'))
  const valid = text.trim() !== '' && Number.isFinite(value) && value >= min && value <= max
  return (
    <Dialog title={title} ready={valid} onClose={onClose} onOk={() => onApply(value)}>
      <label>
        {label} ({min} bis {max})
        <input autoFocus data-keep inputMode="decimal" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />
      </label>
    </Dialog>
  )
}

export function LinkDialog({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (url: string) => void }) {
  const [url, setUrl] = useState(initial)
  return (
    <Dialog title="Link" ready={url.trim() !== ''} onClose={onClose} onOk={() => onApply(url.trim())}>
      <label>
        Adresse, zum Beispiel https://example.org oder name@example.org
        <input autoFocus data-keep value={url} onFocus={(e) => e.target.select()} onChange={(e) => setUrl(e.target.value)} />
      </label>
    </Dialog>
  )
}

export const separators: [string, string][] = [
  [';', 'Semikolon'],
  [',', 'Komma'],
  ['\t', 'Tabulator'],
  [' ', 'Leerzeichen'],
  [':', 'Doppelpunkt'],
  ['|', 'Senkrechter Strich']
]

export function SplitDialog({ onClose, onApply }: { onClose: () => void; onApply: (separator: string) => void }) {
  const [separator, setSeparator] = useState(';')
  return (
    <Dialog title="Text in Spalten" ready onClose={onClose} onOk={() => onApply(separator)}>
      <label>
        Getrennt durch
        <select autoFocus aria-label="Trennzeichen" value={separator} onChange={(e) => setSeparator(e.target.value)}>
          {separators.map(([value, label]) => (
            <option key={label} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </Dialog>
  )
}

export function NamesDialog({ names, suggestion, onClose, onApply }: { names: NameDef[]; suggestion: string; onClose: () => void; onApply: (names: NameDef[]) => void }) {
  const [list, setList] = useState(names)
  const [name, setName] = useState('')
  const [ref, setRef] = useState(suggestion)
  const [problem, setProblem] = useState('')

  function add() {
    const wrong = nameProblem(name.trim(), list.map((n) => n.name))
    if (wrong) return setProblem(wrong)
    if (!ref.trim()) return setProblem('Gib einen Bezug oder einen Wert an.')
    try {
      parse(ref.trim().replace(/^=/, ''))
    } catch {
      return setProblem('Dieser Bezug ist keine gültige Formel.')
    }
    setList([...list, { name: name.trim(), ref: ref.trim().startsWith('=') ? ref.trim() : `=${ref.trim()}` }])
    setName('')
    setProblem('')
  }

  return (
    <Dialog title="Namen" ready onClose={onClose} onOk={() => onApply(list)}>
      <div className="names-list">
        {list.length === 0 && <p className="names-empty">Noch keine Namen.</p>}
        {list.map((n) => (
          <div key={n.name} className="names-row">
            <strong>{n.name}</strong>
            <code>{n.ref}</code>
            <button type="button" aria-label={`Name ${n.name} löschen`} title="Name löschen" onClick={() => setList(list.filter((x) => x !== n))}>
              ×
            </button>
          </div>
        ))}
      </div>
      <label>
        Neuer Name
        <input autoFocus data-keep aria-label="Neuer Name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
      </label>
      <label>
        Bezieht sich auf
        <input data-keep aria-label="Bezug" value={ref} onChange={(e) => setRef(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
      </label>
      {problem && <p className="names-problem">{problem}</p>}
      <button type="button" aria-label="Name hinzufügen" onClick={add}>
        Hinzufügen
      </button>
    </Dialog>
  )
}

export function GoalDialog({ target, onClose, onApply }: { target: string; onClose: () => void; onApply: (target: string, goal: number, change: string) => void }) {
  const [cell, setCell] = useState(target)
  const [goal, setGoal] = useState('')
  const [change, setChange] = useState('')
  const value = Number(goal.replace(',', '.'))
  const valid = /^[A-Za-z]{1,2}\d{1,5}$/.test(cell.trim()) && /^[A-Za-z]{1,2}\d{1,5}$/.test(change.trim()) && goal.trim() !== '' && Number.isFinite(value)
  return (
    <Dialog title="Zielwertsuche" ready={valid} onClose={onClose} onOk={() => onApply(cell.trim().toUpperCase(), value, change.trim().toUpperCase())}>
      <label>
        Zielzelle (mit einer Formel)
        <input data-keep aria-label="Zielzelle" value={cell} onFocus={(e) => e.target.select()} onChange={(e) => setCell(e.target.value)} />
      </label>
      <label>
        Zielwert
        <input autoFocus data-keep aria-label="Zielwert" value={goal} onChange={(e) => setGoal(e.target.value)} />
      </label>
      <label>
        Veränderbare Zelle
        <input data-keep aria-label="Veränderbare Zelle" value={change} onChange={(e) => setChange(e.target.value)} />
      </label>
    </Dialog>
  )
}

export function ShapeTextDialog({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (text: string) => void }) {
  const [text, setText] = useState(initial)
  return (
    <Dialog title="Text der Form" ready onClose={onClose} onOk={() => onApply(text)}>
      <textarea autoFocus data-keep aria-label="Text der Form" rows={4} value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />
    </Dialog>
  )
}

const shortcuts: [string, string][] = [
  ['Strg+C / X / V', 'Kopieren, Ausschneiden, Einfügen'],
  ['Strg+Z / Y', 'Rückgängig, Wiederholen'],
  ['Strg+B / I / U', 'Fett, Kursiv, Unterstrichen'],
  ['Strg+F / H', 'Suchen, Ersetzen'],
  ['Strg+S', 'Speichern'],
  ['Strg+P', 'Drucken'],
  ['Strg+Pfeil', 'Zum Rand des Datenbereichs springen'],
  ['Strg+A', 'Alles markieren'],
  ['Strg+Eingabe', 'Eingabe in alle markierten Zellen schreiben'],
  ['Strg+Klick auf einen Link', 'Den Link öffnen'],
  ['F2', 'Zelle bearbeiten'],
  ['F4', 'Beim Bearbeiten: Bezug mit $ festsetzen'],
  ['Umschalt+F2', 'Kommentar schreiben'],
  ['Alt+Pfeil unten', 'Auswahlliste öffnen'],
  ['Entf', 'Inhalt löschen'],
  ['Tab / Umschalt+Tab', 'Zur nächsten oder vorigen Zelle'],
  ['Strg+Mausrad', 'Zoomen']
]

export function HelpDialog({ kind, onClose }: { kind: 'keys' | 'functions'; onClose: () => void }) {
  const [search, setSearch] = useState('')
  const all = Object.entries({ ...functions, ...lazy }).map(([name, fn]) => ({ name, hint: fn.hint, group: fn.group }))
  const found = all.filter((f) => !search.trim() || f.hint.toLowerCase().includes(search.trim().toLowerCase()) || f.group.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <Dialog title={kind === 'keys' ? 'Tastenkürzel' : 'Funktionen'} ready onClose={onClose} onOk={onClose}>
      {kind === 'keys' ? (
        <div className="help-list">
          {shortcuts.map(([keys, what]) => (
            <div key={keys} className="help-row">
              <kbd>{keys}</kbd>
              <span>{what}</span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <input autoFocus data-keep aria-label="Funktion suchen" placeholder="Suchen" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="help-list">
            {found.map((f) => (
              <div key={f.name} className="help-row">
                <code>{f.hint}</code>
                <span>{f.group}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  )
}
