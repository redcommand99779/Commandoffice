import {
  ArrowMaximize20Regular,
  ArrowReset20Regular,
  ArrowRotateClockwise20Regular,
  Color20Regular,
  Crop32Regular,
  Delete20Regular,
  DrawImage20Regular,
  ImageAdd20Regular,
  ImageBorder20Regular,
  ImageMultiple32Regular,
  ImageProhibitedRegular,
  ImageReflection20Regular,
  ImageShadow20Regular,
  Layer20Regular,
  ResizeImage20Regular,
  TransparencySquare20Regular,
  WeatherSunny32Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { Menu, MenuItem } from './Menu'
import {
  artEffects,
  borderColors,
  borderStyles,
  borderWidths,
  compressImage,
  currentSize,
  deleteImage,
  editImage,
  glows,
  layouts,
  listImages,
  pictureStyles,
  plainLook,
  replaceImage,
  resetImage,
  resetImageSize,
  resizeImage,
  selectedImage,
  setLook,
  sharpness,
  toCm,
  tones,
  toPx,
  updateImage,
  type ArtEffect,
  type BorderColor,
  type BorderStyle,
  type BorderWidth,
  type Glow,
  type ImageAttrs,
  type ImageLayout,
  type Look,
  type PictureStyle,
  type Sharpness,
  type Tone
} from './image'
import { flip, turn } from './imageEdit'
import { Button, Group, Rows } from './ui'

type Props = {
  editor: Editor
  /** Breite des Textes in Pixeln, für „An Textbreite“ */
  textWidth: number
  onCrop: () => void
}

/** Eine Reihe fester Werte in einem Menü, z. B. Helligkeit −40 bis +40 */
function Presets(props: { label: string; values: number[]; current: number; format: (v: number) => string; onPick: (v: number) => void }) {
  return (
    <div className="presets">
      <span className="presets-label">{props.label}</span>
      {props.values.map((value) => (
        <button
          key={value}
          type="button"
          className={value === props.current ? 'preset active' : 'preset'}
          aria-label={`${props.label} ${props.format(value)}`}
          aria-pressed={value === props.current}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => props.onPick(value)}
        >
          {props.format(value)}
        </button>
      ))}
    </div>
  )
}

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`)

/** Bildformat: erscheint, sobald ein Bild ausgewählt ist */
export default function ImageRibbon({ editor, textWidth, onCrop }: Props) {
  const { attrs, size, images, pos } = useEditorState({
    editor,
    selector: ({ editor }) => ({
      attrs: selectedImage(editor.state)?.attrs ?? null,
      pos: selectedImage(editor.state)?.pos ?? -1,
      size: currentSize(editor),
      images: listImages(editor.state)
    }),
    // Die Bilddaten selbst können sehr groß sein, deshalb nicht über JSON vergleichen
    equalityFn: (a, b) =>
      !!b && a.attrs === b.attrs && a.pos === b.pos && a.size?.width === b.size?.width && a.size?.height === b.size?.height && JSON.stringify(a.images) === JSON.stringify(b.images)
  })
  const [alt, setAlt] = useState(attrs?.alt ?? '')

  // Beim Wechsel zu einem anderen Bild zeigt das Feld dessen Alternativtext
  const src = attrs?.src
  useEffect(() => setAlt(attrs?.alt ?? ''), [src])

  if (!attrs) return <div className="ribbon" />
  const set = (patch: Partial<ImageAttrs>) => updateImage(editor, patch)
  const look = { ...plainLook, ...attrs.look }
  const adjust = (patch: Partial<Look>) => setLook(editor, patch)
  // Das Filter-Aussehen enthält auch die Graustufen, deshalb muss "look" mit neu geschrieben werden
  const setGray = (gray: boolean) => set({ gray, look: attrs.look && { ...attrs.look } })

  return (
    <div className="ribbon image-ribbon">
      <Group label="Anpassen">
        <Menu trigger={(open, toggle) => <Button title="Freistellen: einfarbigen Hintergrund entfernen" big icon={<ImageProhibitedRegular />} label="Freistellen ▾" active={open || !!attrs.edits?.cutout} onClick={toggle} />}>
          {(close) => (
            <>
              {(
                [
                  ['Hintergrund entfernen (vorsichtig)', 30],
                  ['Hintergrund entfernen (normal)', 70],
                  ['Hintergrund entfernen (stark)', 130]
                ] as const
              ).map(([label, cutout]) => (
                <MenuItem key={cutout} label={label} checked={attrs.edits?.cutout === cutout} onClick={() => (close(), void editImage(editor, (e) => ({ ...e, cutout })))} />
              ))}
              <MenuItem label="Hintergrund behalten" onClick={() => (close(), void editImage(editor, (e) => ({ ...e, cutout: 0 })))} />
            </>
          )}
        </Menu>
        <Menu trigger={(open, toggle) => <Button title="Korrekturen: Schärfe, Helligkeit, Kontrast" big icon={<WeatherSunny32Regular />} label="Korrekturen ▾" active={open} onClick={toggle} />}>
          {() => (
            <>
              {(Object.keys(sharpness) as Sharpness[]).map((key) => (
                <MenuItem key={key || 'none'} label={sharpness[key]} checked={look.sharp === key} onClick={() => adjust({ sharp: key })} />
              ))}
              <div className="menu-separator" />
              <Presets label="Helligkeit" values={[-40, -20, 0, 20, 40]} current={look.brightness} format={signed} onPick={(brightness) => adjust({ brightness })} />
              <Presets label="Kontrast" values={[-40, -20, 0, 20, 40]} current={look.contrast} format={signed} onPick={(contrast) => adjust({ contrast })} />
            </>
          )}
        </Menu>
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Farbe: Sättigung und Färbung" icon={<Color20Regular />} label="Farbe ▾" active={open} onClick={toggle} />}>
            {() => (
              <>
                <Presets label="Sättigung" values={[0, 50, 100, 150, 200]} current={look.saturation} format={(v) => `${v}%`} onPick={(saturation) => adjust({ saturation })} />
                <div className="menu-separator" />
                <MenuItem label="Graustufen" checked={attrs.gray} onClick={() => setGray(!attrs.gray)} />
                {(Object.keys(tones) as Tone[]).map((key) => (
                  <MenuItem key={key || 'none'} label={tones[key]} checked={look.tone === key} onClick={() => adjust({ tone: key })} />
                ))}
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Künstlerische Effekte" icon={<DrawImage20Regular />} label="Effekte ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {(Object.keys(artEffects) as ArtEffect[]).map((key) => (
                  <MenuItem key={key || 'none'} label={artEffects[key]} checked={look.art === key} onClick={() => (close(), adjust({ art: key }))} />
                ))}
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Transparenz" icon={<TransparencySquare20Regular />} label="Transparenz ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {[0, 15, 30, 50, 65, 80].map((transparency) => (
                  <MenuItem key={transparency} label={`${transparency} % durchsichtig`} checked={look.transparency === transparency} onClick={() => (close(), adjust({ transparency }))} />
                ))}
              </>
            )}
          </Menu>
        </Rows>
        <Rows>
          <Button title="Bild komprimieren (kleinere Datei, Zuschnitt wird endgültig)" icon={<ResizeImage20Regular />} onClick={() => void compressImage(editor)} />
          <Button title="Bild durch eine andere Datei ersetzen" icon={<ImageAdd20Regular />} onClick={() => void replaceImage(editor)} />
          <Button title="Bild zurücksetzen: Korrekturen, Effekte, Zuschnitt und Größe" icon={<ArrowReset20Regular />} onClick={() => resetImage(editor)} />
        </Rows>
      </Group>

      <Group label="Bildformatvorlagen">
        <div className="style-gallery picture-gallery">
          {(Object.keys(pictureStyles) as PictureStyle[]).map((key) => (
            <button
              key={key}
              type="button"
              className="style-card"
              title={pictureStyles[key].label}
              aria-label={`Bildvorlage ${pictureStyles[key].label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => set(pictureStyles[key].attrs)}
            >
              <span className="picture-preview" data-preview={key} />
            </button>
          ))}
        </div>
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Bildrahmen" icon={<ImageBorder20Regular />} label="Rahmen ▾" active={open || attrs.border !== ''} onClick={toggle} />}>
            {(close) => (
              <>
                {(Object.keys(borderWidths) as BorderWidth[]).map((key) => (
                  <MenuItem key={key || 'none'} label={borderWidths[key]} checked={attrs.border === key} onClick={() => (close(), set({ border: key }))} />
                ))}
                <div className="menu-separator" />
                {(Object.keys(borderStyles) as BorderStyle[]).map((key) => (
                  <MenuItem key={key} label={borderStyles[key]} checked={attrs.borderStyle === key} onClick={() => (close(), set({ border: attrs.border || 'medium', borderStyle: key }))} />
                ))}
                <div className="menu-separator" />
                <div className="palette">
                  {(Object.keys(borderColors) as BorderColor[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="swatch-button"
                      style={{ background: borderColors[key] }}
                      title={`Rahmenfarbe ${key}`}
                      aria-label={`Rahmenfarbe ${key}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => (close(), set({ border: attrs.border || 'thin', borderColor: key }))}
                    />
                  ))}
                </div>
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Bildeffekte" icon={<ImageShadow20Regular />} label="Bildeffekte ▾" active={open} onClick={toggle} />}>
            {() => (
              <>
                <MenuItem label="Schatten" checked={attrs.shadow} onClick={() => set({ shadow: !attrs.shadow })} />
                <MenuItem label="Abgerundete Ecken" checked={attrs.rounded} onClick={() => set({ rounded: !attrs.rounded })} />
                <MenuItem label="Oval" checked={attrs.oval} onClick={() => set({ oval: !attrs.oval })} />
                <MenuItem label="Weiche Kanten" checked={attrs.soft} onClick={() => set({ soft: !attrs.soft })} />
                <MenuItem label="Spiegelung" checked={attrs.reflection} onClick={() => set({ reflection: !attrs.reflection })} />
                <div className="menu-separator" />
                {(Object.keys(glows) as Glow[]).map((key) => (
                  <MenuItem key={key || 'none'} label={glows[key]} checked={attrs.glow === key} onClick={() => set({ glow: key })} />
                ))}
              </>
            )}
          </Menu>
        </Rows>
      </Group>

      <Group label="Barrierefreiheit">
        <label className="alt-field">
          <span>
            <ImageReflection20Regular /> Alternativtext
          </span>
          <textarea
            aria-label="Alternativtext des Bildes"
            placeholder="Was zeigt das Bild?"
            maxLength={300}
            rows={3}
            value={alt}
            onChange={(e) => {
              setAlt(e.target.value)
              set({ alt: e.target.value || null })
            }}
          />
        </label>
      </Group>

      <Group label="Anordnen">
        <Menu trigger={(open, toggle) => <Button title="Position und Textumbruch" big icon={<ImageMultiple32Regular />} label="Position ▾" active={open || attrs.layout !== 'inline'} onClick={toggle} />}>
          {(close) => (
            <>
              {(Object.keys(layouts) as ImageLayout[]).map((key) => (
                <MenuItem key={key} label={layouts[key]} checked={attrs.layout === key} onClick={() => (close(), set({ layout: key }))} />
              ))}
            </>
          )}
        </Menu>
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Bild drehen oder spiegeln" icon={<ArrowRotateClockwise20Regular />} label="Drehen ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Um 90° nach rechts drehen" onClick={() => (close(), void editImage(editor, (e) => turn(e, true)))} />
                <MenuItem label="Um 90° nach links drehen" onClick={() => (close(), void editImage(editor, (e) => turn(e, false)))} />
                <MenuItem label="Waagerecht spiegeln" onClick={() => (close(), void editImage(editor, (e) => flip(e, true)))} />
                <MenuItem label="Senkrecht spiegeln" onClick={() => (close(), void editImage(editor, (e) => flip(e, false)))} />
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Auswahlbereich: alle Bilder im Dokument" icon={<Layer20Regular />} label="Auswahl ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                {images.map((image) => (
                  <MenuItem key={image.pos} label={image.name} checked={image.pos === pos} onClick={() => (close(), editor.chain().focus().setNodeSelection(image.pos).scrollIntoView().run())} />
                ))}
              </>
            )}
          </Menu>
          <Button title="Bild löschen" icon={<Delete20Regular />} label="Löschen" onClick={() => deleteImage(editor)} />
        </Rows>
      </Group>

      <Group label="Größe">
        <Button title="Zuschneiden" big icon={<Crop32Regular />} label="Zuschneiden" onClick={onCrop} />
        <Rows>
          <label className="field size-field">
            Höhe
            <input
              type="number"
              aria-label="Bildhöhe in Zentimetern"
              min={0.5}
              max={60}
              step={0.1}
              value={size ? toCm(size.height) : ''}
              onChange={(e) => Number(e.target.value) >= 0.5 && resizeImage(editor, { height: toPx(Number(e.target.value)) })}
            />
          </label>
          <label className="field size-field">
            Breite
            <input
              type="number"
              aria-label="Bildbreite in Zentimetern"
              min={0.5}
              max={60}
              step={0.1}
              value={size ? toCm(size.width) : ''}
              onChange={(e) => Number(e.target.value) >= 0.5 && resizeImage(editor, { width: toPx(Number(e.target.value)) })}
            />
          </label>
        </Rows>
        <Rows>
          <Button title="Originalgröße wiederherstellen" icon={<ArrowReset20Regular />} onClick={() => resetImageSize(editor)} />
          <Button title="Bild auf die Breite des Textes bringen" icon={<ArrowMaximize20Regular />} onClick={() => resizeImage(editor, { width: textWidth })} />
        </Rows>
      </Group>
    </div>
  )
}
