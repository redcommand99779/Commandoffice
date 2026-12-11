import type { ReactNode } from 'react'

type ButtonProps = {
  title: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  /** Symbol, bei großen Knöpfen mit der Beschriftung darunter, sonst davor */
  icon?: ReactNode
  label?: string
  big?: boolean
  children?: ReactNode
}

export function Button(props: ButtonProps) {
  const classes = ['tool', props.big && 'big', props.label && 'labeled', props.active && 'active']
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(' ')}
      title={props.title}
      aria-label={props.title}
      aria-pressed={props.active}
      disabled={props.disabled}
      // Verhindert, dass der Klick die Markierung im Text aufhebt
      onMouseDown={(event) => event.preventDefault()}
      onClick={props.onClick}
    >
      {props.icon}
      {props.label && <span className="tool-label">{props.label}</span>}
      {props.children}
    </button>
  )
}

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="group">
      <div className="group-tools">{children}</div>
      <div className="group-label">{label}</div>
    </div>
  )
}

/** Mehrere kleine Knöpfe oder Felder übereinander, wie die Zeilen in einer Word-Gruppe */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="rows">{children}</div>
}

export function Check(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  )
}
