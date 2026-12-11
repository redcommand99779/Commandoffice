import { Extension, type Editor } from '@tiptap/react'

export const textEffects = { shadow: 'Schatten', glow: 'Leuchten', outline: 'Kontur', gradient: 'Farbverlauf' } as const
export type TextEffect = keyof typeof textEffects

/** Texteffekte hängen an derselben Markierung wie Schrift und Farbe */
export const TextEffects = Extension.create({
  name: 'textEffects',
  addGlobalAttributes: () => [
    {
      types: ['textStyle'],
      attributes: {
        effect: {
          default: null,
          parseHTML: (el) => (Object.hasOwn(textEffects, el.getAttribute('data-effect') ?? '') ? el.getAttribute('data-effect') : null),
          renderHTML: (attrs) => (attrs.effect ? { 'data-effect': attrs.effect } : {})
        }
      }
    }
  ]
})

export const setTextEffect = (editor: Editor, effect: TextEffect | null) => {
  const chain = editor.chain().focus().setMark('textStyle', { effect })
  if (!effect) chain.removeEmptyTextStyle()
  chain.run()
}

/** Markiert den Satz um die Schreibmarke */
export function selectSentence(editor: Editor) {
  const { $from } = editor.state.selection
  if (!$from.parent.isTextblock) return
  // Bilder und Felder zählen als ein Zeichen, damit die Stellen stimmen
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, '￼')
  let start = 0
  for (const match of text.matchAll(/[^.!?]*[.!?]*\s*/g)) {
    const end = match.index + match[0].length
    if ($from.parentOffset < end || end === text.length) {
      start = match.index
      editor.chain().focus().setTextSelection({ from: $from.start() + start, to: $from.start() + start + match[0].trimEnd().length }).run()
      return
    }
  }
}
