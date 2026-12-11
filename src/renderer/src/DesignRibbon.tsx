import { ColorRegular, DocumentOnePage32Regular, Drop32Regular, Save20Regular, Sparkle20Regular, TextFontRegular, TextLineSpacing20Regular, ColorBackgroundRegular, SquareRegular } from '@fluentui/react-icons'
import { useState, type ReactNode } from 'react'
import { borderStyles, colorSets, effectSets, fontSets, setStandardDesign, spacings, styleSets, themes, type BorderStyle, type Design, type StyleSet } from './design'
import { Menu, MenuItem } from './Menu'
import type { PageSettings } from './pageSettings'
import { Button, Group, Rows } from './ui'

type Props = { page: PageSettings; onChange: (page: PageSettings) => void }

// Helle Töne, damit der Text lesbar bleibt. Die Seitenfarbe zeigt der Bildschirm, gedruckt wird auf weißes Papier.
const pageColors = ['#fff7e6', '#ffe5f6', '#e6f2ff', '#e8f7e8', '#f3e8ff', '#f0f0f0', '#fffbd6', '#e0f7fa']
const borderColors = ['#000000', '#6b7280', '#1e3a8a', '#ff2ec9', '#0891b2', '#2f8f4e', '#ea8a0b', '#d33333']
const watermarkPresets = ['VERTRAULICH', 'ENTWURF', 'KOPIE', 'DRINGEND', 'MUSTER']

const keys = <T extends object>(set: T) => Object.keys(set) as (keyof T)[]

/** Entwurf: Designs und Formatsätze, Farben, Schriften, Abstand, Effekte und der Seitenhintergrund */
export default function DesignRibbon({ page, onChange }: Props) {
  const design = page.design
  const set = (change: Partial<Design>) => onChange({ ...page, design: { ...design, ...change } })
  const [saved, setSaved] = useState(false)

  const menu = (title: string, label: string, icon: ReactNode, items: (close: () => void) => ReactNode, big = true) => (
    <Menu trigger={(open, toggle) => <Button title={title} big={big} icon={icon} label={`${label} ▾`} active={open} onClick={toggle} />}>{items}</Menu>
  )

  return (
    <div className="ribbon">
      <Group label="Dokumentformatierung">
        {menu('Designs', 'Designs', <ColorBackgroundRegular />, (close) =>
          themes.map((theme) => (
            <MenuItem
              key={theme.name}
              label={theme.name}
              checked={JSON.stringify(theme.design) === JSON.stringify(design)}
              onClick={() => (close(), onChange({ ...page, design: { ...theme.design } }))}
            />
          ))
        )}
        <div className="design-gallery" role="group" aria-label="Formatsätze">
          {keys(styleSets).map((key: StyleSet) => (
            <button
              key={key}
              type="button"
              className={design.styleSet === key ? 'design-card active' : 'design-card'}
              title={styleSets[key]}
              aria-label={`Formatsatz ${styleSets[key]}`}
              aria-pressed={design.styleSet === key}
              onClick={() => set({ styleSet: key })}
            >
              <span className="design-sample" data-set={key} style={{ color: colorSets[design.colors].heading, fontFamily: fontSets[design.fonts].heading, borderColor: colorSets[design.colors].accent }}>
                <b>Titel</b>
                <i>Überschrift</i>
                <u />
                <u />
              </span>
              <small>{styleSets[key]}</small>
            </button>
          ))}
        </div>
        {menu('Farben', 'Farben', <ColorRegular />, (close) =>
          keys(colorSets).map((key) => (
            <button key={key} type="button" className="menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => (close(), set({ colors: key }))}>
              <span className="menu-check">{design.colors === key ? '✓' : ''}</span>
              <span className="color-chips" aria-hidden="true">
                <i style={{ background: colorSets[key].heading }} />
                <i style={{ background: colorSets[key].accent }} />
                <i style={{ background: colorSets[key].soft }} />
              </span>
              {colorSets[key].name}
            </button>
          ))
        )}
        {menu('Schriftarten', 'Schriftarten', <TextFontRegular />, (close) =>
          keys(fontSets).map((key) => <MenuItem key={key} label={fontSets[key].name} checked={design.fonts === key} onClick={() => (close(), set({ fonts: key }))} />)
        )}
        <Rows>
          {menu(
            'Absatzabstand',
            'Absatzabstand',
            <TextLineSpacing20Regular />,
            (close) => keys(spacings).map((key) => <MenuItem key={key} label={spacings[key].name} checked={design.spacing === key} onClick={() => (close(), set({ spacing: key }))} />),
            false
          )}
          {menu(
            'Effekte für Formen',
            'Effekte',
            <Sparkle20Regular />,
            (close) => keys(effectSets).map((key) => <MenuItem key={key} label={effectSets[key]} checked={design.effects === key} onClick={() => (close(), set({ effects: key }))} />),
            false
          )}
          <Button
            title="Neue Dokumente mit diesem Design beginnen"
            icon={<Save20Regular />}
            label={saved ? 'Gespeichert ✓' : 'Als Standard festlegen'}
            onClick={() => (setStandardDesign(design), setSaved(true), window.setTimeout(() => setSaved(false), 2000))}
          />
        </Rows>
      </Group>

      <Group label="Seitenhintergrund">
        {menu('Wasserzeichen', 'Wasserzeichen', <DocumentOnePage32Regular />, (close) => (
          <WatermarkMenu page={page} onChange={onChange} close={close} />
        ))}
        {menu('Seitenfarbe', 'Seitenfarbe', <Drop32Regular />, (close) => (
          <>
            <Swatches colors={pageColors} label="Seitenfarbe" onPick={(pageColor) => (close(), onChange({ ...page, pageColor }))} />
            <MenuItem label="Keine Farbe" checked={page.pageColor === ''} onClick={() => (close(), onChange({ ...page, pageColor: '' }))} />
          </>
        ))}
        {menu('Seitenränder (Rahmen)', 'Seitenränder', <SquareRegular />, (close) => (
          <>
            {keys(borderStyles).map((key: BorderStyle) => (
              <MenuItem key={key} label={borderStyles[key]} checked={page.border === key} onClick={() => (close(), onChange({ ...page, border: key }))} />
            ))}
            <div className="menu-separator" />
            <Swatches colors={borderColors} label="Rahmenfarbe" onPick={(borderColor) => (close(), onChange({ ...page, borderColor, border: page.border === 'none' ? 'solid' : page.border }))} />
          </>
        ))}
      </Group>
    </div>
  )
}

function Swatches({ colors, label, onPick }: { colors: string[]; label: string; onPick: (color: string) => void }) {
  return (
    <div className="palette">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          className="swatch-button"
          style={{ background: color }}
          title={color}
          aria-label={`${label} ${color}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(color)}
        />
      ))}
    </div>
  )
}

function WatermarkMenu({ page, onChange, close }: Props & { close: () => void }) {
  const [text, setText] = useState('')
  const apply = (watermark: string) => (close(), onChange({ ...page, watermark }))

  return (
    <>
      {watermarkPresets.map((name) => (
        <MenuItem key={name} label={name} checked={page.watermark === name} onClick={() => apply(name)} />
      ))}
      <div className="menu-separator" />
      <form
        className="menu-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) apply(text.trim())
        }}
      >
        <input aria-label="Eigener Wasserzeichentext" placeholder="Eigener Text" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim()}>
          OK
        </button>
      </form>
      <MenuItem label="Wasserzeichen entfernen" disabled={page.watermark === ''} onClick={() => apply('')} />
    </>
  )
}
