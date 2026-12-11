import {
  BookOpen32Regular,
  DocumentOnePage32Regular,
  Document32Regular,
  Eye32Regular,
  FullScreenMaximize32Regular,
  WeatherMoon32Regular,
  WeatherSunny32Regular,
  ZoomIn32Regular
} from '@fluentui/react-icons'
import { Menu, MenuItem } from './Menu'
import type { Theme } from './theme'
import { Button, Check, Group, Rows } from './ui'
import type { Editor } from '@tiptap/react'
import ViewExtras, { type ViewKind } from './ViewExtras'

export type Mode = 'edit' | 'read' | 'focus'

type Props = {
  mode: Mode
  onMode: (mode: Mode) => void
  ruler: boolean
  onRuler: (on: boolean) => void
  grid: boolean
  onGrid: (on: boolean) => void
  nav: boolean
  onNav: (on: boolean) => void
  zoom: number
  onZoom: (zoom: number) => void
  onFit: (kind: 'width' | 'page') => void
  theme: Theme
  onTheme: (theme: Theme) => void
  editor: Editor
  view: ViewKind
  onView: (view: ViewKind) => void
  onReader: () => void
}

const presets = [200, 150, 125, 100, 75, 50, 25]

export default function ViewRibbon(props: Props) {
  const dark = props.theme === 'dark'

  return (
    <div className="ribbon">
      <Group label="Ansichten">
        <Button
          title="Drucklayout: so sieht das Blatt gedruckt aus"
          big
          icon={<Document32Regular />}
          label="Drucklayout"
          active={props.mode === 'edit' && props.view === 'page'}
          onClick={() => (props.onMode('edit'), props.onView('page'))}
        />
        <Button
          title="Lesemodus: nur lesen, ohne Menüband"
          big
          icon={<BookOpen32Regular />}
          label="Lesemodus"
          active={props.mode === 'read'}
          onClick={() => props.onMode('read')}
        />
        <Button
          title="Fokus: nur das Blatt (Esc beendet)"
          big
          icon={<FullScreenMaximize32Regular />}
          label="Fokus"
          active={props.mode === 'focus'}
          onClick={() => props.onMode('focus')}
        />
      </Group>

      <ViewExtras editor={props.editor} view={props.view} onView={props.onView} onReader={props.onReader} />

      <Group label="Anzeigen">
        <Rows>
          <Check label="Lineal" checked={props.ruler} onChange={props.onRuler} />
          <Check label="Gitternetzlinien" checked={props.grid} onChange={props.onGrid} />
          <Check label="Navigationsbereich" checked={props.nav} onChange={props.onNav} />
        </Rows>
      </Group>

      <Group label="Zoom">
        <Menu
          trigger={(open, toggle) => (
            <Button title="Zoom wählen" big icon={<ZoomIn32Regular />} label={`Zoom ${props.zoom} %`} active={open} onClick={toggle} />
          )}
        >
          {(close) =>
            presets.map((value) => (
              <MenuItem
                key={value}
                label={`${value} %`}
                checked={props.zoom === value}
                onClick={() => (close(), props.onZoom(value))}
              />
            ))
          }
        </Menu>
        <Button title="Zoom auf 100 %" big icon={<Eye32Regular />} label="100 %" onClick={() => props.onZoom(100)} />
        <Button title="Eine Seite ganz zeigen" big icon={<DocumentOnePage32Regular />} label="Eine Seite" onClick={() => props.onFit('page')} />
        <Button title="Seitenbreite anpassen" big icon={<DocumentOnePage32Regular />} label="Seitenbreite" onClick={() => props.onFit('width')} />
      </Group>

      <Group label="Farbe">
        <Button
          title={dark ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
          big
          icon={dark ? <WeatherSunny32Regular /> : <WeatherMoon32Regular />}
          label={dark ? 'Hellmodus' : 'Dunkelmodus'}
          active={dark}
          onClick={() => props.onTheme(dark ? 'light' : 'dark')}
        />
      </Group>
    </div>
  )
}
