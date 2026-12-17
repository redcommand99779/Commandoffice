// Das kleine Fenster für eine Regel der bedingten Formatierung
import { useState } from 'react'
import { ruleColors } from './features'
import type { RuleColor, RuleKind } from './model'

export type NewRule = { kind: RuleKind; a?: string; b?: string; color: RuleColor }

const titles: Record<RuleKind, string> = {
  gt: 'Größer als',
  lt: 'Kleiner als',
  between: 'Zwischen',
  eq: 'Gleich',
  contains: 'Text enthält',
  duplicate: 'Doppelte Werte',
  bar: 'Datenbalken'
}

export default function RuleDialog({ kind, onClose, onApply }: { kind: RuleKind; onClose: () => void; onApply: (rule: NewRule) => void }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [color, setColor] = useState<RuleColor>(kind === 'bar' ? 'green' : 'red')
  const needs = kind === 'duplicate' || kind === 'bar' ? 0 : kind === 'between' ? 2 : 1
  const ready = (needs < 1 || a.trim() !== '') && (needs < 2 || b.trim() !== '')

  return (
    <form
      className="mail-dialog"
      role="dialog"
      aria-label={titles[kind]}
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) onApply({ kind, color, a: needs > 0 ? a.trim() : undefined, b: needs > 1 ? b.trim() : undefined })
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <h3>{titles[kind]}</h3>
      {needs > 0 && (
        <label>
          {needs > 1 ? 'Von' : 'Wert'}
          <input autoFocus data-keep value={a} onChange={(e) => setA(e.target.value)} />
        </label>
      )}
      {needs > 1 && (
        <label>
          Bis
          <input data-keep value={b} onChange={(e) => setB(e.target.value)} />
        </label>
      )}
      <label>
        Farbe
        <select autoFocus={needs === 0} value={color} onChange={(e) => setColor(e.target.value as RuleColor)}>
          {Object.entries(ruleColors).map(([value, entry]) => (
            <option key={value} value={value}>
              {entry.label}
            </option>
          ))}
        </select>
      </label>
      <div className="dialog-actions">
        <span />
        <button type="button" onClick={onClose}>
          Abbrechen
        </button>
        <button type="submit" className="primary" disabled={!ready}>
          OK
        </button>
      </div>
    </form>
  )
}
