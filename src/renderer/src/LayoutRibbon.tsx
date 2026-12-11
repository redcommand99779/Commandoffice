import {
  Document32Regular,
  DocumentLandscapeRegular,
  DocumentMarginsRegular,
  DocumentPageBreakRegular,
  LineHorizontal120Regular,
  TextColumnTwoRegular,
  TextNumberListLtr20Regular
} from '@fluentui/react-icons'
import { useEditorState, type Editor } from '@tiptap/react'
import { columnsAt, sectionAt, setColumnRule, setColumns } from './columns'
import { Menu, MenuItem } from './Menu'
import { insertPageBreak } from './insertables'
import { INDENT_PT } from './paragraph'
import { Button, Group, Rows } from './ui'
import { useState, type ReactNode } from 'react'
import ArrangeGroup from './ArrangeGroup'
import { marginSets, paperSizes, type MarginSet, type PageSettings, type PaperSize } from './pageSettings'

type Props = {
  page: PageSettings
  onChange: (page: PageSettings) => void
}

const lineModes = { none: 'Keine', continuous: 'Fortlaufend', page: 'Auf jeder Seite neu' } as const
const PX_PER_PT = 96 / 72
const PT_PER_CM = 72 / 2.54

/** Zahlenfeld, das bei Enter, beim Verlassen und bei den Pfeilen des Feldes übernimmt */
export function NumberField(props: { label: string; name: string; value: number; min: number; max: number; step: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (text: string) => {
    setDraft(null)
    const value = Number(text)
    if (text !== '' && value >= props.min && value <= props.max && value !== props.value) props.onCommit(value)
  }
  return (
    <label className="field size-field">
      {props.label}
      <input
        type="number"
        aria-label={props.name}
        min={props.min}
        max={props.max}
        step={props.step}
        value={draft ?? props.value}
        onChange={(e) => ((e.nativeEvent as InputEvent).inputType ? setDraft(e.target.value) : commit(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget.value)}
        onBlur={(e) => draft !== null && commit(e.target.value)}
      />
    </label>
  )
}

/** Einzug und Abstände des Absatzes mit der Schreibmarke, so wie er angezeigt wird */
function paragraphValues(editor: Editor) {
  const { $from } = editor.state.selection
  let depth = $from.depth
  while (depth > 0 && !$from.node(depth).isTextblock) depth--
  const node = depth > 0 ? $from.node(depth) : null
  const dom = node ? (editor.view.nodeDOM($from.before(depth)) as HTMLElement | null) : null
  const style = dom ? getComputedStyle(dom) : null
  const cm = (pt: number) => Math.round((pt / PT_PER_CM) * 100) / 100
  const pt = (px: string | undefined) => Math.round(parseFloat(px ?? '0') / PX_PER_PT)
  return {
    left: cm((node?.attrs.indent ?? 0) * INDENT_PT),
    right: cm(node?.attrs.indentRight ?? 0),
    before: node?.attrs.spaceBefore ?? pt(style?.marginTop),
    after: node?.attrs.spaceAfter ?? pt(style?.marginBottom)
  }
}

export default function LayoutRibbon({ editor, page, onChange }: Props & { editor: Editor }) {
  const { count, rule, left, right, before, after } = useEditorState({
    editor,
    selector: ({ editor }) => ({ count: columnsAt(editor.state), rule: !!sectionAt(editor.state)?.node.attrs.rule, ...paragraphValues(editor) })
  })
  const format = (patch: Record<string, number>) => editor.chain().setBlockFormat(patch).run()
  const menu = (title: string, label: string, icon: ReactNode, items: (close: () => void) => ReactNode, active = false) => (
    <Menu trigger={(open, toggle) => <Button title={title} big icon={icon} label={label} active={open || active} onClick={toggle} />}>{items}</Menu>
  )

  return (
    <div className="ribbon layout-ribbon">
      <Group label="Seite einrichten">
        {menu('Seitenränder', 'Seitenränder ▾', <DocumentMarginsRegular />, (close) =>
          (Object.keys(marginSets) as MarginSet[]).map((key) => (
            <MenuItem
              key={key}
              value={key}
              label={`${marginSets[key].name} (${marginSets[key].v / 10} × ${marginSets[key].h / 10} cm)`}
              checked={page.margins === key}
              onClick={() => (close(), onChange({ ...page, margins: key }))}
            />
          ))
        )}
        {menu('Seitenausrichtung', 'Ausrichtung ▾', <DocumentLandscapeRegular />, (close) => (
          <>
            <MenuItem value="portrait" label="Hochformat" checked={!page.landscape} onClick={() => (close(), onChange({ ...page, landscape: false }))} />
            <MenuItem value="landscape" label="Querformat" checked={page.landscape} onClick={() => (close(), onChange({ ...page, landscape: true }))} />
          </>
        ))}
        {menu('Papierformat', 'Format ▾', <Document32Regular />, (close) =>
          (Object.keys(paperSizes) as PaperSize[]).map((key) => (
            <MenuItem
              key={key}
              value={key}
              label={`${paperSizes[key].name} (${paperSizes[key].mm[0] / 10} × ${paperSizes[key].mm[1] / 10} cm)`}
              checked={page.size === key}
              onClick={() => (close(), onChange({ ...page, size: key }))}
            />
          ))
        )}
        {menu(
          'Text in Spalten aufteilen',
          'Spalten ▾',
          <TextColumnTwoRegular />,
          (close) => (
            <>
              <MenuItem label="Eine Spalte" checked={count === 1} onClick={() => (close(), setColumns(editor, 1))} />
              <MenuItem label="Zwei Spalten" checked={count === 2} onClick={() => (close(), setColumns(editor, 2))} />
              <MenuItem label="Drei Spalten" checked={count === 3} onClick={() => (close(), setColumns(editor, 3))} />
              <div className="menu-separator" />
              <MenuItem label="Linie zwischen den Spalten" checked={rule} disabled={count === 1} onClick={() => (close(), setColumnRule(editor, !rule))} />
            </>
          ),
          count > 1
        )}
        <Rows>
          <Menu trigger={(open, toggle) => <Button title="Umbrüche einfügen" icon={<DocumentPageBreakRegular />} label="Umbrüche ▾" active={open} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Seitenumbruch (Strg+Enter)" onClick={() => (close(), insertPageBreak(editor))} />
                <MenuItem label="Abschnittsumbruch (nächste Seite)" onClick={() => (close(), insertPageBreak(editor, false, true))} />
                <MenuItem label="Spaltenumbruch" onClick={() => (close(), insertPageBreak(editor, true))} />
                <MenuItem label="Zeilenumbruch (Umschalt+Enter)" onClick={() => (close(), editor.chain().focus().setHardBreak().run())} />
              </>
            )}
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Zeilennummern" icon={<TextNumberListLtr20Regular />} label="Zeilennummern ▾" active={open || page.lineNumbers !== 'none'} onClick={toggle} />}>
            {(close) =>
              (Object.keys(lineModes) as (keyof typeof lineModes)[]).map((key) => (
                <MenuItem key={key} label={lineModes[key]} checked={page.lineNumbers === key} onClick={() => (close(), onChange({ ...page, lineNumbers: key }))} />
              ))
            }
          </Menu>
          <Menu trigger={(open, toggle) => <Button title="Silbentrennung" icon={<LineHorizontal120Regular />} label="Silbentrennung ▾" active={open || page.hyphenate} onClick={toggle} />}>
            {(close) => (
              <>
                <MenuItem label="Keine" checked={!page.hyphenate} onClick={() => (close(), onChange({ ...page, hyphenate: false }))} />
                <MenuItem label="Automatisch" checked={page.hyphenate} onClick={() => (close(), onChange({ ...page, hyphenate: true }))} />
              </>
            )}
          </Menu>
        </Rows>
      </Group>

      <Group label="Absatz">
        <Rows>
          <span className="field-heading">Einzug (cm)</span>
          <NumberField label="Links" name="Einzug links in Zentimetern" value={left} min={0} max={10} step={0.25} onCommit={(v) => format({ indent: Math.round(((v * PT_PER_CM) / INDENT_PT) * 1000) / 1000 })} />
          <NumberField label="Rechts" name="Einzug rechts in Zentimetern" value={right} min={0} max={10} step={0.25} onCommit={(v) => format({ indentRight: Math.round(v * PT_PER_CM * 10) / 10 })} />
        </Rows>
        <Rows>
          <span className="field-heading">Abstand (Pt.)</span>
          <NumberField label="Vor" name="Abstand vor dem Absatz in Punkt" value={before} min={0} max={144} step={6} onCommit={(spaceBefore) => format({ spaceBefore })} />
          <NumberField label="Nach" name="Abstand nach dem Absatz in Punkt" value={after} min={0} max={144} step={6} onCommit={(spaceAfter) => format({ spaceAfter })} />
        </Rows>
      </Group>

      <ArrangeGroup editor={editor} />

    </div>
  )
}

/** Ränder, Ausrichtung und Papierformat. Das Menüband und die Druckseite benutzen sie gemeinsam. */
export function PageFields({ page, onChange, prefix = '' }: Props & { prefix?: string }) {
  return (
    <div className="rows">
          <label className="field">
            Ränder
            <select
              aria-label={`${prefix}Seitenränder`}
              value={page.margins}
              onChange={(e) => onChange({ ...page, margins: e.target.value as MarginSet })}
            >
              {(Object.keys(marginSets) as MarginSet[]).map((key) => (
                <option key={key} value={key}>
                  {marginSets[key].name} ({marginSets[key].v / 10} × {marginSets[key].h / 10} cm)
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Ausrichtung
            <select
              aria-label={`${prefix}Seitenausrichtung`}
              value={page.landscape ? 'landscape' : 'portrait'}
              onChange={(e) => onChange({ ...page, landscape: e.target.value === 'landscape' })}
            >
              <option value="portrait">Hochformat</option>
              <option value="landscape">Querformat</option>
            </select>
          </label>

          <label className="field">
            Format
            <select
              aria-label={`${prefix}Papierformat`}
              value={page.size}
              onChange={(e) => onChange({ ...page, size: e.target.value as PaperSize })}
            >
              {(Object.keys(paperSizes) as PaperSize[]).map((key) => (
                <option key={key} value={key}>
                  {paperSizes[key].name} ({paperSizes[key].mm[0] / 10} × {paperSizes[key].mm[1] / 10} cm)
                </option>
              ))}
            </select>
          </label>
    </div>
  )
}

