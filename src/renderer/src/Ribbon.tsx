import {
  ClipboardPaste32Regular,
  Copy20Regular,
  Cut20Regular,
  FontDecrease20Regular,
  FontIncrease20Regular,
  BorderAll20Regular,
  ChevronDown16Regular,
  Delete16Regular,
  Highlight20Regular,
  PaintBucket20Regular,
  PaintBrush20Regular,
  TextAlignCenter20Regular,
  TextAlignJustify20Regular,
  TextAlignLeft20Regular,
  TextAlignRight20Regular,
  TextBold20Regular,
  TextBulletListLtr20Regular,
  TextCaseTitle20Regular,
  TextClearFormatting20Regular,
  TextColor20Regular,
  TextIndentDecrease20Regular,
  TextIndentIncrease20Regular,
  TextItalic20Regular,
  TextLineSpacing20Regular,
  TextNumberListLtr20Regular,
  TextParagraph20Regular,
  TextStrikethrough20Regular,
  TextSortAscending20Regular,
  TextSortDescending20Regular,
  TextSubscript20Regular,
  TextSuperscript20Regular,
  TextUnderline20Regular,
  ArrowSwap20Regular,
  CursorClick20Regular,
  Search20Regular,
  TextEffectsRegular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import type { Mark } from '@tiptap/pm/model'
import { applyCustomStyle, deleteCustomStyle, useCustomStyles } from './customStyles'
import { bulletStyles, orderedStyles } from './lists'
import {
  applyListStyle,
  applyStyle as applyCardStyle,
  canSort,
  listInfo,
  caseModes,
  changeCase,
  clearFormatting as clearAll,
  fontInfo,
  fonts,
  firstBlock,
  indent as changeIndent,
  sizes,
  stepSize as stepFontSize,
  styleCards,
  type StyleCard
} from './formatting'
import { Caret, Menu, MenuItem } from './Menu'
import { Button, Group, Rows } from './ui'

const alignments = [
  { value: 'left', title: 'Linksbündig (Strg+Umschalt+L)', icon: <TextAlignLeft20Regular /> },
  { value: 'center', title: 'Zentriert (Strg+Umschalt+E)', icon: <TextAlignCenter20Regular /> },
  { value: 'right', title: 'Rechtsbündig (Strg+Umschalt+R)', icon: <TextAlignRight20Regular /> },
  { value: 'justify', title: 'Blocksatz (Strg+Umschalt+J)', icon: <TextAlignJustify20Regular /> }
] as const

const lineSpacings = [1, 1.15, 1.5, 2, 2.5, 3]

// Helle Töne, damit der Text lesbar bleibt
const shadingColors = ['#ffe5f6', '#ffd6e8', '#fff2cc', '#e2f4d8', '#d9f2f2', '#dbe9ff', '#e6dcf7', '#e7e6e6']

const borders = [
  { label: 'Kein Rahmen', value: null },
  { label: 'Alle Rahmenlinien', value: 'box' },
  { label: 'Oberer Rahmen', value: 'top' },
  { label: 'Unterer Rahmen', value: 'bottom' },
  { label: 'Linker Rahmen', value: 'left' },
  { label: 'Rechter Rahmen', value: 'right' }
] as const

const textColors = [
  ['#000000', '#404040', '#808080', '#bfbfbf', '#ffffff', '#ff2ec9', '#72aef5', '#1e3a8a', '#7c3aed', '#0e7490'],
  ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0']
]
const markerColors = ['#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#ff9ccf', '#ffc000', '#c0c0c0', '#9fd3ff']

const decimal = (value: number) => String(value).replace('.', ',')

type Props = {
  editor: Editor
  onSearch: () => void
  showMarks: boolean
  onShowMarks: (on: boolean) => void
  onStyle: () => void
}

import { selectSentence, setTextEffect, textEffects, type TextEffect } from './textEffects'

export default function Ribbon({ editor, onSearch, showMarks, onShowMarks, onStyle }: Props) {
  const customStyles = useCustomStyles()
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { level, styleName, font, size } = fontInfo(editor)
      const block = firstBlock(editor)

      return {
        level,
        styleName,
        font,
        size,
        lineHeight: (block.lineHeight ?? null) as number | null,
        spaceBefore: (block.spaceBefore ?? null) as number | null,
        spaceAfter: (block.spaceAfter ?? null) as number | null,
        hasSelection: !editor.state.selection.empty,
        inList: editor.isActive('listItem'),
        bold: editor.isActive('bold'),
        italic: editor.isActive('italic'),
        underline: editor.isActive('underline'),
        strike: editor.isActive('strike'),
        subscript: editor.isActive('subscript'),
        superscript: editor.isActive('superscript'),
        highlight: editor.isActive('highlight'),
        list: listInfo(editor),
        sortable: canSort(editor),
        shading: (block.shading ?? null) as string | null,
        border: (block.border ?? null) as string | null,
        bulletList: editor.isActive('bulletList'),
        orderedList: editor.isActive('orderedList'),
        align: alignments.find((a) => editor.isActive({ textAlign: a.value }))?.value ?? 'left'
      }
    }
  })

  const chain = () => editor.chain().focus()
  const [textColor, setTextColor] = useState('#ff0000')
  const [markerColor, setMarkerColor] = useState<string | null>(null)
  const colorInput = useRef<HTMLInputElement>(null)

  // Format übertragen: Die Zeichenformate der Schreibmarke werden auf die nächste Auswahl gelegt
  const [painter, setPainter] = useState<readonly Mark[] | null>(null)
  useEffect(() => {
    document.body.classList.toggle('painting', painter !== null)
    if (!painter) return
    const onUp = () =>
      setTimeout(() => {
        const { from, to } = editor.state.selection
        if (from === to) return
        const tr = editor.state.tr.removeMark(from, to)
        painter.forEach((mark) => tr.addMark(from, to, mark))
        editor.view.dispatch(tr)
        editor.commands.focus()
        setPainter(null)
      })
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setPainter(null)
    document.addEventListener('mouseup', onUp)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mouseup', onUp)
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('painting')
    }
  }, [painter])

  function startPainter() {
    if (painter) return setPainter(null)
    const { storedMarks, selection } = editor.state
    setPainter(storedMarks ?? selection.$from.marks())
  }

  const stepSize = (direction: 1 | -1) => stepFontSize(editor, direction)
  const indent = (delta: 1 | -1) => changeIndent(editor, delta)
  const applyStyle = (card: StyleCard) => applyCardStyle(editor, card)

  const sameSpace = (value: number | null, wanted: number) => (value ?? 0) === wanted
  const cardActive = (card: StyleCard) => state.level === card.level && (state.level > 0 || state.styleName === card.styleName)

  return (
    <div className="ribbon">
      <Group label="Zwischenablage">
        <Menu
          trigger={(_, toggle) => (
            <div className="split-big">
              <Button
                title="Einfügen (Strg+V)"
                big
                icon={<ClipboardPaste32Regular />}
                label="Einfügen"
                onClick={() => void window.api.edit('paste')}
              />
              <Caret title="Einfügen-Optionen" onClick={toggle} />
            </div>
          )}
        >
          {(close) => (
            <>
              <MenuItem label="Einfügen" onClick={() => (close(), void window.api.edit('paste'))} />
              <MenuItem label="Nur Text einfügen" onClick={() => (close(), void window.api.edit('pasteText'))} />
            </>
          )}
        </Menu>
        <Rows>
          <Button
            title="Ausschneiden (Strg+X)"
            icon={<Cut20Regular />}
            disabled={!state.hasSelection}
            onClick={() => void window.api.edit('cut')}
          />
          <Button
            title="Kopieren (Strg+C)"
            icon={<Copy20Regular />}
            disabled={!state.hasSelection}
            onClick={() => void window.api.edit('copy')}
          />
          <Button
            title="Format übertragen"
            icon={<PaintBrush20Regular />}
            active={painter !== null}
            onClick={startPainter}
          />
        </Rows>
      </Group>

      <Group label="Schriftart">
        <Rows>
          <div className="row">
            <select
              aria-label="Schriftart"
              className="font-select"
              value={state.font}
              onChange={(e) => chain().setFontFamily(e.target.value).run()}
            >
              {!fonts.includes(state.font) && <option>{state.font}</option>}
              {fonts.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
            <select
              aria-label="Schriftgröße"
              className="size-select"
              value={state.size}
              onChange={(e) => chain().setFontSize(`${e.target.value}pt`).run()}
            >
              {!sizes.includes(state.size) && <option>{state.size}</option>}
              {sizes.map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
            <Button title="Schrift vergrößern" icon={<FontIncrease20Regular />} onClick={() => stepSize(1)} />
            <Button title="Schrift verkleinern" icon={<FontDecrease20Regular />} onClick={() => stepSize(-1)} />
            <Menu
              trigger={(open, toggle) => (
                <Button title="Groß-/Kleinschreibung" icon={<TextCaseTitle20Regular />} active={open} onClick={toggle} />
              )}
            >
              {(close) =>
                caseModes.map((item) => (
                  <MenuItem key={item.mode} label={item.label} onClick={() => (close(), changeCase(editor, item.mode))} />
                ))
              }
            </Menu>
            <Button title="Formatierung löschen" icon={<TextClearFormatting20Regular />} onClick={() => clearAll(editor)} />
            <Menu trigger={(open, toggle) => <Button title="Texteffekte für die Auswahl" icon={<TextEffectsRegular />} active={open} onClick={toggle} />}>
              {(close) => (
                <>
                  <MenuItem label="Keiner" onClick={() => (close(), setTextEffect(editor, null))} />
                  {(Object.keys(textEffects) as TextEffect[]).map((key) => (
                    <MenuItem key={key} label={textEffects[key]} onClick={() => (close(), setTextEffect(editor, key))} />
                  ))}
                </>
              )}
            </Menu>
          </div>
          <div className="row">
            <Button title="Fett (Strg+B)" icon={<TextBold20Regular />} active={state.bold} onClick={() => chain().toggleBold().run()} />
            <Button title="Kursiv (Strg+I)" icon={<TextItalic20Regular />} active={state.italic} onClick={() => chain().toggleItalic().run()} />
            <Button
              title="Unterstrichen (Strg+U)"
              icon={<TextUnderline20Regular />}
              active={state.underline}
              onClick={() => chain().toggleUnderline().run()}
            />
            <Button
              title="Durchgestrichen (Strg+Umschalt+S)"
              icon={<TextStrikethrough20Regular />}
              active={state.strike}
              onClick={() => chain().toggleStrike().run()}
            />
            <Button
              title="Tiefgestellt (Strg+,)"
              icon={<TextSubscript20Regular />}
              active={state.subscript}
              onClick={() => chain().unsetSuperscript().toggleSubscript().run()}
            />
            <Button
              title="Hochgestellt (Strg+.)"
              icon={<TextSuperscript20Regular />}
              active={state.superscript}
              onClick={() => chain().unsetSubscript().toggleSuperscript().run()}
            />
            <span className="divider" />

            <Menu
              trigger={(_, toggle) => (
                <div className="split">
                  <Button
                    title="Textfarbe anwenden"
                    icon={
                      <span className="color-icon">
                        <TextColor20Regular />
                        <i className="swatch" style={{ background: textColor }} />
                      </span>
                    }
                    onClick={() => chain().setColor(textColor).run()}
                  />
                  <Caret title="Textfarbe wählen" onClick={toggle} />
                </div>
              )}
            >
              {(close) => (
                <>
                  <div className="palette">
                    {textColors.flat().map((color) => (
                      <button
                        key={color}
                        type="button"
                        className="swatch-button"
                        style={{ background: color }}
                        title={color}
                        aria-label={`Textfarbe ${color}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setTextColor(color)
                          chain().setColor(color).run()
                          close()
                        }}
                      />
                    ))}
                  </div>
                  <MenuItem label="Automatisch (Schwarz)" onClick={() => (close(), chain().unsetColor().run())} />
                  <MenuItem label="Weitere Farben…" onClick={() => (close(), colorInput.current?.click())} />
                </>
              )}
            </Menu>
            <input
              ref={colorInput}
              type="color"
              className="hidden-color"
              aria-label="Textfarbe"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value)
                chain().setColor(e.target.value).run()
              }}
            />

            <Menu
              trigger={(_, toggle) => (
                <div className="split">
                  <Button
                    title="Markieren"
                    icon={
                      <span className="color-icon">
                        <Highlight20Regular />
                        <i className="swatch" style={{ background: markerColor ?? '#ffff00' }} />
                      </span>
                    }
                    active={state.highlight}
                    onClick={() => chain().toggleHighlight(markerColor ? { color: markerColor } : undefined).run()}
                  />
                  <Caret title="Markierungsfarbe wählen" onClick={toggle} />
                </div>
              )}
            >
              {(close) => (
                <>
                  <div className="palette">
                    {markerColors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className="swatch-button"
                        style={{ background: color }}
                        title={color}
                        aria-label={`Markierungsfarbe ${color}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setMarkerColor(color)
                          chain().setHighlight({ color }).run()
                          close()
                        }}
                      />
                    ))}
                  </div>
                  <MenuItem label="Keine Farbe" onClick={() => (close(), chain().unsetHighlight().run())} />
                </>
              )}
            </Menu>
          </div>
        </Rows>
      </Group>

      <Group label="Absatz">
        <Rows>
          <div className="row">
            <Menu
              trigger={(_, toggle) => (
                <div className="split">
                  <Button title="Aufzählung" icon={<TextBulletListLtr20Regular />} active={state.bulletList} onClick={() => chain().toggleBulletList().run()} />
                  <Caret title="Aufzählungszeichen wählen" onClick={toggle} />
                </div>
              )}
            >
              {(close) =>
                bulletStyles.map((item) => (
                  <MenuItem
                    key={item.id}
                    label={item.label}
                    checked={state.list.kind === 'bullet' && state.list.style === item.id}
                    onClick={() => (close(), applyListStyle(editor, 'bullet', item.id))}
                  />
                ))
              }
            </Menu>
            <Menu
              trigger={(_, toggle) => (
                <div className="split">
                  <Button title="Nummerierung" icon={<TextNumberListLtr20Regular />} active={state.orderedList} onClick={() => chain().toggleOrderedList().run()} />
                  <Caret title="Nummerierungsart wählen" onClick={toggle} />
                </div>
              )}
            >
              {(close) =>
                orderedStyles.map((item) => (
                  <MenuItem
                    key={item.id}
                    label={item.label}
                    checked={state.list.kind === 'ordered' && state.list.style === item.id}
                    onClick={() => (close(), applyListStyle(editor, 'ordered', item.id))}
                  />
                ))
              }
            </Menu>
            <Button title="Einzug verkleinern" icon={<TextIndentDecrease20Regular />} onClick={() => indent(-1)} />
            <Button title="Einzug vergrößern" icon={<TextIndentIncrease20Regular />} onClick={() => indent(1)} />
            <Menu
              trigger={(open, toggle) => (
                <Button title="Zeilen- und Absatzabstand" icon={<TextLineSpacing20Regular />} active={open} onClick={toggle} />
              )}
            >
              {(close) => (
                <>
                  {lineSpacings.map((value) => (
                    <MenuItem
                      key={value}
                      label={decimal(value)}
                      checked={state.lineHeight === value}
                      onClick={() => (close(), chain().setBlockFormat({ lineHeight: value }).run())}
                    />
                  ))}
                  <MenuItem
                    label="Standardabstand"
                    checked={state.lineHeight === null}
                    onClick={() => (close(), chain().setBlockFormat({ lineHeight: null }).run())}
                  />
                  <div className="menu-separator" />
                  <MenuItem
                    label={sameSpace(state.spaceBefore, 12) ? 'Abstand vor dem Absatz entfernen' : 'Abstand vor dem Absatz (12 Pt.)'}
                    onClick={() => (close(), chain().setBlockFormat({ spaceBefore: sameSpace(state.spaceBefore, 12) ? null : 12 }).run())}
                  />
                  <MenuItem
                    label={sameSpace(state.spaceAfter, 0) && state.spaceAfter !== null ? 'Standardabstand nach dem Absatz' : 'Abstand nach dem Absatz entfernen'}
                    onClick={() => (close(), chain().setBlockFormat({ spaceAfter: state.spaceAfter === 0 ? null : 0 }).run())}
                  />
                </>
              )}
            </Menu>
            <Button title="Absatzmarken anzeigen" icon={<TextParagraph20Regular />} active={showMarks} onClick={() => onShowMarks(!showMarks)} />
          </div>
          <div className="row">
            {alignments.map((a) => (
              <Button
                key={a.value}
                title={a.title}
                icon={a.icon}
                active={state.align === a.value}
                onClick={() => chain().setTextAlign(a.value).run()}
              />
            ))}
            <span className="divider" />
            <Menu
              trigger={(open, toggle) => (
                <Button title="Sortieren (mindestens zwei Absätze markieren)" icon={<TextSortAscending20Regular />} disabled={!state.sortable} active={open} onClick={toggle} />
              )}
            >
              {(close) => (
                <>
                  <MenuItem label="Aufsteigend sortieren (A bis Z)" onClick={() => (close(), chain().sortBlocks(false).run())} />
                  <MenuItem label="Absteigend sortieren (Z bis A)" onClick={() => (close(), chain().sortBlocks(true).run())} />
                </>
              )}
            </Menu>
            <Menu
              trigger={(open, toggle) => (
                <Button title="Schattierung" icon={<PaintBucket20Regular />} active={open || state.shading !== null} onClick={toggle} />
              )}
            >
              {(close) => (
                <>
                  <div className="palette">
                    {shadingColors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className="swatch-button"
                        style={{ background: color }}
                        title={color}
                        aria-label={`Schattierung ${color}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => (close(), chain().setBlockFormat({ shading: color }).run())}
                      />
                    ))}
                  </div>
                  <MenuItem label="Keine Farbe" onClick={() => (close(), chain().setBlockFormat({ shading: null }).run())} />
                </>
              )}
            </Menu>
            <Menu
              trigger={(open, toggle) => (
                <Button title="Rahmen" icon={<BorderAll20Regular />} active={open || state.border !== null} onClick={toggle} />
              )}
            >
              {(close) =>
                borders.map((item) => (
                  <MenuItem
                    key={item.label}
                    label={item.label}
                    checked={state.border === item.value}
                    onClick={() => (close(), chain().setBlockFormat({ border: item.value }).run())}
                  />
                ))
              }
            </Menu>
          </div>
        </Rows>
      </Group>

      <Group label="Formatvorlagen">
        <div className="gallery" role="group" aria-label="Formatvorlage">
          {styleCards.map((card) => (
            <button
              key={card.id}
              type="button"
              className={`style-card ${card.id}${cardActive(card) ? ' active' : ''}`}
              title={card.name}
              aria-label={`Formatvorlage ${card.name}`}
              aria-pressed={cardActive(card)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyStyle(card)}
            >
              {card.name}
            </button>
          ))}
        </div>
        <Menu
          trigger={(open, toggle) => (
            <button
              type="button"
              className={open ? 'gallery-more active' : 'gallery-more'}
              title="Weitere Formatvorlagen"
              aria-label="Weitere Formatvorlagen"
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggle}
            >
              <ChevronDown16Regular />
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem label="Auswahl als neue Formatvorlage speichern…" onClick={() => (close(), onStyle())} />
              <MenuItem label="Formatierung löschen" onClick={() => (close(), clearAll(editor))} />
              {customStyles.length > 0 && <div className="menu-separator" />}
              {customStyles.map((style) => (
                <div key={style.id} className="menu-row">
                  <button
                    type="button"
                    className="menu-item"
                    aria-label={`Eigene Formatvorlage ${style.name}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => (close(), applyCustomStyle(editor, style))}
                  >
                    {style.name}
                  </button>
                  <button
                    type="button"
                    className="menu-delete"
                    title={`„${style.name}“ löschen`}
                    aria-label={`Formatvorlage ${style.name} löschen`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => deleteCustomStyle(style.id)}
                  >
                    <Delete16Regular />
                  </button>
                </div>
              ))}
            </>
          )}
        </Menu>
      </Group>

      <Group label="Bearbeiten">
        <Rows>
          <Button title="Suchen und Ersetzen (Strg+F)" icon={<Search20Regular />} label="Suchen" onClick={onSearch} />
          <Button title="Ersetzen" icon={<ArrowSwap20Regular />} label="Ersetzen" onClick={onSearch} />
          <Menu trigger={(open, toggle) => <Button title="Markieren" icon={<CursorClick20Regular />} label="Markieren ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Alles markieren (Strg+A)" onClick={() => (close(), chain().selectAll().run())} />
                <MenuItem label="Diesen Absatz" onClick={() => (close(), chain().selectParentNode().run())} />
                <MenuItem label="Diesen Satz" onClick={() => (close(), selectSentence(editor))} />
              </>
            )}
          </Menu>
        </Rows>
      </Group>
    </div>
  )
}
