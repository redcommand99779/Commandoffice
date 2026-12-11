import { ChevronDown16Regular } from '@fluentui/react-icons'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

type Props = {
  /** Der Knopf, der das Menü öffnet. Bekommt `open` und `toggle`. */
  trigger: (open: boolean, toggle: () => void) => ReactNode
  /** Inhalt des Menüs. `close` schließt es nach einer Auswahl. */
  children: (close: () => void) => ReactNode
}

/** Aufklappmenü unter einem Knopf. Schließt sich bei Klick daneben und mit Escape. */
export function Menu({ trigger, children }: Props) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' })

  // Unter dem Knopf; ragt das Menü über den rechten Fensterrand, rückt es nach links
  useLayoutEffect(() => {
    if (!open || !popup.current || !box.current) return setPlace({ position: 'fixed', visibility: 'hidden' })
    const anchor = box.current.getBoundingClientRect()
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - popup.current.offsetWidth - 8))
    setPlace({ position: 'fixed', left, top: anchor.bottom, maxHeight: window.innerHeight - anchor.bottom - 8, overflowY: 'auto' })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="popup-anchor" ref={box}>
      {trigger(open, () => setOpen(!open))}
      {open && (
        <div className="menu" ref={popup} style={place}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function MenuItem(props: {
  label: string
  checked?: boolean
  disabled?: boolean
  /** Kennung des Eintrags, steht als data-value am Knopf */
  value?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="menu-item"
      data-value={props.value}
      disabled={props.disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onClick}
    >
      <span className="menu-check">{props.checked ? '✓' : ''}</span>
      {props.label}
    </button>
  )
}

/** Kleiner Pfeil neben einem Knopf, der ein Menü öffnet */
export function Caret({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="caret"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <ChevronDown16Regular />
    </button>
  )
}
