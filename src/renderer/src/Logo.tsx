import { useId } from 'react'

export type Program = 'script' | 'matrix' | 'deck' | 'ide' | 'app'

// Eigene Namen und Logos. Alle teilen den Farbverlauf aus den Einstellungen.
export const programs: Record<Exclude<Program, 'app'>, { name: string; text: string }> = {
  script: { name: 'Script', text: 'Texte und Briefe schreiben' },
  matrix: { name: 'Matrix', text: 'Tabellen und Berechnungen' },
  deck: { name: 'Deck', text: 'Präsentationen und Folien' },
  ide: { name: 'IDE', text: 'Programmieren' }
}

/** Das Zeichen im Logo auf einer Fläche von 64 × 64, weiß auf dem Farbverlauf */
function Glyph({ program, accent }: { program: Program; accent: string }) {
  const white = { stroke: '#fff', strokeWidth: 4.5, strokeLinecap: 'round' as const, fill: 'none' }

  if (program === 'script') {
    // Textzeilen mit der Schreibmarke am Ende
    return (
      <>
        <line x1="16" y1="21" x2="38" y2="21" {...white} />
        <line x1="16" y1="32" x2="48" y2="32" {...white} />
        <line x1="16" y1="43" x2="31" y2="43" {...white} />
        <rect x="37" y="37" width="4.5" height="13" rx="2.25" fill="#fff" />
      </>
    )
  }

  if (program === 'matrix') {
    // Ein Raster, dessen Diagonale gefüllt ist wie in einer Einheitsmatrix
    const cells = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => ({ row, col })))
    return (
      <>
        {cells.map(({ row, col }) => (
          <rect
            key={`${row}${col}`}
            x={13 + col * 14.5}
            y={13 + row * 14.5}
            width="11"
            height="11"
            rx="3"
            fill={row === col ? '#fff' : 'none'}
            stroke="#fff"
            strokeWidth="2.6"
            opacity={row === col ? 1 : 0.85}
          />
        ))}
      </>
    )
  }

  if (program === 'deck') {
    // Zwei Folien übereinander, vorne mit Wiedergabe-Zeichen
    return (
      <>
        <rect x="21" y="13" width="31" height="22" rx="4.5" fill="#fff" opacity="0.5" />
        <rect x="12" y="22" width="36" height="28" rx="4.5" fill="#fff" />
        <path d="M26 29.5v13l11-6.5z" style={{ fill: accent }} />
      </>
    )
  }

  if (program === 'ide') {
    // Spitze Klammern mit Schrägstrich, wie in Quelltext
    return (
      <>
        <polyline points="22,20 11,32 22,44" {...white} strokeLinejoin="round" />
        <polyline points="42,20 53,32 42,44" {...white} strokeLinejoin="round" />
        <line x1="36" y1="17" x2="28" y2="47" {...white} />
      </>
    )
  }

  // Befehlszeile: Eingabezeichen und Cursor
  return (
    <>
      <polyline points="17,21 31,33 17,45" {...white} strokeWidth="5.5" strokeLinejoin="round" />
      <line x1="36" y1="46" x2="49" y2="46" {...white} strokeWidth="5.5" />
    </>
  )
}

/** Eigenes Logo: abgerundetes Quadrat im Farbverlauf mit weißem Zeichen */
export default function Logo({ program, size = 56 }: { program: Program; size?: number }) {
  const id = useId()
  const angle = { script: [0, 0, 1, 1], matrix: [1, 0, 0, 1], deck: [0, 1, 1, 0], ide: [1, 1, 0, 0], app: [0, 0, 1, 1] }[program]
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={program === 'app' ? 'Commandoffice' : programs[program].name}>
      <defs>
        <linearGradient id={`${id}-g`} x1={angle[0]} y1={angle[1]} x2={angle[2]} y2={angle[3]}>
          <stop offset="0" style={{ stopColor: 'var(--pink)' }} />
          <stop offset="1" style={{ stopColor: 'var(--blue)' }} />
        </linearGradient>
        <linearGradient id={`${id}-s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id}-g)`} />
      <rect width="64" height="64" rx="15" fill={`url(#${id}-s)`} />
      <Glyph program={program} accent="color-mix(in srgb, var(--pink) 88%, #000)" />
    </svg>
  )
}
