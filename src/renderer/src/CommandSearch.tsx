import { Search16Regular } from '@fluentui/react-icons'
import { useEffect, useState, type RefObject } from 'react'
import { searchCommands, type Command } from './commands'

const KEY = 'commandoffice-recent-commands'
const RECENT = 6

const loadRecent = (): string[] => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

type Props = {
  commands: Command[]
  inputRef: RefObject<HTMLInputElement | null>
  onDone: () => void
}

/** Suchfeld in der Titelleiste: Befehl eintippen, Enter drücken, fertig */
export default function CommandSearch({ commands, inputRef, onDone }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>(loadRecent)

  const results = query.trim()
    ? searchCommands(commands, query)
    : recent.map((id) => commands.find((command) => command.id === id)).filter((c): c is Command => !!c)

  useEffect(() => setActive(0), [query])

  function close() {
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
    onDone()
  }

  function run(command: Command) {
    const next = [command.id, ...recent.filter((id) => id !== command.id)].slice(0, RECENT)
    setRecent(next)
    localStorage.setItem(KEY, JSON.stringify(next))
    close()
    command.run()
  }

  return (
    <div className="cmd">
      <Search16Regular className="cmd-icon" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Befehle suchen"
        aria-expanded={open}
        aria-controls="cmd-list"
        placeholder="Befehle suchen (Strg+Umschalt+P)"
        value={query}
        onChange={(e) => (setQuery(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, Math.max(0, results.length - 1)))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(0, a - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (results[active]) run(results[active])
          } else if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
      />

      {open && (
        <div className="cmd-list" id="cmd-list" role="listbox">
          {query.trim() === '' && results.length > 0 && <div className="cmd-head">Zuletzt verwendet</div>}
          {query.trim() === '' && results.length === 0 && <div className="cmd-empty">Tippe, was du tun möchtest, zum Beispiel „Querformat“ oder „Fett“.</div>}
          {query.trim() !== '' && results.length === 0 && <div className="cmd-empty">Keine Befehle gefunden.</div>}
          {results.map((command, index) => (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === active}
              className={index === active ? 'cmd-item active' : 'cmd-item'}
              // Der Klick soll das Feld nicht verlassen, sonst schließt sich die Liste vor dem Klick
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => run(command)}
            >
              <span className="cmd-label">{command.label}</span>
              <span className="cmd-group">{command.group}</span>
              {command.shortcut && <kbd>{command.shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
