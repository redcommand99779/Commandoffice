import { Node, type Editor } from '@tiptap/react'
import { Plugin } from '@tiptap/pm/state'

// Steuerelemente für Formulare (Reiter Entwicklertools) und „Bearbeitung einschränken“.

export const controlKinds = { text: 'Textfeld', check: 'Kontrollkästchen', dropdown: 'Dropdownliste', combo: 'Kombinationsfeld', date: 'Datumsauswahl' } as const
export type ControlKind = keyof typeof controlKinds

export type Lock = 'none' | 'forms' | 'readonly'
export const lockOf = (value: unknown): Lock => (value === 'forms' || value === 'readonly' ? value : 'none')

/** Optionen einer Liste stehen mit Semikolon getrennt im Attribut */
export const optionList = (options: string) => options.split(';').map((o) => o.trim()).filter(Boolean).slice(0, 50)

/** Änderungen mit diesem Kennzeichen gelten auch in einem geschützten Dokument */
export const ALLOW = 'allowLocked'

export const setLock = (editor: Editor, lock: Lock) => {
  editor.view.dispatch(editor.state.tr.setDocAttribute('locked', lock === 'none' ? null : lock).setMeta(ALLOW, true))
  editor.setEditable(lock === 'none')
}

export const insertControl = (editor: Editor, kind: ControlKind) =>
  editor
    .chain()
    .focus()
    .insertContent({ type: 'control', attrs: { kind, options: kind === 'dropdown' || kind === 'combo' ? 'Ja;Nein;Vielleicht' : '' } })
    .run()

function display(kind: ControlKind, value: string): string {
  if (kind === 'check') return value ? '☒' : '☐'
  if (kind === 'date' && value) return value.split('-').reverse().join('.')
  return value || '________'
}

const text = (name: string, max: number) => ({
  default: '',
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`)?.slice(0, max) ?? '',
  renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { [`data-${name}`]: String(attrs[name]) } : {})
})

let listIds = 0

export const Control = Node.create({
  name: 'control',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({
    kind: {
      default: 'text',
      parseHTML: (el: HTMLElement) => (Object.hasOwn(controlKinds, el.getAttribute('data-control') ?? '') ? el.getAttribute('data-control') : 'text'),
      renderHTML: (attrs: Record<string, unknown>) => ({ 'data-control': String(attrs.kind) })
    },
    value: text('value', 500),
    title: text('title', 80),
    options: text('options', 1000)
  }),
  parseHTML: () => [{ tag: 'span[data-control]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', HTMLAttributes, display(node.attrs.kind, node.attrs.value)],
  renderText: ({ node }) => display(node.attrs.kind, node.attrs.value),

  addNodeView: () => ({ node, editor, getPos }) => {
    let current = node
    const kind = node.attrs.kind as ControlKind
    const dom = document.createElement('span')
    dom.className = `control control-${kind}`
    const field = document.createElement(kind === 'dropdown' ? 'select' : 'input')
    const list = kind === 'combo' ? document.createElement('datalist') : null
    if (field instanceof HTMLInputElement) field.type = kind === 'check' ? 'checkbox' : kind === 'date' ? 'date' : 'text'
    if (list) {
      list.id = `control-list-${++listIds}`
      field.setAttribute('list', list.id)
      dom.append(list)
    }
    dom.prepend(field)

    const draw = () => {
      const { value, title, options } = current.attrs
      field.setAttribute('aria-label', title || controlKinds[kind])
      field.title = title || controlKinds[kind]
      field.disabled = lockOf(editor.state.doc.attrs.locked) === 'readonly'
      const entries = optionList(options)
      if (list) list.replaceChildren(...entries.map((o) => new Option(o, o)))
      if (field instanceof HTMLSelectElement) field.replaceChildren(new Option(title || 'Wählen …', ''), ...entries.map((o) => new Option(o, o)))
      if (field instanceof HTMLInputElement && kind === 'check') field.checked = value === '1'
      else if (field.value !== value) field.value = value
      if (field instanceof HTMLInputElement && kind !== 'check' && kind !== 'date') {
        field.placeholder = title || 'Text eingeben'
        field.size = Math.max(8, Math.min(60, (value || field.placeholder).length + 1))
      }
    }
    draw()

    const commit = () => {
      const pos = getPos()
      if (pos === undefined) return
      const value = field instanceof HTMLInputElement && kind === 'check' ? (field.checked ? '1' : '') : field.value.slice(0, 500)
      if (value === current.attrs.value) return
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, value }).setMeta(ALLOW, true))
    }
    field.addEventListener('change', commit)

    return {
      dom,
      stopEvent: (event) => event.target === field,
      ignoreMutation: () => true,
      update: (next) => {
        if (next.type !== current.type || next.attrs.kind !== kind) return false
        current = next
        draw()
        return true
      }
    }
  },

  // Ein geschütztes Dokument nimmt keine Änderungen an, auch nicht über das Menüband
  addProseMirrorPlugins: () => [new Plugin({ filterTransaction: (tr, state) => !tr.docChanged || !state.doc.attrs.locked || !!tr.getMeta(ALLOW) })]
})
