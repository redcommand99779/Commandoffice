import { Mark, type Editor } from '@tiptap/react'
import { TextSelection } from '@tiptap/pm/state'

// Kommentare: Eine Markierung am Text. Kommentartext, Autor, Datum und „erledigt“ hängen als Attribute daran
// und werden mit dem Dokument gespeichert.

export const maxCommentLength = 2000
const authorKey = 'commandoffice-author'

export const getAuthor = () => localStorage.getItem(authorKey)?.trim() || 'Ich'
export const setAuthor = (name: string) => localStorage.setItem(authorKey, name.slice(0, 40))

const newId = () => Math.random().toString(36).slice(2, 10)

export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  // Kommentare dürfen sich überlappen
  excludes: '',

  addAttributes() {
    return {
      id: { default: '', parseHTML: (el) => el.getAttribute('data-comment') || newId(), renderHTML: (a) => ({ 'data-comment': a.id }) },
      text: { default: '', parseHTML: (el) => (el.getAttribute('data-text') ?? '').slice(0, maxCommentLength), renderHTML: (a) => ({ 'data-text': a.text }) },
      author: { default: 'Ich', parseHTML: (el) => (el.getAttribute('data-author') ?? 'Ich').slice(0, 40), renderHTML: (a) => ({ 'data-author': a.author }) },
      date: { default: '', parseHTML: (el) => el.getAttribute('data-date') ?? '', renderHTML: (a) => ({ 'data-date': a.date }) },
      done: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-done') === 'true',
        renderHTML: (a) => (a.done ? { 'data-done': 'true' } : {})
      }
    }
  },

  parseHTML: () => [{ tag: 'span[data-comment]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', { ...HTMLAttributes, class: 'comment' }, 0]
})

export type CommentInfo = {
  id: string
  text: string
  author: string
  date: string
  done: boolean
  from: number
  to: number
  quote: string
}

/** Alle Kommentare in der Reihenfolge, in der ihr Text im Dokument steht */
export function comments(editor: Editor): CommentInfo[] {
  const byId = new Map<string, CommentInfo>()
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return
    for (const mark of node.marks) {
      if (mark.type.name !== 'comment') continue
      const a = mark.attrs
      const known = byId.get(a.id)
      if (known) {
        known.to = pos + node.nodeSize
        known.quote += node.text
      } else {
        byId.set(a.id, { id: a.id, text: a.text, author: a.author, date: a.date, done: a.done, from: pos, to: pos + node.nodeSize, quote: node.text ?? '' })
      }
    }
  })
  return [...byId.values()].sort((a, b) => a.from - b.from)
}

/** Der Text, den ein neuer Kommentar bekommt: die Auswahl, sonst das Wort an der Schreibmarke */
export function commentRange(editor: Editor): { from: number; to: number } | null {
  const { selection, doc } = editor.state
  if (!selection.empty) return doc.textBetween(selection.from, selection.to).trim() ? { from: selection.from, to: selection.to } : null
  const $pos = selection.$from
  if (!$pos.parent.isTextblock) return null
  const text = $pos.parent.textContent
  const offset = $pos.parentOffset
  const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_-]/u.test(ch)
  let start = offset
  let end = offset
  while (start > 0 && isWord(text[start - 1])) start--
  while (end < text.length && isWord(text[end])) end++
  if (start === end) return null
  const base = $pos.start()
  return { from: base + start, to: base + end }
}

export const canComment = (editor: Editor) => commentRange(editor) !== null

/** Legt einen neuen, noch leeren Kommentar an und liefert seine Kennung */
export function addComment(editor: Editor): string | null {
  const range = commentRange(editor)
  if (!range) return null
  const id = newId()
  const type = editor.schema.marks.comment
  const tr = editor.state.tr.addMark(range.from, range.to, type.create({ id, text: '', author: getAuthor(), date: new Date().toISOString(), done: false }))
  editor.view.dispatch(tr)
  return id
}

export function updateComment(editor: Editor, id: string, patch: { text?: string; done?: boolean }) {
  const type = editor.schema.marks.comment
  const tr = editor.state.tr
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return
    const mark = node.marks.find((m) => m.type === type && m.attrs.id === id)
    if (!mark) return
    const attrs = { ...mark.attrs, ...(patch.text !== undefined ? { text: patch.text.slice(0, maxCommentLength) } : {}), ...(patch.done !== undefined ? { done: patch.done } : {}) }
    tr.removeMark(pos, pos + node.nodeSize, mark).addMark(pos, pos + node.nodeSize, type.create(attrs))
  })
  if (tr.docChanged) editor.view.dispatch(tr)
}

export function deleteComment(editor: Editor, id: string) {
  const type = editor.schema.marks.comment
  const tr = editor.state.tr
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return
    const mark = node.marks.find((m) => m.type === type && m.attrs.id === id)
    if (mark) tr.removeMark(pos, pos + node.nodeSize, mark)
  })
  if (tr.docChanged) editor.view.dispatch(tr)
}

/** Markiert den Text des Kommentars und zeigt ihn an */
export function selectComment(editor: Editor, id: string) {
  const comment = comments(editor).find((c) => c.id === id)
  if (!comment) return
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, comment.from, comment.to)).scrollIntoView())
  editor.view.focus()
}

/** Der Kommentar, in dem die Schreibmarke gerade steht */
export function commentAtCursor(editor: Editor): string | null {
  const { from, to } = editor.state.selection
  return comments(editor).find((c) => from >= c.from && to <= c.to)?.id ?? comments(editor).find((c) => from < c.to && to > c.from)?.id ?? null
}

export function gotoComment(editor: Editor, direction: 1 | -1): string | null {
  const list = comments(editor)
  if (list.length === 0) return null
  const { from } = editor.state.selection
  const target =
    direction === 1 ? (list.find((c) => c.from > from) ?? list[0]) : ([...list].reverse().find((c) => c.from < from) ?? list[list.length - 1])
  selectComment(editor, target.id)
  return target.id
}
